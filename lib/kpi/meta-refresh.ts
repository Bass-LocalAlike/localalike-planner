import {recordExcluded} from './calculate';
import {calculateWorkspace} from './calculate';
import {callStudio} from '@/lib/studio/server';
import {permissionsForKpi,type KpiRecord,type Kpi} from './model';
import {linkedPost,metricKind,socialLink,metaReadContext} from '@/lib/meta/kpi-post';
import {readMetaState,writeMetaState,recordMetaKey,publicMetaState,projectMetaStates} from './meta-state';
import {supportsMetaRefresh} from './meta-support';
export const META_FRESH_MS=60*60*1000;
export function metaBinding(r:KpiRecord){return JSON.stringify([r.projectId,r.id,r.measurementType,[...r.relatedKpiIds].sort(),...['Evidence URL','Metric Name','Record Type','Category','Channel','Record Target','Source Reference'].map(h=>r.values[h]??'')]);}
export function sameMetaSource(binding:unknown,r:KpiRecord){try{const old=JSON.parse(String(binding)),current=JSON.parse(metaBinding(r));if(!Array.isArray(old)||old.length!==current.length)return false;old.splice(9,1);current.splice(9,1);return JSON.stringify(old)===JSON.stringify(current);}catch{return false;}}
function eligible(r:KpiRecord){return r.values['Verification Status']!=='Draft'&&!recordExcluded(r)&&!!socialLink(r.values['Evidence URL'])&&!/^(cancelled|canceled|rejected|not kpis \[factors\])$/i.test(String(r.values.Status||''));}
async function digest(value:unknown){const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))));return [...bytes].map(v=>v.toString(16).padStart(2,'0')).join('');}
export async function refreshMetaProject(email:string,projectId:string,input:{recordIds?:string[];approve?:boolean;force?:boolean;approvedOnly?:boolean;resolution?:'accept'|'keep';expectedSourceValue?:number}={}){
 const permission=permissionsForKpi((await callStudio({action:'kpi.permissions',actorEmail:email,projectId},1) as any).permissions);
 if(!permission.report)throw new Error('Reporting permission is required.');
 if(input.resolution&&!['accept','keep'].includes(input.resolution))throw new Error('Invalid source review action.');
 if(input.resolution&&(!input.approve||!Number.isFinite(input.expectedSourceValue)))throw new Error('Review the latest source value before confirming.');
 if(input.approve&&!permission.edit)throw new Error('Editor permission is required to approve Meta links.');
 if(input.recordIds&&(!Array.isArray(input.recordIds)||input.recordIds.length>6))throw new Error('Select at most six records per batch.');
 const list=async()=>(await callStudio({action:'kpi.records.list',actorEmail:email,projectId},1) as {records:KpiRecord[]}).records;
 let records=await list();
 const states=await projectMetaStates(projectId);const available=records.filter(r=>r.projectId===projectId&&eligible(r)&&(supportsMetaRefresh(r)||states.get(r.id)?.pending));const snapshotCache=new Map<string,any>();for(const state of states.values())if(Date.now()-Date.parse(state?.syncedAt)<META_FRESH_MS)snapshotCache.set(JSON.stringify([state.evidenceUrl,state.metric==='publication'?null:state.metric]),state);
 const approvalValid=(r:KpiRecord,s:any)=>r.verified&&sameMetaSource(s?.approvalBinding,r);
 const due=available.filter(r=>{const s=states.get(r.id);return (!input.recordIds||input.recordIds.includes(r.id))&&(!input.approvedOnly||approvalValid(r,s)||s?.pending?.verify)&& (input.force||input.approve||s?.pending||s?.binding!==metaBinding(r)||!s?.syncedAt||Date.now()-Date.parse(s.syncedAt)>=META_FRESH_MS);});
 const selected=due.slice(0,6),context=selected.length?await metaReadContext():null,results:Array<{id:string;ok:boolean;message:string}>=[],operations:Array<{r:KpiRecord;state:any;key:string}>=[];
 // Read each unique URL/metric once per batch. No process-global credentials or response cache.
 const reads=new Map<string,ReturnType<typeof linkedPost>>();
 const prepare=async(r:KpiRecord)=>{const key=recordMetaKey(projectId,r.id),previous=states.get(r.id);try{
  if(previous?.pending){if(previous.pending.beforeBinding!==metaBinding(r)&&previous.pending.afterBinding!==metaBinding(r))throw new Error('A retained sync request belongs to an older source connection. Review the source before retrying.');if(!permission.edit)throw new Error('An Editor must finish the pending Meta update.');operations.push({r,state:previous,key});return;}
  const metric=r.measurementType==='Completion'?null:metricKind(r.values['Metric Name']);if(r.measurementType!=='Completion'&&!metric)throw new Error('Unsupported metric; keep manual input.');
  const cacheValid=previous?.binding===metaBinding(r)&&Date.now()-Date.parse(previous.syncedAt)<META_FRESH_MS;
  const readKey=JSON.stringify([r.values['Evidence URL'],metric]);let snapshot:any;
  if(cacheValid&&!input.force)snapshot=previous;else if(!input.force&&snapshotCache.has(readKey))snapshot=snapshotCache.get(readKey);else{let read=reads.get(readKey);if(!read){read=linkedPost(previous?.binding===metaBinding(r)&&previous.url?previous.url:String(r.values['Evidence URL']),metric,context!,previous?.binding===metaBinding(r)?previous:undefined);reads.set(readKey,read);}snapshot=await read;snapshotCache.set(readKey,{...snapshot,evidenceUrl:r.values['Evidence URL']});}
  const savedValue=r.values['Metric Value']===''||r.values['Metric Value']==null?null:Number(r.values['Metric Value']);
  const differs=snapshot.actual!==null&&snapshot.actual!==savedValue;
  const retainedKeep=previous?.resolution==='keep'&&previous.resolvedValue===snapshot.actual&&sameMetaSource(previous.binding,r);
  const bindingChanged=previous?.binding&&!sameMetaSource(previous.binding,r);
  if(input.resolution&&snapshot.actual!==input.expectedSourceValue)throw new Error('The source value changed since review. Refresh and review the latest value before confirming.');
  const state={...snapshot,error:undefined,lastSavedAt:previous?.lastSavedAt,evidenceUrl:r.values['Evidence URL'],binding:metaBinding(r),approvalBinding:approvalValid(r,previous)?previous.approvalBinding:undefined,pending:undefined,discrepancy:differs&&!retainedKeep,resolution:retainedKeep?'keep':undefined,resolvedValue:retainedKeep?snapshot.actual:undefined};
  const mayApply=permission.edit&&(input.approve||!bindingChanged&&(!differs&&(r.verified||snapshot.actual!==null)||r.measurementType==='Completion'));
  if(differs&&!input.resolution||!mayApply){await writeMetaState(key,state,email);states.set(r.id,state);results.push({id:r.id,ok:true,message:differs?(retainedKeep?'Saved result retained after review.':'Source differs from the saved result. Please verify.'):bindingChanged?'Source connection changed. Review it before applying results.':'Source checked; saved result retained.'});return;}
  const desired:Record<string,unknown>={};if(snapshot.actual!==null&&input.resolution!=='keep')desired['Metric Value']=snapshot.actual;
  if(input.resolution==='keep'){desired['Source Details']=String(r.values['Source Details']||'')+'\nSource review '+new Date().toISOString()+': kept saved '+String(savedValue)+'; latest source '+String(snapshot.actual)+'.';state.resolution='keep';state.resolvedValue=snapshot.actual;state.discrepancy=false;}else state.discrepancy=false;
  if(snapshot.kind!=='page'&&r.measurementType==='Completion'&&/^(planned|in progress|pending review)$/i.test(String(r.values.Status||'')))desired.Status='Completed';
  if(snapshot.kind==='page')desired['Record Date']=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(input.approve){desired['Evidence URL']=snapshot.url;if(!r.values['Source Reference'])desired['Source Reference']=`meta:${snapshot.platform}:${snapshot.postId}`;}
  if(typeof desired['Source Details']==='string'&&desired['Source Details'].length>1200)throw new Error('The review note would exceed the record notes limit. Preserve the existing notes and review this record manually.');
  const changes=Object.fromEntries(Object.entries(desired).filter(([h,v])=>v!==r.values[h]));
  if(Object.keys(changes).some(h=>!r.editableFields.includes(h)))throw new Error('A Meta field is formula-controlled or read-only; no source formulas were replaced.');
  const after={...r,values:{...r.values,...changes}} as KpiRecord,requestId='meta:'+await digest([email,projectId,r.id,r.version,changes]);
  if(!Object.keys(changes).length&&r.verified){state.approvalBinding=metaBinding(r);await writeMetaState(key,state,email);states.set(r.id,state);results.push({id:r.id,ok:true,message:'Meta checked; approved result is already current.'});return;}
  const pending={update:Object.keys(changes).length?{action:'kpi.records.update',recordId:r.id,expectedVersion:r.version,changes,requestId}:null,verify:true,afterBinding:metaBinding(after),beforeBinding:metaBinding(r),requestId};
  const next={...state,pending};await writeMetaState(key,next,email);operations.push({r,state:next,key});
 }catch(e){const message=e instanceof Error?e.message:'Meta refresh failed.';if(previous)try{await writeMetaState(key,{...previous,error:message},email);states.set(r.id,{...previous,error:message});}catch{}results.push({id:r.id,ok:false,message});}};
 for(let start=0;start<selected.length;start+=2)await Promise.all(selected.slice(start,start+2).map(prepare));
 const applied:typeof operations=[],affectedKpis=new Map<string,Kpi>();let needsList=false;
 for(const op of operations)try{if(op.state.pending.update&&!op.state.pending.updated){const saved=await callStudio({...op.state.pending.update,actorEmail:email,projectId},1) as {record?:KpiRecord;kpis?:Kpi[]};if(saved.record)records=records.map(r=>r.id===saved.record!.id?saved.record!:r);else needsList=true;for(const k of saved.kpis||[])affectedKpis.set(k.id,k);op.state.pending.updated=true;await writeMetaState(op.key,op.state,email);}applied.push(op);}catch(e){results.push({id:op.r.id,ok:false,message:e instanceof Error?e.message:'Update not confirmed; the original request is retained for retry.'});}
 if(applied.length){if(needsList||applied.some(op=>op.state.pending.updated&&op.r.version===records.find(r=>r.id===op.r.id)?.version))records=await list();for(const op of applied)try{const current=records.find(r=>r.id===op.r.id);if(!current||metaBinding(current)!==op.state.pending.afterBinding){await writeMetaState(op.key,{...op.state,evidenceUrl:'',binding:'',approvalBinding:undefined,pending:undefined},email);throw new Error('Record link or KPI assignment changed. Review it before approving again.');}
  const update=op.state.pending.update;if(update&&Object.entries(update.changes).some(([h,v])=>current.values[h]!==v))throw new Error('Record changed after the Meta update; refresh and review it.');
  if(!current.verified){const verify=op.state.pending.verifyPayload||{action:'kpi.records.verify',recordId:current.id,expectedVersion:current.version,verified:true,requestId:op.state.pending.requestId+':v'};
  op.state.pending.verifyPayload=verify;await writeMetaState(op.key,op.state,email);const saved=await callStudio({...verify,actorEmail:email,projectId},1) as {record?:KpiRecord;kpis?:Kpi[]};if(saved.record)records=records.map(r=>r.id===saved.record!.id?saved.record!:r);else needsList=true;for(const k of saved.kpis||[])affectedKpis.set(k.id,k);}
  const state={...op.state,evidenceUrl:current.values['Evidence URL'],binding:metaBinding(current),approvalBinding:metaBinding(current),pending:undefined,lastSavedAt:new Date().toISOString()};await writeMetaState(op.key,state,email);states.set(current.id,state);results.push({id:current.id,ok:true,message:'Meta result saved and verified; KPI totals recalculated.'});
 }catch(e){const message=e instanceof Error?e.message:'Verification not confirmed; retry the retained operation.';if(/Record changed\. Refresh before saving/i.test(message)&&op.state.pending?.verifyPayload){const fresh=(await list()).find(r=>r.id===op.r.id);const update=op.state.pending.update;if(fresh&&metaBinding(fresh)===op.state.pending.afterBinding&&(!update||Object.entries(update.changes).every(([h,v])=>fresh.values[h]===v))){op.state.pending.verifyPayload={...op.state.pending.verifyPayload,expectedVersion:fresh.version,requestId:op.state.pending.requestId+':v:'+fresh.version};await writeMetaState(op.key,op.state,email);}}results.push({id:op.r.id,ok:false,message});}if(needsList)records=await list();}
 if(input.approve&&results.some(r=>r.ok))await writeMetaState(`meta_auto_project:${encodeURIComponent(projectId)}`,{projectId,enabled:true},email);
 // Return one combined Sheet read; the browser does not reload after every record.
 const finalStates=states;
 let kpis:Kpi[]|undefined=affectedKpis.size?[...affectedKpis.values()]:undefined;let recalculationWarning:string|undefined;if(applied.length&&!kpis)try{kpis=(await callStudio({action:'kpi.getProject',actorEmail:email,projectId},1) as {kpis:Kpi[]}).kpis;}catch{recalculationWarning='Source results were saved; reconnect to refresh the KPI summary.';}
 if(kpis)kpis=calculateWorkspace(kpis,records);
 return {ok:true,kpis,recalculationWarning,results,remaining:Math.max(0,due.length-selected.length),records:records.map(r=>{const s=finalStates.get(r.id);return s?.evidenceUrl===r.values['Evidence URL']?{...r,metaSync:publicMetaState({...s,approved:approvalValid(r,s),pending:!!s.pending})}:r;}),syncedAt:new Date().toISOString()};
}
