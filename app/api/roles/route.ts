import {shown} from "@/lib/shown-error";
import {randomUUID} from 'node:crypto';
import {conflictingEditorRights,scopedPermissions} from '@/lib/project-access-policy';
import {callStudio} from "@/lib/studio/server";
import {matchTeamAccess,type TeamIdentity} from "@/lib/team-directory";
import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, forgetMember, getRole, listMembers, OWNER_EMAIL, pageAccess } from "@/lib/access";
import {accessRefusal,accessChanges,draftOf,type AccessDraft} from "@/lib/people/model";
import {accessView} from "@/lib/people/directory";
import {audit} from "@/lib/people/store";
import { PAGE_KEYS, ROLE_PRESETS, permissionsFor, type PagePermission, type PermissionMap } from "@/lib/page-permissions";

async function manager() {
  const user = await getChatGPTUser();
  if (!user) return null;
  const permission=await pageAccess(user.email,"settings.roles");
  return permission.edit ? {...user,actor:{email:user.email,role:await getRole(user.email),permissions:permission.permissions}} : null;
}
// Every access change is written to the People & Access history. A failed write never blocks the change it describes.
const record=(actor:string,subject:string,summary:string,before?:unknown,after?:unknown)=>audit(actor,subject,'access',summary,before,after).catch(()=>{});
const snapshot=(m?:{role:string;permissions:Record<string,string>;projectIds?:string[]|null;directProjects?:string[]}|null)=>m?{role:m.role,pages:Object.fromEntries(Object.entries(m.permissions).filter(([,level])=>level!=='none')),projectIds:m.projectIds??null,directProjects:m.directProjects||[]}:null;

async function directory(){const source=await callStudio({action:"v4.teamDirectory"}) as unknown as {people:TeamIdentity[]};return matchTeamAccess(source.people,await listMembers());}

export async function GET() {try{
  const user = await manager();
  if (!user) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  const source=await callStudio({action:"v4.studio",sheets:["Project"]}) as any;const t=source.tables.Project;const projects=t.rows.filter((r:any)=>/^PRJ/.test(r.id)).map((r:any)=>({id:r.id,name:r.values[t.schema.headers.indexOf("Project Name")]||r.id}));
  return NextResponse.json({ members: await directory(),projects }, { headers: { "Cache-Control": "no-store" } });
}catch(error){return NextResponse.json({error:error instanceof Error?shown(error):"Directory unavailable"},{status:502});}}

export async function POST(request: Request) {try{
  const user = await manager();
  if (!user) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  const body = await request.json().catch(() => null) as { email?: string; name?:string; command?:string; enabled?:boolean; role?: string; permissions?:Partial<PermissionMap>; directProject?:string;removeDirect?:boolean;projectIds?:string[]|null } | null;
  if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Open access settings from Planner.'},{status:403});
  const requestId='roles:'+randomUUID();
  if(body?.command==='syncDirectory'){const members=await listMembers();for(const [index,member] of members.entries())await callStudio({action:'v4.ensureTeamMember',email:member.email,actorEmail:user.email,requestId:requestId+':member:'+index});return NextResponse.json({ok:true,members:await directory()});}
  const email = body?.email?.trim().toLowerCase() ?? "";
  const role = body?.role;
  if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  if (email === OWNER_EMAIL) return NextResponse.json({ error: "The Owner role cannot be changed" }, { status: 400 });
  if (!role || !(ROLE_PRESETS as readonly string[]).includes(role)) return NextResponse.json({ error: "Choose a valid role" }, { status: 400 });
  const allowed=new Set<PagePermission>(["none","read","edit"]);
  const supplied=body?.permissions||{};
  if(Object.entries(supplied).some(([key,value])=>!(PAGE_KEYS as readonly string[]).includes(key)||!allowed.has(value as PagePermission)))return NextResponse.json({error:"Invalid page permissions"},{status:400});
  const projects=body?.projectIds;
  if(projects!==undefined&&projects!==null&&(!Array.isArray(projects)||projects.length>100||projects.some(id=>typeof id!=='string'||!/^PRJ[\w-]+$/.test(id))))return NextResponse.json({error:'Choose valid projects.'},{status:400});
  const existing=await listMembers(),prior=existing.find(m=>m.email===email);
  if(body.directProject!==undefined){
   const id=body.directProject;
   const refused=accessRefusal(user.actor,OWNER_EMAIL,{email,role:prior?.role},null);
   if(refused)return NextResponse.json({error:refused},{status:403});
   // Editing a project in full is more than an access manager holds, so only the Owner or an Admin hands it out. Taking it away stays open.
   if(!body.removeDirect&&!canManageRoles(user.actor.role))return NextResponse.json({error:'Only the Owner or an Admin can grant project editing.'},{status:403});
   if(typeof id!=='string'||!/^PRJ[\w-]+$/.test(id)||(!body.removeDirect&&prior&&(prior.role==='admin'||prior.projectIds?.includes(id)||conflictingEditorRights(prior.permissions))))return NextResponse.json({error:'Check the member and project scope.'},{status:400});
   const ds=await callStudio({action:'v4.studio',sheets:['Project'],currentUserEmail:user.email}) as any;
   if(ds.tables.Project.rows.filter((r:any)=>r.id===id).length!==1)return NextResponse.json({error:'Project unavailable.'},{status:400});
   const row=await env.DB!.prepare('SELECT permissions_json AS raw FROM members WHERE email=?').bind(email).first<{raw:string|null}>();
   if(!row&&body.removeDirect)return NextResponse.json({error:'Member not found.'},{status:404});
   const data=JSON.parse(row?.raw||'{}')||{};
   const ids=new Set<string>(data.__directProjects||[]);
   if(body.removeDirect)ids.delete(id);else ids.add(id);
   const raw=JSON.stringify({...data,__directProjects:[...ids]});
   const stamp=new Date().toISOString();
   const saved=row?await env.DB!.prepare('UPDATE members SET permissions_json=?,updated_at=? WHERE email=? AND permissions_json IS ?').bind(raw,stamp,email,row.raw).run():
    await env.DB!.prepare('INSERT INTO members (email,role,permissions_json,added_by,created_at,updated_at) VALUES (?,?,?,?,?,?)').bind(email,'custom',JSON.stringify({...permissionsFor('custom'),__projectIds:[],__directProjects:[...ids]}),user.email,stamp,stamp).run();
   forgetMember(email);
   if(!saved.meta.changes)return NextResponse.json({error:'Access changed. Reload.'},{status:409});
   await record(user.email,email,(body.removeDirect?'Restricted project editing removed: ':'Restricted project editing granted: ')+id,{directProjects:[...(data.__directProjects||[])]},{directProjects:[...ids]});
   return NextResponse.json({ok:true,members:await directory()});
  }
  const scope=projects===undefined?(prior?.projectIds??null):projects===null?null:[...new Set(projects)];
  if(scope?.some(id=>prior?.directProjects?.includes(id)))return NextResponse.json({error:'Remove restricted editing first.'},{status:409});
  if(scope!==null){
   const data=await callStudio({action:'v4.studio',sheets:['Project']}) as any;
   if(scope.some(id=>data.tables.Project.rows.filter((r:any)=>r.id===id).length!==1))return NextResponse.json({error:'A selected project is missing or duplicated.'},{status:400});
  }
  const permissions=scopedPermissions(permissionsFor(role,supplied),scope);
  const next:AccessDraft={enabled:body?.enabled!==false,role:role as AccessDraft['role'],permissions:permissionsFor(role,supplied),projectIds:scope};
  const refused=accessRefusal(user.actor,OWNER_EMAIL,{email,role:prior?.role},next);
  if(refused)return NextResponse.json({error:refused},{status:403});
  const was=draftOf(prior?accessView(prior):undefined),changes=accessChanges(was,next);
  if(prior?.directProjects?.length&&conflictingEditorRights(permissions))return NextResponse.json({error:"Remove restricted editing before granting broader access."},{status:409});
  // Identity must exist before access is saved. This never changes an existing profile or other users' permissions.
  await callStudio({action:'v4.ensureTeamMember',email,name:body?.name||email,actorEmail:user.email,requestId:requestId+':member'});
  if(body?.enabled===false){await env.DB!.prepare('DELETE FROM members WHERE email = ?').bind(email).run();forgetMember(email);if(prior)await record(user.email,email,'Sign-in removed',snapshot(prior),null);return NextResponse.json({ok:true,members:await directory()});}
  // Use the existing per-project KPI grant service; no new global role or backend bypass.
  if(scope!==null)for(const projectId of scope)await callStudio({action:'kpi.setAccess',actorEmail:user.email,requestId:requestId+':project:'+projectId,projectId,email,role:permissions['marketing.projects']==='edit'?'editor':'viewer'});
  const financeRead=prior?.projectFinanceRead?.filter(id=>scope?.includes(id)&&!prior.directProjects?.includes(id))||[];
  const owned=permissions['marketing.projects']==='edit'?prior?.projectOwners?.filter(id=>scope?.includes(id)&&!prior.directProjects?.includes(id))||[]:[];
  const stored={...permissions,...(owned.length?{__projectOwners:owned}:{}),...(financeRead.length?{__projectFinanceRead:financeRead}:{}),...(scope===null?{}:{__projectIds:scope}),...(prior?.directProjects?.length?{__directProjects:prior.directProjects}:{})};
  const now = new Date().toISOString();
  await env.DB!.prepare("INSERT INTO members (email, role, permissions_json, added_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET role = excluded.role, permissions_json = excluded.permissions_json, added_by = excluded.added_by, updated_at = excluded.updated_at")
    .bind(email, scope===null?role:'custom', JSON.stringify(stored), user.email, now, now).run();
  forgetMember(email);
  if(changes.length)await record(user.email,email,(prior?'Access changed: ':'Access granted: ')+changes.slice(0,6).map(change=>change.label+' '+change.before+' → '+change.after).join('; ')+(changes.length>6?' and '+(changes.length-6)+' more':''),snapshot(prior),snapshot({role:scope===null?role:'custom',permissions,projectIds:scope,directProjects:prior?.directProjects}));
  return NextResponse.json({ ok: true, members: await directory() });
}catch(error){return NextResponse.json({error:error instanceof Error?shown(error):"Could not save access"},{status:502});}}

export async function DELETE(request: Request) {try{
  const user = await manager();
  if (!user) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  const email = new URL(request.url).searchParams.get("email")?.trim().toLowerCase() ?? "";
  if (!email || email === OWNER_EMAIL) return NextResponse.json({ error: "The Owner cannot be removed" }, { status: 400 });
  const prior=(await listMembers()).find(m=>m.email===email);
  const refused=accessRefusal(user.actor,OWNER_EMAIL,{email,role:prior?.role},null);
  if(refused)return NextResponse.json({error:refused},{status:403});
  await env.DB!.prepare("DELETE FROM members WHERE email = ?").bind(email).run();forgetMember(email);
  if(prior)await record(user.email,email,'Sign-in removed',snapshot(prior),null);
  return NextResponse.json({ ok: true, members: await directory() });
}catch(error){return NextResponse.json({error:error instanceof Error?shown(error):"Could not remove access"},{status:502});}}
