import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {callStudio} from '@/lib/studio/server';
import {shareDb,tokenValid,mayShare,readProject,shareHeaders,type ProjectShare} from '@/lib/studio/project-shares';
import {projectEntries} from '@/lib/studio/project-scope';
import {permissionsForKpi,measurementFields,type KpiPermissions,type Kpi} from '@/lib/kpi/model';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:shareHeaders});
class AccessError extends Error {constructor(message:string,public status:number){super(message);}}
function failure(e:unknown){const message=e instanceof Error?e.message:'KPI service is unavailable.';const status=e instanceof AccessError?e.status:/denied|permission|Only KPI|Authenticated/.test(message)?403:/changed|already|incomplete/.test(message)?409:/required|Invalid|must|before|Unknown|cannot|greater|Use a/.test(message)?400:502;return json({error:message,retryable:status===502},status);}
async function context(request:Request){
 const p=new URL(request.url).searchParams,token=p.get('share'),user=await getChatGPTUser();
 if(token){if(!tokenValid(token))throw new AccessError('This share link is unavailable.',404);const share=await shareDb().prepare('SELECT token,project_id,kind,active,created_by FROM project_shares WHERE token = ? AND active = 1').bind(token).first<ProjectShare>();if(!share||!await mayShare(share.created_by,share.kind))throw new AccessError('This share link is unavailable or disabled.',404);return {user,share,projectId:share.project_id};}
 if(!user)throw new AccessError('Sign in required.',401);
 return {user,share:null,projectId:p.get('project')||''};
}
async function permissions(email:string|undefined,projectId:string){if(!email)return permissionsForKpi();try{const result=await callStudio({action:'kpi.permissions',actorEmail:email,projectId},1) as {permissions:KpiPermissions};return permissionsForKpi(result.permissions);}catch{return permissionsForKpi();}}
export async function GET(request:Request){try{
 const c=await context(request),p=new URL(request.url).searchParams,permission=await permissions(c.user?.email,c.projectId),privateAccess=permission.history;
 const actor=c.share&&!privateAccess?c.share.created_by:c.user?.email;if(!actor)throw new AccessError('Sign in required.',401);
 if(p.has('deliverables')){if(!permission.report||!c.projectId)throw new AccessError('Reporting permission is required.',403);let kind=c.share?.kind;if(!kind)kind=c.projectId.startsWith('EXH')?'Exhibitions':'Projects';const {data,parent}=await readProject(c.projectId,kind).catch(async e=>{if(kind==='Projects')return readProject(c.projectId,'Join-Tour');throw e;});const items=projectEntries(data,c.projectId,parent.category as 'Projects'|'Join-Tour'|'Exhibitions').filter(e=>e.source==='Planner'||e.source==='Tracker');return json({deliverables:items.map(e=>({id:e.source+':'+e.record.id,title:e.title,category:e.category}))});}
 const action=p.has('history')?'kpi.getHistory':c.projectId?'kpi.getProject':'kpi.getDashboard';if(action==='kpi.getHistory'&&!privateAccess)throw new AccessError('Reporting permission is required to view history.',403);
 const body=await callStudio({action,actorEmail:actor,projectId:c.projectId||undefined,kpiId:p.get('history')||undefined,offset:Math.max(0,Number(p.get('offset'))||0),limit:50,includeInactive:permission.admin&&p.get('archived')==='1',start:p.get('start')||undefined,end:p.get('end')||undefined},1) as Record<string,unknown>;
 if(c.share&&!privateAccess){const kpis=body.kpis as Kpi[];return json({kpis:kpis.map(k=>({id:k.id,projectId:k.projectId,currentValue:k.currentValue,currentValueUnit:k.currentValueUnit,progress:k.progress,progressPercent:k.progressPercent,status:k.status,lastUpdated:k.lastUpdated,mode:k.mode,reportedClips:k.reportedClips,qualifyingClips:k.qualifyingClips,requiredClips:k.requiredClips,compliancePercent:k.compliancePercent,definition:Object.fromEntries(['KPI Name','KPI Category','Metric Unit','Target Value','Baseline Value','Platform','Owner','Deadline'].map(h=>[h,k.definition[h]]))})),categories:body.categories,permissions:permission,apiVersion:body.apiVersion});}
 const project=body.project as Record<string,unknown>|undefined;return json({...body,project:project?{'Project ID':project['Project ID'],'Project Name':project['Project Name']}:undefined,permissions:permission});
 }catch(e){return failure(e);}}
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError('Open this action from Planner.',403);
 const c=await context(request);if(!c.user)throw new AccessError('Sign in required.',401);if(!c.projectId)throw new AccessError('Choose a project first.',400);
 const input=await request.json() as Record<string,unknown>,action=String(input.action),allowed=['kpi.create','kpi.updateDefinition','kpi.recordProgress','kpi.getAccess','kpi.setAccess','kpi.addCategory'];if(!allowed.includes(action))throw new AccessError('Unsupported KPI action.',400);
 const permission=await permissions(c.user.email,c.projectId),changes=input.changes as Record<string,unknown>|undefined;
 if(action==='kpi.recordProgress'?!permission.report:['kpi.create','kpi.addCategory'].includes(action)?!permission.create:action==='kpi.updateDefinition'?!permission.edit:!permission.admin)throw new AccessError('You do not have permission for this KPI action.',403);
 if(action==='kpi.updateDefinition'&&!permission.admin&&Object.keys(changes||{}).some(h=>measurementFields.includes(h)))throw new AccessError('Only admins can change targets, measurement rules or archive KPIs.',403);
 if(changes?.['Project ID']&&changes['Project ID']!==c.projectId)throw new AccessError('Project mismatch.',400);
 // Whitelist transport fields; actor identity and parent scope always come from verified context.
 const safe=Object.fromEntries(['kpiId','changes','expectedVersion','requestId','value','reportingDate','clipId','evidenceUrl','notes','supersedesUpdateId','email','role','name'].filter(key=>input[key]!==undefined).map(key=>[key,input[key]]));
 return json(await callStudio({...safe,action,projectId:c.projectId,actorEmail:c.user.email},1));
 }catch(e){return failure(e);}}
