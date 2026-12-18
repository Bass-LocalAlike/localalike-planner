import {editorSections} from '@/lib/project-access-policy';
import {randomUUID} from 'node:crypto';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {directProjects,ownedProjects} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import type {Dataset} from '@/lib/studio/model';
import {editorRecords,editorWrite} from '@/lib/projects/editor-policy';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
async function handle(req:Request,write:boolean){
 try{
  const user=await getChatGPTUser(),url=new URL(req.url),project=url.searchParams.get('project');
  if(!user||!project||!editorSections([...await directProjects(user.email),...await ownedProjects(user.email)],project).edit||write&&req.headers.get('origin')!==url.origin)return json({error:'Access denied'},403);
  const data=await callStudio({action:'v4.studio',sheets:['Project','Planner','Tracker'],currentUserEmail:user.email},2,undefined,project) as unknown as Dataset;
  if(!write){
   if(data.tables.Planner?.rows.length)await (await import('@/lib/studio/plan-index')).applyPlans(data);
   return json({records:editorRecords(data,project)});
  }
  const input=await req.json();
  const change=editorWrite(data,project,input);
  if(change.sheet==="Planner"){
   const {assertPublishingEditable}=await import("@/lib/studio/publishing/service");
   await assertPublishingEditable(change.id);
  }
  await callStudio({...change,actorEmail:user.email,actorName:user.fullName||user.email,requestId:'project-edit:'+randomUUID()},1,undefined,project);
  return json({ok:true});
 }catch{return json({error:'Could not verify this record. Reload before saving.'},409);}
}
export const GET=(r:Request)=>handle(r,false);
export const POST=(r:Request)=>handle(r,true);
