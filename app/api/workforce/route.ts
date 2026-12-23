import {shown} from '@/lib/shown-error';
import {isAgentRequest} from '@/lib/workforce/principal';
import {getRole,canManageRoles,listMembers,getProjectScope} from '@/lib/access';
import {allowsProject} from '@/lib/project-access-policy';
import type {SupervisionMember} from '@/lib/workforce/supervision';
import {agentStates,controlTask,isOwner} from '@/lib/workforce/controls';
import {directoryContacts,type Contact} from '@/lib/workforce/email';
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {queue,saveAssignment,type Command} from '@/lib/workforce/service';
import {projectCategory,value,type Dataset} from '@/lib/studio/model';
const headers={'Cache-Control':'no-store'};
class SourceFailure extends Error {}
async function writeCall(body:Record<string,unknown>){try{return await callStudio(body,1);}catch(error){if(error instanceof Error&&'status' in error&&error.status===409)throw error;throw new SourceFailure('The source did not confirm this save. Retry the original request to recover its result.');}}
async function context(){const user=await getChatGPTUser();if(!user)return null;const permission=await pageAccess(user.email,'marketing.tasks');return {user,permission};}
async function parents(email:string){
 const result:Array<{source:'Planner'|'Project';id:string;title:string}>=[];
 const content=await pageAccess(email,'marketing.content_studio');
 const categories={Projects:await pageAccess(email,'marketing.projects'),Exhibitions:await pageAccess(email,'marketing.exhibitions'),'Join-Tour':await pageAccess(email,'marketing.join_tour')};
 const sheets=[...(content.view?['Planner']:[]),...(Object.values(categories).some(p=>p.view)?['Project']:[])];
 if(!sheets.length)return result;
 const scope=await getProjectScope(email);
 const data=await callStudio({action:'v4.studio',sheets,currentUserEmail:email}) as unknown as Dataset;
 for(const source of ['Planner','Project'] as const){const table=data.tables[source];if(!table)continue;for(const row of table.rows){const category=source==='Project'?projectCategory(value(table,row,'Project Type')):null;if(source==='Project'&&!allowsProject(scope,row.id))continue;if(source==='Planner'&&scope!==null)continue;if(source==='Project'&&(!category||!categories[category as keyof typeof categories]?.view))continue;result.push({source,id:row.id,title:value(table,row,source==='Planner'?'Topic / Campaign':'Project Name')||row.id});}}
 return result;
}
export async function GET(request:Request){try{
 const ctx=await context();if(!ctx)return NextResponse.json({error:'Sign in required'},{status:401,headers});if(!ctx.permission.view)return NextResponse.json({error:'Task access required'},{status:403,headers});
 if(request&&new URL(request.url).searchParams.get('activity')==='1'){const source=await callStudio({action:'v4.studio',sheets:['Tracker'],currentUserEmail:ctx.user.email}) as unknown as Dataset;if(!source.tables.Tracker)throw Error('Task source unavailable.');const permitted=await parents(ctx.user.email);const tasks=queue(source.tables.Tracker).filter(t=>permitted.some(p=>p.source===t.parentSource&&p.id===t.parentId));return NextResponse.json({tasks,controls:agentStates(controlTask(queue(source.tables.Tracker))?.assignment),observedAt:new Date().toISOString(),actorEmail:ctx.user.email},{headers});}
 const [source,directory,relatedParents]=await Promise.all([
  callStudio({action:'v4.studio',sheets:['Tracker'],currentUserEmail:ctx.user.email}),
  ctx.permission.edit?callStudio({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:true}):Promise.resolve(null),
  parents(ctx.user.email),
 ]);
 const data=source as unknown as Dataset;if(!data.tables.Tracker)throw Error('Task source unavailable.');
 let team:string[]=[],contacts:Contact[]=[];
 if(directory){contacts=directoryContacts(directory as unknown as {headers?:string[];schema?:{headers:string[]};rows:Array<{values:string[]}>});team=contacts.map(c=>c.name);}
 const tasks=queue(data.tables.Tracker).filter(t=>relatedParents.some(p=>p.source===t.parentSource&&p.id===t.parentId)),canConfigure=canManageRoles(await getRole(ctx.user.email)),members:SupervisionMember[]=canConfigure?await supervisionMembers(contacts):[];
 return NextResponse.json({canConfigure,members,controls:agentStates(controlTask(queue(data.tables.Tracker))?.assignment),controlTaskId:controlTask(tasks)?.id,canControl:isOwner(ctx.user.email),actorEmail:ctx.user.email,observedAt:new Date().toISOString(),tasks:tasks.map(task=>({...task,emailDraft:null})),contacts,parents:relatedParents,team,canEdit:ctx.permission.edit,execution:{verified:false,mode:'external-workflow',detail:'Assignments are saved here. An authorized desktop workflow can pick them up using existing connections. Unattended pickup, email and delivery remain unverified until a real scheduled round trip is recorded.'}}, {headers});
 }catch{return NextResponse.json({error:'Workforce sources could not be loaded. Refresh to retry the existing database connection.'},{status:502,headers});}}
export async function POST(request:Request){try{
 const ctx=await context();if(!ctx)return NextResponse.json({error:'Sign in required'},{status:401,headers});if(!ctx.permission.edit)return NextResponse.json({error:'Task editing permission required'},{status:403,headers});
 if(request.headers.get('origin')&&request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Use the planner to save this assignment.'},{status:403,headers});
 if(!request.headers.get('content-type')?.includes('application/json'))return NextResponse.json({error:'JSON request required'},{status:415,headers});
 if(Number(request.headers.get('content-length'))>200000)return NextResponse.json({error:'Request too large'},{status:413,headers});
 const raw=await request.text();if(raw.length>200000)return NextResponse.json({error:'Request too large'},{status:413,headers});const body=JSON.parse(raw) as Command;
 const canConfigure=canManageRoles(await getRole(ctx.user.email));const directory=canConfigure?await writeCall({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:true}):null;const members=canConfigure?await supervisionMembers(directoryContacts(directory as Parameters<typeof directoryContacts>[0])):[];
 const parentList=await parents(ctx.user.email).catch(()=>{throw new SourceFailure('Task sources did not respond. Retry the original request.');});const result=await saveAssignment(writeCall,body,ctx.user.email,async(source,id)=>parentList.some(p=>p.source===source&&p.id===id),undefined,{agentPrincipal:isAgentRequest(request),canConfigure:canConfigure&&!isAgentRequest(request),members,canRespond:async(email,source,id)=>{if(!await getRole(email))return false;return (await parents(email)).some(p=>p.source===source&&p.id===id);}});
 // Submitted, approved or sent-back AI work updates its shared approval step straight away (reads repair it otherwise).
 if(body.id&&['submit','approve','revise','cancel','supersede','complete','start'].includes(body.action))try{const {syncAiApprovals}=await import('@/lib/approvals/ai-sync');await syncAiApprovals(await writeCall({action:'v4.studio',sheets:['Tracker']}) as unknown as import('@/lib/studio/model').Dataset,[body.id]);}catch{/* The approval step is recovered on the next read. */}
 return NextResponse.json(result,{headers});
 }catch(error){return NextResponse.json({error:error instanceof Error?shown(error):'Assignment could not be saved'},{status:error instanceof SourceFailure?502:error instanceof Error&&'status' in error&&error.status===409?409:400,headers});}}

async function supervisionMembers(contacts:Contact[]):Promise<SupervisionMember[]>{const accounts=await listMembers();return accounts.filter(m=>m.role==='owner'||contacts.filter(c=>c.email===m.email).length===1).map(m=>({email:m.email,name:contacts.find(c=>c.email===m.email)?.name||m.email,taskAccess:['read','edit'].includes(m.permissions['marketing.tasks'])}));}
