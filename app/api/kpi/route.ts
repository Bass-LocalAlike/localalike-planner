import {shown} from '@/lib/shown-error';
import {editorSections} from '@/lib/project-access-policy';
import {projectGrant} from '@/lib/projects/function-access-store';
import {canSee} from '@/lib/projects/function-access';
import {directProjects,getProjectScope,isAdmin} from '@/lib/access';
import {measurementTrends} from '@/lib/kpi/calculate';
import {calculateSavedResponse} from '@/lib/kpi/server-calculate';
import {refreshMetaProject} from '@/lib/kpi/meta-refresh';
import {publicMetaState} from '@/lib/kpi/meta-state';
import {metaBinding,sameMetaSource} from '@/lib/kpi/meta-refresh';
import type {KpiMutationResult} from '@/lib/kpi/presentation';
import {env} from 'cloudflare:workers';
import {decryptValue} from '@/lib/secure-value';
import type {KpiRecord} from '@/lib/kpi/model';
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {callStudio} from '@/lib/studio/server';
import {shareDb,shareNotBefore,tokenValid,mayShare,readProject,shareHeaders,type ProjectShare} from '@/lib/studio/project-shares';
import {projectEntries} from '@/lib/studio/project-scope';
import {permissionsForKpi,measurementFields,type KpiPermissions,type Kpi} from '@/lib/kpi/model';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:shareHeaders});
/** For a project grant without Budget access: drop every budget, spend and cost value from a KPI response. */
function withoutMoney(v:unknown):unknown{if(Array.isArray(v))return v.map(withoutMoney);if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).filter(([k])=>!/budget|spend|cost|amount|satang|thb|price/i.test(k)).map(([k,x])=>[k,withoutMoney(x)]));return v;}
class AccessError extends Error {constructor(message:string,public status:number){super(message);}}
function failure(e:unknown){const raw=e instanceof Error?shown(e):'KPI service is unavailable.';const message=/Missing .*?(Metric Unit|Target Value|Baseline Value)|KPI Records header missing|setupKpiService/.test(raw)?'The sheet layout has changed. Install the supplied KPI script replacements and use record targets before reporting. Existing records are preserved.':raw;const status=e instanceof AccessError?e.status:/denied|permission|Only KPI|Authenticated/.test(message)?403:/changed|already|incomplete/.test(message)?409:/required|Invalid|must|before|Unknown|cannot|greater|[Uu]se a|out of range|choose one of|validation rules|Record Date/.test(message)?400:502;return json({error:message,retryable:status===502},status);}
async function context(request:Request){
 const p=new URL(request.url).searchParams,token=p.get('share'),user=await getChatGPTUser();
 let grant:Awaited<ReturnType<typeof projectGrant>>=null;
 if(user){const limited=await directProjects?.(user.email),project=(p.get('project')||'').trim();
  // A project grant reads KPIs only with KPIs: View, only for that project, never through a share link, history or a change.
  if(limited?.includes(project))grant=await projectGrant(user.email,project);
  const kpiView=!!grant&&!grant.expired&&canSee(grant.levels,'kpis')&&request.method==='GET'&&!p.has('history')&&!p.has('recordHistory');
  if(limited?.length&&(token||!project||!editorSections(limited,project).kpis&&!kpiView))throw new AccessError('Restricted project.',403);const scope=await getProjectScope(user.email);if(!grant&&scope!==null&&(token||!scope.includes(p.get('project')||'')))throw new AccessError('Access is limited to your selected projects.',403);}
 if(token){if(!tokenValid(token))throw new AccessError('This share link is unavailable.',404);const share=await shareDb().prepare('SELECT token,project_id,kind,active,created_by FROM project_shares WHERE token = ? AND active = 1 AND created_at > ?').bind(token,shareNotBefore()).first<ProjectShare>();if(!share||!await mayShare(share.created_by,share.kind))throw new AccessError('This share link is unavailable or disabled.',404);return {user,share,projectId:share.project_id,grant:null};}
 if(!user)throw new AccessError('Sign in required.',401);
 return {user,share:null,projectId:p.get('project')||'',grant};
}
async function permissions(email:string|undefined,projectId:string){if(!email)return permissionsForKpi();try{const result=await callStudio({action:'kpi.permissions',actorEmail:email,projectId},1) as {permissions:KpiPermissions};return permissionsForKpi(result.permissions);}catch{return permissionsForKpi();}}
export async function GET(request:Request){try{
 const c=await context(request),strip=!!c.grant&&!canSee(c.grant.levels,'budget'),out=(v:unknown)=>json(strip?withoutMoney(v):v),p=new URL(request.url).searchParams,permission=await permissions(c.user?.email,c.projectId),privateAccess=permission.history;
 const actor=c.share&&!privateAccess?c.share.created_by:c.user?.email;if(!actor)throw new AccessError('Sign in required.',401);
 if(p.has('deliverables')){if(!permission.report||!c.projectId)throw new AccessError('Reporting permission is required.',403);let kind=c.share?.kind;if(!kind)kind=c.projectId.startsWith('EXH')?'Exhibitions':'Projects';const {data,parent}=await readProject(c.projectId,kind,actor).catch(async e=>{if(kind==='Projects')return readProject(c.projectId,'Join-Tour',actor);throw e;});const items=projectEntries(data,c.projectId,parent.category as 'Projects'|'Join-Tour'|'Exhibitions').filter(e=>e.source==='Planner'||e.source==='Tracker');return out({deliverables:items.map(e=>({id:e.source+':'+e.record.id,title:e.title,category:e.category}))});}
 if(p.has('records')||p.has('recordHistory')){if(!c.projectId)throw new AccessError('Choose a project first.',400);if(p.has('recordHistory')&&!permission.history)throw new AccessError('Reporting permission is required.',403);const result=await callStudio({action:p.has('recordHistory')?'kpi.records.history':'kpi.records.list',projectId:c.projectId,recordId:p.get('recordHistory')||undefined,actorEmail:actor},1) as {records?:Array<Record<string,unknown>>;syncWarning?:string};if(c.share&&!privateAccess){delete (result as Record<string,unknown>).budgetAllocations;delete (result as Record<string,unknown>).budgetHistory;}if(c.share&&!privateAccess&&result.records)result.records=result.records.map(r=>({...Object.fromEntries(['id','projectId','measurementType','completionProgress','numericProgress','verified','relatedKpiIds'].map(h=>[h,r[h]])),version:'',editableFields:[],values:Object.fromEntries(['Record ID','Record Name','Record Type','Category','Channel','Planned Date','Record Date','Status','Archived At','KPI Inclusion','Record Target','Baseline','Metric Name','Metric Value','Verification Status'].map(h=>[h,(r.values as Record<string,unknown>)[h]]))}));if(permission.report&&result.records){try{const prefix=`kpi_meta:${encodeURIComponent(c.projectId)}:`;const saved=await env.DB!.prepare('SELECT key, encrypted_value AS value FROM meta_settings WHERE substr(key, 1, ?) = ?').bind(prefix.length,prefix).all<{key:string;value:string}>();const snapshots=new Map<string,any>();for(const row of saved.results||[])try{snapshots.set(row.key.slice(prefix.length),JSON.parse(await decryptValue(row.value)));}catch{}result.records=result.records.map(r=>{const snapshot=snapshots.get(String(r.id));return snapshot&&snapshot.evidenceUrl===(r.values as Record<string,unknown>)['Evidence URL']?{...r,metaSync:publicMetaState({...snapshot,approved:r.verified&&sameMetaSource(snapshot.approvalBinding,r as unknown as KpiRecord),pending:!!snapshot.pending})}:r;});}catch{result.syncWarning="Records loaded. Linked-source refresh status is temporarily unavailable; retry refresh shortly.";}}return out(p.has('records')?await calculateSavedResponse(result,actor,c.projectId,!c.share||privateAccess):result);}
 const action=p.has('history')?'kpi.getHistory':c.projectId?'kpi.getProject':'kpi.getDashboard';if(action==='kpi.getHistory'&&!privateAccess)throw new AccessError('Reporting permission is required to view history.',403);
 let body=await callStudio({action,actorEmail:actor,projectId:c.projectId||undefined,kpiId:p.get('history')||undefined,offset:Math.max(0,Number(p.get('offset'))||0),limit:50,includeInactive:permission.admin&&p.get('archived')==='1',start:p.get('start')||undefined,end:p.get('end')||undefined},1) as Record<string,unknown>;
 if(p.has('history')&&body.kpi){const rows=await callStudio({action:'kpi.records.list',actorEmail:actor,projectId:c.projectId},1) as {records:KpiRecord[]};body.trend=measurementTrends(body.kpi as Kpi,rows.records);}
 if(Array.isArray(body.kpis)){
  if(c.projectId)body=await calculateSavedResponse(body,actor,c.projectId);
  else {const allowedParents=p.has('parents')?new Set((p.get('parents')||'').split(',').filter(Boolean)):null;const groups=new Map<string,Kpi[]>();for(const k of body.kpis as Kpi[]){if(allowedParents&&!allowedParents.has(k.projectId))continue;groups.set(k.projectId,[...(groups.get(k.projectId)||[]),k]);}const updated:Kpi[]=[];const pending=[...groups.entries()];for(let i=0;i<pending.length;i+=2){const batch=await Promise.all(pending.slice(i,i+2).map(async([id,kpis])=>(await calculateSavedResponse({kpis},actor,id)).kpis));updated.push(...batch.flat());}body.kpis=updated;}
  const computed=body.kpis as Kpi[];const statuses:Record<string,number>={};for(const k of computed)statuses[k.status]=(statuses[k.status]||0)+1;body.summary={total:computed.length,achieved:computed.filter(k=>['Achieved','Overachieved'].includes(k.status)).length,statuses};
 }
 if(c.share&&!privateAccess){const kpis=body.kpis as Kpi[];return out({kpis:kpis.map(k=>({id:k.id,projectId:k.projectId,currentValue:k.currentValue,targetValue:k.targetValue,baselineValue:k.baselineValue,currentValueUnit:k.currentValueUnit,progress:k.progress,progressPercent:k.progressPercent,status:k.status,lastUpdated:k.lastUpdated,mode:k.mode,reportedClips:k.reportedClips,qualifyingClips:k.qualifyingClips,requiredClips:k.requiredClips,compliancePercent:k.compliancePercent,reportingMethod:k.reportingMethod,recordRule:k.recordRule,recordCoverage:k.recordCoverage,definition:Object.fromEntries(['KPI Name','KPI Category','Metric Unit','Platform','Owner','Deadline'].map(h=>[h,k.definition[h]]))})),categories:body.categories,permissions:permission,apiVersion:body.apiVersion});}
 const project=body.project as Record<string,unknown>|undefined;return out({...body,project:project?{'Project ID':project['Project ID'],'Project Name':project['Project Name']}:undefined,permissions:permission});
 }catch(e){return failure(e);}}
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError('Open this action from Planner.',403);
 const c=await context(request);if(!c.user)throw new AccessError('Sign in required.',401);if(!c.projectId)throw new AccessError('Choose a project first.',400);
 if(request.headers.get('X-Background-Save')==='1'&&request.headers.get('X-Save-Owner')?.toLowerCase()!==c.user.email.toLowerCase())throw new AccessError('Sign in with the account that queued this save.',403);
 const actorEmail=c.user.email;
 const input=await request.json() as Record<string,unknown>,action=String(input.action),allowed=['kpi.create','kpi.updateDefinition','kpi.getAccess','kpi.setAccess','kpi.addCategory','kpi.records.create','kpi.records.update','kpi.records.verify','kpi.records.setRule','kpi.records.syncMeta','kpi.records.refreshMeta','kpi.records.setAllocation'];if(!allowed.includes(action))throw new AccessError('Unsupported KPI action.',400);
 if(action==='kpi.records.refreshMeta')return json(await refreshMetaProject(c.user.email,c.projectId,{recordIds:input.recordIds as string[]|undefined,approve:input.approve===true,force:input.force===true,resolution:input.resolution as 'accept'|'keep'|undefined,expectedSourceValue:input.expectedSourceValue as number|undefined}));
 const permission=await permissions(c.user.email,c.projectId),changes=input.changes as Record<string,unknown>|undefined;
 if(action.startsWith('kpi.records.')){const allowed=['kpi.records.create','kpi.records.update','kpi.records.syncMeta'].includes(action)?permission.report:action==='kpi.records.setRule'?permission.admin:permission.edit;if(!allowed)throw new AccessError('You do not have permission for this record action.',403);}else if(action==='kpi.recordProgress'?!permission.report:['kpi.create','kpi.addCategory'].includes(action)?!permission.create:action==='kpi.updateDefinition'?!permission.edit:!permission.admin)throw new AccessError('You do not have permission for this KPI action.',403);
 // A project's KPI admin gives up to editor. Making someone a KPI admin is for a site Admin; the record service also refuses changing or removing one.
 if(action==='kpi.setAccess'&&String(input.role)==='admin'&&!await isAdmin(c.user.email))throw new AccessError('Only a site Admin can grant KPI admin.',403);
 if(action==='kpi.records.syncMeta')return json(await refreshMetaProject(c.user.email,c.projectId,{recordIds:[String(input.recordId)],force:true}));
 if(action==='kpi.updateDefinition'&&!permission.admin&&Object.keys(changes||{}).some(h=>measurementFields.includes(h)))throw new AccessError('Only admins can change targets, measurement rules or archive KPIs.',403);
 if(changes?.['Project ID']&&changes['Project ID']!==c.projectId)throw new AccessError('Project mismatch.',400);
 // Approval is decided by the deployed record service. Older retained verifyNow flags are ignored.
 // Whitelist transport fields; actor identity and parent scope always come from verified context.
 const safe=Object.fromEntries(['kpiId','changes','expectedVersion','requestId','value','reportingDate','clipId','evidenceUrl','notes','supersedesUpdateId','email','role','name','recordId','measurementType','verified','rule','confirmSwitch','allocation','reviewState'].filter(key=>input[key]!==undefined).map(key=>[key,input[key]]));
 const result=await callStudio({...safe,action,projectId:c.projectId,actorEmail:c.user.email},1) as KpiMutationResult;
 async function refreshRecordVersion(){if(!['kpi.records.create','kpi.records.update','kpi.records.verify'].includes(action))return;if(!result.record||Object.values(result.record.values).some(v=>v===null)){const rows=await callStudio({action:'kpi.records.list',projectId:c.projectId,actorEmail},1) as {records:KpiRecord[]};result.record=rows.records.find(r=>r.id===result.id)||null;}}
 // Sheets stores null cells as blanks; use its canonical version before a follow-up edit or approval.
 await refreshRecordVersion();
 await refreshRecordVersion();
 // Exact retries may return only a receipt; enrich the response without another write.
 if(['kpi.records.create','kpi.records.update','kpi.records.verify'].includes(action)&&!result.record){const rows=await callStudio({action:'kpi.records.list',projectId:c.projectId,actorEmail:c.user.email},1) as {records:KpiRecord[]};result.record=rows.records.find(r=>r.id===result.id)||null;}
 if(action.startsWith('kpi.records.')&&!result.kpis){try{const project=await callStudio({action:'kpi.getProject',projectId:c.projectId,actorEmail:c.user.email},1) as {kpis:Kpi[]};result.kpis=project.kpis;}catch{result.recalculationWarning='The result is saved. Reconnecting to the KPI summary; refresh once if the total is still old.';}}
 return json(['kpi.getAccess','kpi.setAccess','kpi.addCategory'].includes(action)?result:await calculateSavedResponse(result,actorEmail,c.projectId));
 }catch(e){return failure(e);}}
