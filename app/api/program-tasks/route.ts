import {env} from "cloudflare:workers";
import {getChatGPTUser} from "@/app/chatgpt-auth";
import {canManageRoles,getPermissions,getRole,listMembers} from "@/lib/access";
import {canEdit,canView} from "@/lib/page-permissions";
import {taskSchema,applyStep,type Step} from "@/lib/programs/direct-tasks";
import {oncePerDatabase} from "@/lib/once-per-database";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function handle(request:Request){
 const url=new URL(request.url),slug=url.searchParams.get("slug"),write=request.method==="POST";
 if(write&&(request.headers.get("origin")!==url.origin||request.headers.get("content-type")!=="application/json"))return reply({error:"Invalid origin."},403);
 const user=await getChatGPTUser();
 if(!user)return reply({error:"Sign in required."},401);
 const p=await getPermissions(user.email),role=await getRole(user.email),owner=canManageRoles(role),staff=role==="sales_staff";
 const edit=owner||canEdit(p,"sales.pipeline");
 if(!owner&&!canView(p,"sales.pipeline")||write&&!edit)return reply({error:"Program access required."},403);
 const db=env.DB!;
 const exists="SELECT 1 FROM tour_programs WHERE slug=? UNION ALL SELECT 1 FROM website_content WHERE id='trip:'||? AND kind='trip'";
 if(!slug||!await db.prepare(exists).bind(slug,slug).first())return reply({error:"Program unavailable."},404);
 await oncePerDatabase(db,"program_task_history",()=>db.prepare(taskSchema).run());
 const row=await db.prepare("SELECT steps,revision,mutation,actor FROM program_task_history WHERE slug=? ORDER BY revision DESC LIMIT 1").bind(slug).first<{steps:string;revision:number;mutation:string;actor:string}>();
 const steps:Step[]=JSON.parse(row?.steps||"[]"),revision=row?.revision??0;
 const people=edit?(await listMembers()).filter(m=>m.role==="owner"||canView(m.permissions,"sales.pipeline")).map(m=>m.email):[];
 const mine=(step:Step)=>step.values["Assigned Email"]?.trim().toLowerCase()===user.email.trim().toLowerCase();
 const visible=(list:Step[])=>staff?list.filter(mine):list;
 const current=()=>reply({steps:visible(steps),revision,people,edit});
 if(!write)return current();
 const body=await request.json().catch(()=>null) as (Parameters<typeof applyStep>[1]&{mutation:string;revision:number})|null;
 if(!body||typeof body.mutation!=="string"||!/^[-a-f0-9]{36}$/.test(body.mutation))return reply({error:"Invalid change."},400);
 if(row?.mutation===body.mutation&&row?.actor===user.email)return current();
 const conflict=()=>reply({error:"Tasks changed. Close this editor and refresh before retrying."},409);
 if(body.revision!==revision)return conflict();
 let next:Step[];
 const existing=steps.find(s=>s.id===body.id);
 if(staff&&((existing&&!mine(existing))||(body.before&&!visible(steps).some(s=>s.id===body.before))))return reply({error:"Task unavailable."},403);
 try{
  if(staff&&body.move!==undefined){
   const ordered=applyStep(visible(steps),body,people);
   let index=0;
   next=steps.map(step=>mine(step)?ordered[index++]:step);
  }else{
   const input=staff&&!existing&&body.changes&&!body.changes["Assigned Email"]
    ?{...body,changes:{...body.changes,"Assigned Email":user.email}}:body;
   next=applyStep(steps,input,people);
  }
 }catch(e){return reply({error:e instanceof Error?e.message:"Invalid task."},400)}
 const saved=await db.prepare("INSERT OR IGNORE INTO program_task_history(slug,revision,mutation,actor,steps) SELECT ?,?,?,?,? WHERE EXISTS ("+exists+")").bind(slug,revision+1,body.mutation,user.email,JSON.stringify(next),slug,slug).run();
 return saved.meta.changes?reply({steps:visible(next),revision:revision+1,people,edit}):conflict();
}
export {handle as GET,handle as POST};
