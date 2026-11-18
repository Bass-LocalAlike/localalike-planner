import {refreshMetaProject} from '@/lib/kpi/meta-refresh';
import {publicMetaState} from '@/lib/kpi/meta-state';
import {env} from 'cloudflare:workers';
import {encryptValue,decryptValue} from '@/lib/secure-value';
import {linkedPost,metricKind} from '@/lib/meta/kpi-post';
import type {KpiRecord} from '@/lib/kpi/model';
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {callStudio} from '@/lib/studio/server';
import {shareDb,tokenValid,mayShare,readProject,shareHeaders,type ProjectShare} from '@/lib/studio/project-shares';
import {projectEntries} from '@/lib/studio/project-scope';
import {permissionsForKpi,measurementFields,type KpiPermissions,type Kpi} from '@/lib/kpi/model';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:shareHeaders});
class AccessError extends Error {constructor(message:string,public status:number){super(message);}}
function failure(e:unknown){const message=e instanceof Error?e.message:'KPI service is unavailable.';const status=e instanceof AccessError?e.status:/denied|permission|Only KPI|Authenticated/.test(message)?403:/changed|already|incomplete/.test(message)?409:/required|Invalid|must|before|Unknown|cannot|greater|[Uu]se a|out of range/.test(message)?400:502;return json({error:message,retryable:status===502},status);}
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
 if(p.has('records')||p.has('recordHistory')){if(!c.projectId)throw new AccessError('Choose a project first.',400);if(p.has('recordHistory')&&!permission.history)throw new AccessError('Reporting permission is required.',403);const result=await callStudio({action:p.has('recordHistory')?'kpi.records.history':'kpi.records.list',projectId:c.projectId,recordId:p.get('recordHistory')||undefined,actorEmail:actor},1) as {records?:Array<Record<string,unknown>>;syncWarning?:string};if(c.share&&!privateAccess&&result.records)result.records=result.records.map(r=>({...Object.fromEntries(['id','projectId','measurementType','completionProgress','numericProgress','verified','relatedKpiIds'].map(h=>[h,r[h]])),version:'',editableFields:[],values:Object.fromEntries(['Record ID','Record Name','Record Type','Category','Channel','Planned Date','Record Date','Status','Record Target','Metric Name','Metric Value','Verification Status'].map(h=>[h,(r.values as Record<string,unknown>)[h]]))}));if(permission.report&&result.records){try{const prefix=`kpi_meta:${encodeURIComponent(c.projectId)}:`;const saved=await env.DB!.prepare('SELECT key, encrypted_value AS value FROM meta_settings WHERE substr(key, 1, ?) = ?').bind(prefix.length,prefix).all<{key:string;value:string}>();const snapshots=new Map<string,any>();for(const row of saved.results||[])try{snapshots.set(row.key.slice(prefix.length),JSON.parse(await decryptValue(row.value)));}catch{}result.records=result.records.map(r=>{const snapshot=snapshots.get(String(r.id));return snapshot&&snapshot.evidenceUrl===(r.values as Record<string,unknown>)['Evidence URL']?{...r,metaSync:publicMetaState(snapshot)}:r;});}catch{result.syncWarning="Records loaded. Linked-source refresh status is temporarily unavailable; retry refresh shortly.";}}return json(result);}
 const action=p.has('history')?'kpi.getHistory':c.projectId?'kpi.getProject':'kpi.getDashboard';if(action==='kpi.getHistory'&&!privateAccess)throw new AccessError('Reporting permission is required to view history.',403);
 const body=await callStudio({action,actorEmail:actor,projectId:c.projectId||undefined,kpiId:p.get('history')||undefined,offset:Math.max(0,Number(p.get('offset'))||0),limit:50,includeInactive:permission.admin&&p.get('archived')==='1',start:p.get('start')||undefined,end:p.get('end')||undefined},1) as Record<string,unknown>;
 if(c.share&&!privateAccess){const kpis=body.kpis as Kpi[];return json({kpis:kpis.map(k=>({id:k.id,projectId:k.projectId,currentValue:k.currentValue,currentValueUnit:k.currentValueUnit,progress:k.progress,progressPercent:k.progressPercent,status:k.status,lastUpdated:k.lastUpdated,mode:k.mode,reportedClips:k.reportedClips,qualifyingClips:k.qualifyingClips,requiredClips:k.requiredClips,compliancePercent:k.compliancePercent,reportingMethod:k.reportingMethod,recordRule:k.recordRule,recordCoverage:k.recordCoverage,definition:Object.fromEntries(['KPI Name','KPI Category','Metric Unit','Target Value','Baseline Value','Platform','Owner','Deadline'].map(h=>[h,k.definition[h]]))})),categories:body.categories,permissions:permission,apiVersion:body.apiVersion});}
 const project=body.project as Record<string,unknown>|undefined;return json({...body,project:project?{'Project ID':project['Project ID'],'Project Name':project['Project Name']}:undefined,permissions:permission});
 }catch(e){return failure(e);}}
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError('Open this action from Planner.',403);
 const c=await context(request);if(!c.user)throw new AccessError('Sign in required.',401);if(!c.projectId)throw new AccessError('Choose a project first.',400);
 const input=await request.json() as Record<string,unknown>,action=String(input.action),allowed=['kpi.create','kpi.updateDefinition','kpi.recordProgress','kpi.getAccess','kpi.setAccess','kpi.addCategory','kpi.records.create','kpi.records.update','kpi.records.verify','kpi.records.setRule','kpi.records.syncMeta','kpi.records.refreshMeta'];if(!allowed.includes(action))throw new AccessError('Unsupported KPI action.',400);
 if(action==='kpi.records.refreshMeta')return json(await refreshMetaProject(c.user.email,c.projectId,{recordIds:input.recordIds as string[]|undefined,approve:input.approve===true,force:input.force===true}));
 const permission=await permissions(c.user.email,c.projectId),changes=input.changes as Record<string,unknown>|undefined;
 if(action.startsWith('kpi.records.')){const allowed=['kpi.records.create','kpi.records.update','kpi.records.syncMeta'].includes(action)?permission.report:action==='kpi.records.setRule'?permission.admin:permission.edit;if(!allowed)throw new AccessError('You do not have permission for this record action.',403);}else if(action==='kpi.recordProgress'?!permission.report:['kpi.create','kpi.addCategory'].includes(action)?!permission.create:action==='kpi.updateDefinition'?!permission.edit:!permission.admin)throw new AccessError('You do not have permission for this KPI action.',403);
 if(action==='kpi.records.syncMeta'){
  const result=await callStudio({action:'kpi.records.list',projectId:c.projectId,actorEmail:c.user.email},1) as {records:KpiRecord[]};
  const record=result.records.find(r=>r.id===input.recordId&&r.projectId===c.projectId);
  if(!record)throw new AccessError('Record not found in this project.',404);
  const metric=record.measurementType==='Completion'?null:metricKind(record.values['Metric Name']);
  if(record.measurementType!=='Completion'&&!metric)throw new AccessError('This metric is not supported for automatic reporting. Keep manual input.',400);
  const snapshot=await linkedPost(String(record.values['Evidence URL']||''),metric);
  await env.DB!.prepare('INSERT INTO meta_settings (key, encrypted_value, updated_by, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET encrypted_value=excluded.encrypted_value, updated_by=excluded.updated_by, updated_at=excluded.updated_at').bind(`kpi_meta:${encodeURIComponent(c.projectId)}:${record.id}`,await encryptValue(JSON.stringify({...snapshot,evidenceUrl:record.values['Evidence URL']})),c.user.email,snapshot.syncedAt).run();
  const changes:Record<string,unknown>={};
  if(snapshot.actual!==null){if(!record.editableFields.includes('Metric Value'))throw new AccessError('Metric Value is formula-controlled or read-only. Meta matched the post; update the source formula or keep manual reporting.',400);changes['Metric Value']=snapshot.actual;}
  // The existing audited update path applies these values, with optimistic concurrency and review.
  return json({snapshot,changes,expectedVersion:record.version,recordId:record.id});
 }
 if(action==='kpi.updateDefinition'&&!permission.admin&&Object.keys(changes||{}).some(h=>measurementFields.includes(h)))throw new AccessError('Only admins can change targets, measurement rules or archive KPIs.',403);
 if(changes?.['Project ID']&&changes['Project ID']!==c.projectId)throw new AccessError('Project mismatch.',400);
 // Whitelist transport fields; actor identity and parent scope always come from verified context.
 if(input.verifyNow===true&&!permission.edit)throw new AccessError('Editor permission is required to verify results.',403);
 const safe=Object.fromEntries(['kpiId','changes','expectedVersion','requestId','value','reportingDate','clipId','evidenceUrl','notes','supersedesUpdateId','email','role','name','recordId','measurementType','verified','rule','confirmSwitch'].filter(key=>input[key]!==undefined).map(key=>[key,input[key]]));
 const result=await callStudio({...safe,action,projectId:c.projectId,actorEmail:c.user.email},1) as {id?:string;savedVersion?:string};
 if(input.verifyNow===true&&['kpi.records.create','kpi.records.update'].includes(action)){
  if(!permission.edit)throw new AccessError('Editor permission is required to verify results.',403);
  const {records}=await callStudio({action:'kpi.records.list',projectId:c.projectId,actorEmail:c.user.email},1) as {records:KpiRecord[]};
  const record=records.find(r=>r.id===result.id);
  if(!record)throw new AccessError('Saved record could not be found. Retry the same save.',502);
  if(result.savedVersion!==record.version)throw new AccessError('This record changed after saving. Review it before verifying.',409);
  if(!record.verified)await callStudio({action:'kpi.records.verify',projectId:c.projectId,actorEmail:c.user.email,recordId:record.id,expectedVersion:record.version,verified:true,requestId:String(input.requestId)+':verify'},1);
 }
 return json(result);
 }catch(e){return failure(e);}}
