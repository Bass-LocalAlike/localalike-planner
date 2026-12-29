import {shown} from '@/lib/shown-error';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {canManageRoles,getRole,OWNER_EMAIL} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {value,type Dataset} from '@/lib/studio/model';
import {grantDataset} from '@/lib/projects/grant-studio';
import {listCollaborators,projectGrant,saveCollaborators,type Change,type Grant} from '@/lib/projects/function-access-store';
import {effectiveAuthority,authorityKeys,AUTHORITY_LABELS,CONTENT_EDIT_INCLUDES,DURATION_LABELS,FUNCTION_LABELS,OPERATIONAL,PRESETS,SENSITIVE,cleanAuthority,cleanDuration,clamp,effectiveExpiry,expired,normalizeExpiry,presetFor,type Duration} from '@/lib/projects/function-access';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(v:unknown,status=200)=>Response.json(v,{status,headers});
class Refused extends Error{constructor(message:string,readonly status=400){super(message);}}
/** Manage Access belongs to the Owner and administrators only. Project owners and collaborators never see it. */
async function manager(request:Request,write=false){
 const user=await getChatGPTUser();
 if(!user)throw new Refused('Sign in required.',401);
 if(!canManageRoles(await getRole(user.email)))throw new Refused('Only an Admin can manage project access.',403);
 if(write&&request.headers.get('origin')!==new URL(request.url).origin)throw new Refused('Open Manage Access from Back Office.',403);
 const project=new URL(request.url).searchParams.get('project')||'';
 if(!/^PRJ[\w-]+$/.test(project))throw new Refused('Choose a saved project.');
 return {user,project};
}
async function projectData(project:string,email:string){
 const data=await callStudio({action:'v4.studio',sheets:['Project','Planner','Tracker'],currentUserEmail:email}) as unknown as Dataset;
 const rows=data.tables.Project?.rows.filter(r=>r.id===project)||[];
 if(rows.length!==1)throw new Refused('Project unavailable.',404);
 const t=data.tables.Project!;
 return {data,name:value(t,rows[0],'Project Name')||project,end:value(t,rows[0],'End Date')};
}
async function directory(){
 try{const r=await callStudio({action:'v4.teamDirectory'}) as unknown as {people:{name:string;email:string;status?:string}[]};return r.people.filter(p=>p.email&&String(p.status||'active').toLowerCase()==='active').map(p=>({name:p.name,email:p.email.trim().toLowerCase()}));}catch{return [] as {name:string;email:string}[];}
}
const SOON=14*86400000;
/**
 * Effective access computed by the same server code that serves the person's Studio:
 * what they can edit, see, and what stays restricted, plus how many records they reach.
 */
function effective(data:Dataset,project:string,grant:Grant){
 const rights=effectiveAuthority(grant.authority);
 const allows=(k:keyof typeof rights)=>!grant.expired&&grant.levels.content==="edit"&&rights[k]&&(k!=="automatic"||rights.schedule);
 const scoped=grantDataset(data,{project,grant});
 const of=(l:string,list=OPERATIONAL)=>list.filter(f=>grant.levels[f]===l).map(f=>f==='content'&&l==='edit'?'Create and edit content':FUNCTION_LABELS[f]);
 return {
  preset:grant.preset,expired:grant.expired,expiresAt:grant.expiresAt,duration:grant.duration,
  canEdit:of('edit'),canView:[...of('view'),...of('view',SENSITIVE)],restricted:[...of('hide'),...of('hide',SENSITIVE),...authorityKeys.filter(k=>!allows(k)).map(k=>AUTHORITY_LABELS[k].label),'Manage publishing connections','Change member permissions'],
  authority:authorityKeys.filter(allows).map(k=>AUTHORITY_LABELS[k].label),
  counts:{content:scoped.tables.Planner?.rows.length||0,tasks:scoped.tables.Tracker?.rows.length||0},
 };
}
function proposal(raw:Record<string,unknown>,projectEnd:string):Grant{
 const levels=clamp((raw.levels||{}) as Record<string,unknown>),authority=cleanAuthority(raw.authority);
 let fixed:string|null;try{fixed=normalizeExpiry(raw.expiresAt);}catch(e){throw new Refused((e as Error).message);}
 const duration=cleanDuration(raw.duration,fixed),expiresAt=effectiveExpiry(duration,fixed,projectEnd);
 return {levels,authority,preset:presetFor(levels,authority),duration,expiresAt,expired:expired(expiresAt),source:'access'};
}
export async function GET(request:Request){try{
 const {user,project}=await manager(request),q=new URL(request.url).searchParams,preview=(q.get('preview')||'').trim().toLowerCase();
 const {data,name,end}=await projectData(project,user.email);
 if(preview){
  const grant=await projectGrant(preview,project);
  if(!grant)return json({email:preview,access:null,message:preview===OWNER_EMAIL?'Admin: full access.':'No project grant here. Their People & Access permissions apply.'});
  return json({email:preview,project:{id:project,name},access:effective(data,project,grant)});
 }
 const listing=await listCollaborators(project),people=await directory(),byEmail=new Map(people.map(p=>[p.email,p.name])),now=Date.now();
 const collaborators=listing.collaborators.map(c=>({...c,name:byEmail.get(c.email)||'',staff:byEmail.has(c.email)||c.internal,
  warning:c.expired?'Access ended':c.expiresAt&&Date.parse(c.expiresAt)-now<SOON?'Ends '+c.expiresAt.slice(0,10):''}));
 return json({
  project:{id:project,name,end:end||''},collaborators,history:listing.history,directory:people,
  presets:Object.entries(PRESETS).map(([id,p])=>({id,label:p.label,summary:p.summary,levels:p.levels,authority:p.authority})),
  functions:{operational:OPERATIONAL.map(id=>({id,label:FUNCTION_LABELS[id]})),sensitive:SENSITIVE.map(id=>({id,label:FUNCTION_LABELS[id]}))},
  authority:Object.entries(AUTHORITY_LABELS).map(([id,a])=>({id,...a})),contentIncludes:CONTENT_EDIT_INCLUDES,durations:DURATION_LABELS,
 });
}catch(e){return json({error:e instanceof Error?shown(e):'Project access unavailable.'},e instanceof Refused?e.status:503);}}

/** Proposed effective access before saving. Saves nothing and acts as nobody. */
export async function POST(request:Request){try{
 const {user,project}=await manager(request,true);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(!body)throw new Refused('Nothing to preview.');
 const {data,name,end}=await projectData(project,user.email);
 return json({project:{id:project,name},access:effective(data,project,proposal(body,end))});
}catch(e){return json({error:e instanceof Error?shown(e):'Preview unavailable.'},e instanceof Refused?e.status:503);}}

export async function PUT(request:Request){try{
 const {user,project}=await manager(request,true);
 const body=await request.json().catch(()=>null) as {changes?:Array<Record<string,unknown>>}|null;
 if(!Array.isArray(body?.changes)||!body.changes.length||body.changes.length>50)throw new Refused('Nothing to save.');
 const {data}=await projectData(project,user.email);
 const changes:Change[]=body.changes.map(c=>{
  if(typeof c.email!=='string')throw new Refused('Enter a valid email address.');
  const levels=c.levels===null?null:clamp((c.levels||{}) as Record<string,unknown>);
  let expiresAt:string|null;try{expiresAt=normalizeExpiry(c.expiresAt);}catch(e){throw new Refused((e as Error).message);}
  const duration:Duration=cleanDuration(c.duration,expiresAt);
  if(levels&&duration==='date'&&(!expiresAt||expired(expiresAt)))throw new Refused('Choose an end date in the future for '+c.email+'.');
  return {email:c.email,levels,authority:cleanAuthority(c.authority),duration,expiresAt:duration==='date'?expiresAt:null,expectedRevision:typeof c.expectedRevision==='number'||c.expectedRevision===null?c.expectedRevision as number|null:undefined};
 });
 if(new Set(changes.map(c=>c.email.trim().toLowerCase())).size!==changes.length)throw new Refused('Each person can appear once.');
 let saved:string[];
 try{saved=await saveCollaborators(user.email,project,changes);}catch(e){throw new Refused(e instanceof Error?e.message:'Could not save access.',/changed while/.test(String(e))?409:400);}
 // Read the saved access back through the same path the person's Studio uses.
 const verified=await Promise.all(changes.map(async c=>{const g=await projectGrant(c.email,project);return {email:c.email.trim().toLowerCase(),access:g?effective(data,project,g):null};}));
 return json({ok:true,saved,verified});
}catch(e){return json({error:e instanceof Error?shown(e):'Could not save project access.'},e instanceof Refused?e.status:503);}}
