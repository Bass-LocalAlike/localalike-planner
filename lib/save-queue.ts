/** Browser-owned outbox. Every write retains its original idempotency key. No credentials are persisted. */
export type SaveState='queued'|'saving'|'failed'|'saved'|'stopped';
export type SaveJob={id:string;url:string;payload:Record<string,unknown>;label:string;entity:string;href:string;state:SaveState;createdAt:number;finishedAt?:number;attempts:number;retained?:boolean;error?:string;result?:Record<string,unknown>;fieldColumns?:Record<string,number>};
/** Use permanent confirmed IDs for created records, including older retained save receipts. */
export function saveJobHref(job:SaveJob):string{
 if(/^\/api\/studio(?:\?|$)/.test(job.url)&&['Planner','Tracker','Project','Exhibition'].includes(String(job.payload.sheet))){
  const confirmed=job.state==='saved'?job.result?.id:undefined,id=typeof confirmed==='string'&&confirmed.trim()?confirmed:typeof job.payload.id==='string'?job.payload.id:'';
  return id?'/studio?item='+encodeURIComponent(String(job.payload.sheet)+':'+id):'';
 }
 return job.href;
}
/** These record actions are rejected atomically by the server if their reviewed version changed. */
function versionCheckedKpiRecord(job:SaveJob){return /^\/api\/kpi(?:\?|$)/.test(job.url)&&['kpi.records.update','kpi.records.verify'].includes(String(job.payload.action))&&typeof job.payload.recordId==='string'&&!!job.payload.recordId&&typeof job.payload.expectedVersion==='string'&&!!job.payload.expectedVersion;}
/** Failed attempts cannot monopolize a version-checked record. In-flight and unsent predecessors stay ordered. */
export function saveJobBlocked(job:SaveJob,jobs:SaveJob[]):boolean{
 const index=jobs.findIndex(prior=>prior.id===job.id);
 return jobs.slice(0,index<0?jobs.length:index).some(prior=>prior.entity===job.entity&&(['queued','saving'].includes(prior.state)||prior.state==='failed'&&!(versionCheckedKpiRecord(job)&&versionCheckedKpiRecord(prior)&&prior.url===job.url&&prior.payload.recordId===job.payload.recordId)));
}
export type QueueStorage={read:()=>SaveJob[];write:(jobs:SaveJob[])=>void};
export class SaveQueue {
 jobs:SaveJob[]=[];listeners=new Set<()=>void>();running=false;private rerun=false;private wake?:()=>void;
 constructor(private storage:QueueStorage,private send:(job:SaveJob)=>Promise<Record<string,unknown>>,private exclusive:<T>(name:string,run:()=>Promise<T>,optional?:boolean)=>Promise<T|undefined>,private onSaved:(job:SaveJob)=>void=()=>{}){this.reload();}
 reload(){this.jobs=this.storage.read();this.emit();}
 private emit(){this.listeners.forEach(fn=>fn());}
 private async change<T>(fn:(jobs:SaveJob[])=>T){return this.exclusive('store',async()=>{const jobs=this.storage.read();const result=fn(jobs);this.storage.write(jobs);this.jobs=jobs;this.emit();return result;});}
 async enqueue(input:Omit<SaveJob,'id'|'state'|'createdAt'|'attempts'>){
  const id=String(input.payload.requestId||'');if(!id)throw Error('A request ID is required before queuing a save.');
  if(!/^\/api\/(studio(?:\?|$)|kpi(?:\?|$)|marketing-operations(?:\?|$)|ugc\/relationships(?:\?|$))/.test(input.url))throw Error('This action needs to finish before continuing.');
  const clone=JSON.parse(JSON.stringify(input)) as typeof input;
  const result=await this.change(jobs=>{const existing=jobs.find(j=>j.id===id);if(existing){if(JSON.stringify(existing.payload)!==JSON.stringify(clone.payload)||existing.url!==clone.url)throw Error('This request ID already has different changes.');return existing;}
   if(jobs.filter(j=>!['saved','stopped'].includes(j.state)).length>=100)throw Error('The save queue is full. Check Notifications before adding more changes.');
   const job:SaveJob={...clone,id,state:'queued',createdAt:Date.now(),attempts:0};jobs.push(job);
   const old=jobs.filter(j=>!j.retained&&['saved','stopped'].includes(j.state));for(const item of old.slice(0,Math.max(0,old.length-40)))jobs.splice(jobs.indexOf(item),1);return job;});
  if(!result)throw Error('The change could not be queued.');void this.run();return result;
 }
 async retry(id:string){await this.change(jobs=>{const j=jobs.find(x=>x.id===id);if(j?.state==='failed'){j.state='queued';j.error='';}});void this.run();}
 // Preserve the entire blocked chain together. Releasing the first failure alone could send stale edits.
 async keepDraft(id:string){
  await this.change(jobs=>{
   const failed=jobs.find(j=>j.id===id);
   if(!failed||failed.state!=='failed'||!/^\/api\/(studio|kpi)(?:\?|$)/.test(failed.url))return;
   const chain=jobs.slice(jobs.indexOf(failed)).filter(j=>j.entity===failed.entity);
   if(chain.some(j=>j.state==='saving'))throw Error('Wait until this save finishes.');
   for(const job of chain)if(job.state==='queued'||job.state==='failed'){
    job.state='stopped';job.retained=true;job.finishedAt=Date.now();
   }
  });
 }
 async stop(id:string){await this.change(jobs=>{const j=jobs.find(x=>x.id===id);if(j?.url==='/api/ugc/relationships'&&j.attempts>0)throw Error('This relationship may be partly saved. Retry the same request to reconcile both sheets.');if(j&&['failed','queued'].includes(j.state)){j.state='stopped';j.finishedAt=Date.now();}});void this.run();}
 async run(){if(this.running){this.rerun=true;this.wake?.();return;}this.rerun=false;this.running=true;try{await this.exclusive('worker',async()=>{
  // Holding the worker lock proves no other tab is still sending the retained requests.
  this.reload();
  if(this.jobs.some(j=>j.state==='saving'))await this.change(jobs=>jobs.forEach(j=>{if(j.state==='saving')j.state='queued';}));
  // One cross-tab owner, with at most three independent records in flight.
  // Keep same-record requests ordered; only version-checked actions may pass a failed predecessor.
  const active=new Set<Promise<void>>();
  const send=async(job:SaveJob)=>{
   try{const result=await this.send(job);let saved:SaveJob|undefined;await this.change(jobs=>{const j=jobs.find(x=>x.id===job.id);if(j){j.state='saved';j.result={id:result.id,row:result.row,...(Array.isArray(result.completedTaskIds)?{completedTaskIds:result.completedTaskIds,completedTaskStatus:result.completedTaskStatus}:{}),...(Array.isArray(result.cancelledTaskIds)?{cancelledTaskIds:result.cancelledTaskIds,cancelledTaskStatus:result.cancelledTaskStatus}:{}),...(Array.isArray(result.updatedTaskIds)?{updatedTaskIds:result.updatedTaskIds,updatedTaskStatus:result.updatedTaskStatus}:{}),...(typeof result.cancelWarning==='string'?{cancelWarning:result.cancelWarning}:{})};j.href=saveJobHref(j);j.finishedAt=Date.now();saved={...j,result};
    // Only a never-sent successor may adopt the returned version of its own predecessor.
    const following=jobs.find(x=>x.entity===j.entity&&x.state==='queued'&&x.attempts===0&&x.createdAt>=j.createdAt);
    if(following&&j.url.startsWith('/api/studio')&&Array.isArray(result.values)&&j.fieldColumns){const expected={...(following.payload.expectedValues as Record<string,unknown>||{})},changes=j.payload.changes as Record<string,unknown>||{};for(const key of Object.keys(expected)){const c=j.fieldColumns[key];if(c!==undefined&&Object.prototype.hasOwnProperty.call(changes,key)&&(String(expected[key]??'')===String(changes[key]??'')||String(expected[key]??'')===String((j.payload.expectedValues as Record<string,unknown>)?.[key]??'')))expected[key]=result.values[c]??'';}following.payload.expectedValues=expected;}
    if(following&&j.url.startsWith('/api/kpi')&&!jobs.slice(0,jobs.indexOf(j)).some(prior=>prior.entity===j.entity&&prior.state==='failed')){const record=result.record as {version?:string}|undefined,kpi=result.kpi as {definition?:{Version?:unknown}}|undefined;const version=record?.version??kpi?.definition?.Version;if(version!==undefined)following.payload.expectedVersion=version;}
   }});if(saved)this.onSaved(saved);
   }catch(error){await this.change(jobs=>{const j=jobs.find(x=>x.id===job.id);if(j){j.state='failed';j.error=error instanceof Error?error.message:'Save not confirmed. Retry the retained request.';}});}
  };
  try{for(;;){
   this.rerun=false;const wake=new Promise<void>(resolve=>{this.wake=resolve;});let next:SaveJob|undefined;
   if(active.size<3&&this.jobs.some(j=>j.state==='queued'&&!saveJobBlocked(j,this.jobs))){await this.change(jobs=>{next=jobs.find(j=>j.state==='queued'&&!saveJobBlocked(j,jobs));if(next){next.state='saving';next.attempts++;next.error='';next=JSON.parse(JSON.stringify(next));}});
   }
   if(next){const task=send(next);active.add(task);void task.then(()=>active.delete(task),()=>active.delete(task));continue;}
   if(!active.size)break;await Promise.race([...active,wake]);
  }}finally{await Promise.allSettled(active);}
 },true);}finally{this.wake=undefined;this.running=false;if(this.rerun)void this.run();}}
}
let owner='',queue:SaveQueue|null=null;
const EMPTY:SaveJob[]=[];
const subscribers=new Set<()=>void>();
export const queueSubscribe=(fn:()=>void)=>{subscribers.add(fn);return()=>{subscribers.delete(fn);};};
export const queueSnapshot=()=>queue?.jobs||EMPTY;
export const queueServerSnapshot=()=>EMPTY;
const notify=()=>{subscribers.forEach(fn=>fn());if(typeof window!=='undefined')window.dispatchEvent(new Event('la-save-queue-change'));};
export function startSaveQueue(email:string){
 if(!email||typeof window==='undefined')return;if(owner===email&&queue)return;owner=email;
 const key='la-save-outbox:v1:'+email.toLowerCase();
 const read=():SaveJob[]=>{const raw=localStorage.getItem(key);if(!raw)return [];const rows=JSON.parse(raw);if(!Array.isArray(rows))throw Error('Your saved queue could not be read. Keep this browser data and contact support.');if(rows.some(j=>!j||typeof j.id!=='string'||!j.payload||j.payload.requestId!==j.id||!/^\/api\/(studio(?:\?|$)|kpi(?:\?|$)|marketing-operations(?:\?|$)|ugc\/relationships(?:\?|$))/.test(j.url)))throw Error('A saved queue entry is invalid. Keep this browser data and contact support.');return rows;};
 const exclusive=async<T,>(name:string,run:()=>Promise<T>,optional=false):Promise<T|undefined>=>{
  if(!navigator.locks)throw Error('This browser cannot safely run background saves. Use a current browser.');
  return navigator.locks.request(key+':'+name,{ifAvailable:optional},lock=>lock?run():undefined);
 };
 queue=new SaveQueue({read,write:jobs=>{try{localStorage.setItem(key,JSON.stringify(jobs));}catch{throw Error('Browser storage is full or unavailable. This change has not been queued; keep the form open.');}}},async job=>{
  const transmit=()=>fetch(job.url,{method:'POST',headers:{'Content-Type':'application/json','X-Background-Save':'1','X-Save-Owner':email},body:JSON.stringify(job.payload),signal:AbortSignal.timeout(120000)});
  // One transport retry, only for receipt-protected Studio writes, with identical bytes.
  const response=await transmit().catch(async error=>{
   if(job.url!=='/api/studio'||!navigator.onLine||!(error instanceof TypeError||error?.name==='TimeoutError'))throw error;
   await new Promise(resolve=>setTimeout(resolve,600));
   return transmit();
  });
  let body:Record<string,unknown>;try{body=await response.json();}catch{throw Error('Save not confirmed. Retry uses the original request, preventing duplicates.');}
  if(!response.ok||body.ok===false){const text=String(body.error||'Save not confirmed.');if(response.status===401||response.status===403)throw Error('Sign in with the same account and check your access before retrying.');if(/changed|conflict|concurrent edit|refresh before|expected value/i.test(text))throw Error('This record changed elsewhere. Your proposed change is retained below. Open the record and review before trying again.');if(/violates.*validation|Enter a non-negative/i.test(text))throw Error('A field was rejected by the database. Your proposed values are retained below. Open the record to correct them.');throw Error(text.length>500?text.slice(0,500):text);}
  return body;
 },exclusive,job=>{
  window.dispatchEvent(new CustomEvent('la-save-complete',{detail:job}));
  if(job.url.startsWith('/api/kpi'))window.dispatchEvent(new CustomEvent('la-kpi-saved',{detail:job.result}));
 });queue.listeners.add(notify);notify();
 window.addEventListener('storage',event=>{if(event.key===key){queue?.reload();void queue?.run();}});
 window.addEventListener('online',()=>void queue?.run());
 window.addEventListener('focus',()=>{queue?.reload();void queue?.run();});
 // Queued changes are durable before the editor closes. Navigation must remain
 // available; interrupted requests resume with their original receipt ID on return.
 void queue.run();
}
export async function enqueueSave(input:Omit<SaveJob,'id'|'state'|'createdAt'|'attempts'>){if(!queue)throw Error('Your save queue is still loading. Try Save again.');const job=await queue.enqueue(input);window.dispatchEvent(new Event('la-save-accepted'));return job;}
/** Resolves when the queued request is confirmed, fails or is stopped (or after the timeout, with the job as it is). */
export function waitForSave(requestId:string,timeoutMs=120000):Promise<SaveJob|undefined>{
 const find=()=>queueSnapshot().find(j=>j.id===requestId);
 const settled=(j?:SaveJob)=>!!j&&['saved','failed','stopped'].includes(j.state);
 if(settled(find()))return Promise.resolve(find());
 return new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;unsubscribe();clearTimeout(timer);resolve(find());};const unsubscribe=queueSubscribe(()=>{if(settled(find()))finish();});const timer=setTimeout(finish,timeoutMs);});
}
export const retrySave=(id:string)=>queue?.retry(id);
export const keepDraft=(id:string)=>queue?.keepDraft(id);
export const stopSave=(id:string)=>queue?.stop(id);
export const hasStudioSaves=()=>queueSnapshot().some(j=>j.url.startsWith('/api/studio')&&['queued','saving'].includes(j.state));
/** Overlay only the user's unsynced proposals; failures reveal the last server result. */
export function studioQueueOverlay<T extends {tables:Record<string,any>}>(data:T,fetchedAt:number,jobs=queueSnapshot()):T{
 let tables=data.tables;const blocked=new Set<string>();
 for(const job of jobs){
  if(!job.url.startsWith('/api/studio'))continue;if(job.state==='failed'){blocked.add(job.entity);continue;}if(job.state==='stopped'||blocked.has(job.entity)||job.state==='saved'&&(job.finishedAt||0)<fetchedAt)continue;
  const sheet=String(job.payload.sheet||''),id=String(job.payload.id||''),table=tables[sheet];if(!table||!id)continue;
  const order=job.payload.order as {ids?:string[]}|undefined;
  if(sheet==='Tracker'&&Array.isArray(order?.ids)){const sequence=table.schema.fields.find((f:any)=>f.name==='Sequence');if(sequence){const rows=table.rows.map((r:any)=>{const index=order.ids!.indexOf(r.id);if(index<0)return r;const values=[...r.values];values[sequence.column-1]=String((index+1)*1024);return {...r,values};});tables={...tables,[sheet]:{...table,rows}};}continue;}
  // Confirmed task statuses from the save itself (parent completion, cancellation, Complete or Cancel remaining
  // tasks) show at once, even before the refreshed data arrives, so a finished action never looks undone.
  for(const [idsKey,statusKey] of [['completedTaskIds','completedTaskStatus'],['cancelledTaskIds','cancelledTaskStatus'],['updatedTaskIds','updatedTaskStatus']] as const){
   if(job.state!=='saved'||!Array.isArray(job.result?.[idsKey])||typeof job.result?.[statusKey]!=='string'||!job.result[statusKey])continue;
   const tracker=tables.Tracker,status=tracker?.schema.fields.find((f:any)=>f.name==='Status');
   if(status){const ids=new Set(job.result[idsKey] as string[]),next=String(job.result[statusKey]);tables={...tables,Tracker:{...tracker,rows:tracker.rows.map((r:any)=>{if(!ids.has(r.id))return r;const values=[...r.values];values[status.column-1]=next;return {...r,values};})}};}
  }
  const changes=job.payload.changes as Record<string,unknown>||{};
  const rows=table.rows.map((r:any)=>{if(r.id!==id)return r;const values=[...r.values],rawDates={...r.rawDates};for(const [name,value]of Object.entries(changes)){if(job.state!=='saved'&&(['Planner','Project'].includes(sheet))&&['Status','Prior/Status'].includes(name)&&/^(posted|published|completed|done)$/i.test(String(value)))continue;const field=table.schema.fields.find((f:any)=>f.name===name);if(!field)continue;values[field.column-1]=String(value??'');if(field.type==='date')rawDates[name]=String(value??'');}return {...r,values,rawDates};});
  tables={...tables,[sheet]:{...table,rows}};
 }
 return tables===data.tables?data:{...data,tables};
}
