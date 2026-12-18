import assert from 'node:assert/strict';
import {SaveQueue,saveJobHref} from '../lib/save-queue';
const clone=x=>JSON.parse(JSON.stringify(x));
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const tick=()=>new Promise(r=>setTimeout(r,0));
const idle=async q=>{for(let i=0;i<100&&q.running;i++)await tick();assert(!q.running,'worker must settle');};
function harness(send,initial=[]){let rows=clone(initial);const writes=[];const done=[];const storage={read:()=>clone(rows),write:v=>{rows=clone(v);writes.push(clone(v));}};const locks=new Map();const exclusive=async(name,fn,optional=false)=>{if(locks.has(name)){if(optional)return;await locks.get(name);}const hold=deferred();locks.set(name,hold.promise);try{return await fn();}finally{locks.delete(name);hold.resolve();}};const q=new SaveQueue(storage,send,exclusive,j=>done.push(j));return {q,done,storage,writes,exclusive};}
const input=(id,entity='Planner:1',extra={})=>({url:'/api/studio',payload:{sheet:'Planner',id:'1',changes:{'Publish Date':'2026-12-03'},requestId:id,...extra},label:'Move activity',entity,href:'/studio'});
// Acceptance is durable and fast while the network is still blocked.
const network=deferred(),sent=[];const h=harness(async j=>{sent.push(clone(j));await network.promise;return {ok:true};});
await h.q.enqueue(input('request-one'));assert(h.storage.read().some(j=>j.id==='request-one'));await tick();assert.equal(sent.length,1);assert.equal(h.q.jobs[0].state,'saving');
await h.q.enqueue(input('request-two'));await tick();assert.equal(sent.length,1,'same record stays ordered');network.resolve();await idle(h.q);assert.deepEqual(sent.map(j=>j.id),['request-one','request-two']);assert.equal(h.done.length,2);
// A failed entity blocks its successors but unrelated records continue. Retry preserves exact bytes/ID.
let fail=true;const attempts=[];const f=harness(async j=>{attempts.push(clone(j));if(j.id==='original'&&fail)throw Error('Connection lost');return {ok:true};});
await f.q.enqueue(input('original'));await idle(f.q);await f.q.enqueue(input('dependent'));await f.q.enqueue(input('independent','Tracker:2'));await idle(f.q);assert.deepEqual(attempts.map(j=>j.id),['original','independent']);assert.equal(f.q.jobs.find(j=>j.id==='dependent').state,'queued');fail=false;await f.q.retry('original');await idle(f.q);assert.deepEqual(attempts[0].payload,attempts[2].payload);assert.equal(f.q.jobs.find(j=>j.id==='dependent').state,'saved');
// Reload resumes an uncertain in-flight request with its original request ID.
const restored=harness(async j=>({ok:true,id:j.id}),[{...input('uncertain'),id:'uncertain',state:'saving',attempts:1,createdAt:1}]);await restored.q.run();assert.equal(restored.q.jobs[0].state,'saved');assert.equal(restored.q.jobs[0].attempts,2);
// Persistence failure rejects enqueue before any network call or UI close.
let calls=0;const noStorage=new SaveQueue({read:()=>[],write:()=>{throw Error('Storage full');}},async()=>{calls++;return {};},async(_name,fn)=>fn());await assert.rejects(noStorage.enqueue(input('no-storage')),/Storage full/);assert.equal(calls,0);
// Reusing a key with a different payload is forbidden.
await assert.rejects(h.q.enqueue(input('request-one','Planner:1',{changes:{Status:'Posted'}})),/different changes/);
// Two tabs share the execution lock, avoiding a double-send before a response arrives.
const twoNetwork=deferred(),twoSent=[];const tab=harness(async j=>{twoSent.push(j.id);await twoNetwork.promise;return {ok:true};});
await tab.q.enqueue(input('one-tab-request'));await tick();const second=new SaveQueue(tab.storage,async j=>{twoSent.push(j.id);return {};},tab.exclusive);await second.run();assert.deepEqual(twoSent,['one-tab-request']);twoNetwork.resolve();await idle(tab.q);
// Only never-sent KPI successors may inherit the preceding saved version.
const first=deferred();const k=harness(async j=>{if(j.id==='k1')await first.promise;return {ok:true,record:{version:j.id==='k1'?'new-version':'final'}};});
const kp=id=>({...input(id,'kpi:PRJ009:KPC1'),url:'/api/kpi?project=PRJ009',payload:{action:'kpi.records.update',recordId:'KPC1',requestId:id,expectedVersion:'old'}});
await k.q.enqueue(kp('k1'));await tick();await k.q.enqueue(kp('k2'));first.resolve();await idle(k.q);assert.equal(k.q.jobs.find(j=>j.id==='k2').payload.expectedVersion,'new-version');
console.log('PASS durable immediate acceptance, ordered writes, failed dependencies, unrelated continuation, exact retries, reload recovery, quota errors, duplicate prevention, cross-tab exclusion and KPI version chaining');
// Server-normalized date values become the next never-sent move's expected date.
const dateGate=deferred(),dates=[];const d=harness(async j=>{dates.push(clone(j));if(j.id==='date1')await dateGate.promise;return {ok:true,values:['12/03/2026']};});
await d.q.enqueue({...input('date1'),fieldColumns:{'Publish Date':0},payload:{...input('date1').payload,expectedValues:{'Publish Date':'11/30/2026'}}});await tick();await d.q.enqueue({...input('date2'),payload:{...input('date2').payload,changes:{'Publish Date':'2026-12-04'},expectedValues:{'Publish Date':'2026-12-03'}}});dateGate.resolve();await idle(d.q);assert.equal(dates[1].payload.expectedValues['Publish Date'],'12/03/2026');
const {studioQueueOverlay}=require('../lib/save-queue');
const dataset={tables:{Planner:{schema:{fields:[{name:'Publish Date',column:1,type:'date'}]},rows:[{id:'1',values:['11/30/2026'],rawDates:{'Publish Date':'2026-11-30'}}]}}};
const pending={...input('optimistic'),id:'optimistic',state:'queued',createdAt:1,attempts:0};
const overlay=studioQueueOverlay(dataset,0,[pending]);assert.equal(overlay.tables.Planner.rows[0].rawDates['Publish Date'],'2026-12-03');assert.equal(dataset.tables.Planner.rows[0].rawDates['Publish Date'],'2026-11-30');
const rollback=studioQueueOverlay(dataset,0,[{...pending,state:'failed'}]);assert.equal(rollback.tables.Planner.rows[0].rawDates['Publish Date'],'2026-11-30');
console.log('PASS normalized date chaining, immediate calendar overlay, immutable cache and failed-save rollback');

const creation={...input('create-test','Tracker:new',{sheet:'Tracker',id:undefined}),state:'saved',id:'create-test',attempts:1,createdAt:1,result:{id:'T-new:with space',row:40}};
assert.equal(saveJobHref(creation),'/studio?item=Tracker%3AT-new%3Awith%20space','old created receipts recover their exact confirmed record link');
assert.equal(saveJobHref({...creation,result:undefined,payload:{...creation.payload,id:'T-existing'}}),'/studio?item=Tracker%3AT-existing');
assert.equal(saveJobHref({...creation,state:'queued',result:undefined}),'','unsent creates never pretend the Studio landing page is a record');
assert.equal(saveJobHref({...creation,url:'/api/kpi',href:'/kpis?record=K1'}),'/kpis?record=K1','other workspace links are preserved');
const created=harness(async()=>({ok:true,id:'T-confirmed',row:50}));await created.q.enqueue({...input('new-record','Tracker:new',{sheet:'Tracker',id:undefined}),href:'/studio'});await idle(created.q);assert.equal(created.storage.read()[0].href,'/studio?item=Tracker%3AT-confirmed');assert.equal(created.storage.read()[0].payload.id,undefined,'navigation repair never rewrites the original create request');
console.log('PASS new and retained save receipts resolve permanent Studio IDs without altering original requests or unrelated links.');

const taskData={tables:{Tracker:{schema:{fields:[{name:'Sequence',column:1}]},rows:[{id:'A',values:['1']},{id:'B',values:['2']}]}}};
const reorder={...pending,url:'/api/studio',entity:'Tracker:B',payload:{sheet:'Tracker',id:'B',order:{ids:['B','A']}}};
const ordered=studioQueueOverlay(taskData,0,[reorder]);assert.deepEqual(ordered.tables.Tracker.rows.map(r=>r.values[0]),['2048','1024']);assert.deepEqual(taskData.tables.Tracker.rows.map(r=>r.values[0]),['1','2']);assert.equal(studioQueueOverlay(taskData,0,[{...reorder,state:'failed'}]),taskData);
console.log('PASS queued timeline order stays visible until refresh and failed reorder restores unchanged source order.');
const parentData={tables:{Planner:{schema:{fields:[{name:'Prior/Status',column:1}]},rows:[{id:'M275',values:['In Progress']}]},Tracker:{schema:{fields:[{name:'Status',column:1}]},rows:[{id:'T495',values:['Pending Review']},{id:'T-other',values:['Not Started']}]}}};
const parentJob={...pending,url:'/api/studio',entity:'Planner:M275',payload:{sheet:'Planner',id:'M275',changes:{'Prior/Status':'Posted'}}};
assert.equal(studioQueueOverlay(parentData,0,[parentJob]).tables.Planner.rows[0].values[0],'In Progress','parent does not appear posted before task confirmation');
const confirmedParent={...parentJob,state:'saved',finishedAt:20,result:{completedTaskIds:['T495'],completedTaskStatus:'Completed'}};
const confirmedView=studioQueueOverlay(parentData,0,[confirmedParent]);assert.equal(confirmedView.tables.Planner.rows[0].values[0],'Posted');assert.equal(confirmedView.tables.Tracker.rows[0].values[0],'Completed');assert.equal(confirmedView.tables.Tracker.rows[1].values[0],'Not Started');assert.equal(parentData.tables.Tracker.rows[0].values[0],'Pending Review');
const cascadeQueue=harness(async()=>({id:'M275',completedTaskIds:['T495'],completedTaskStatus:'Completed'}));await cascadeQueue.q.enqueue({...input('parent-cascade-receipt','Planner:M275',parentJob.payload),url:'/api/studio'});await idle(cascadeQueue.q);assert.deepEqual(cascadeQueue.storage.read()[0].result.completedTaskIds,['T495']);
console.log('PASS confirmed parent/task status updates are shown together, retained across reload and never guessed while pending.');

// A slow request must not hold independent work, even when it arrives after the worker is waiting.
const slowGate=deferred(),parallelSent=[];
const parallel=harness(async job=>{parallelSent.push(job.id);if(job.id==='slow')await slowGate.promise;return {ok:true};});
await parallel.q.enqueue(input('slow','Planner:slow'));await tick();
await parallel.q.enqueue(input('slow-successor','Planner:slow'));await tick();
await parallel.q.enqueue(input('fast','Tracker:fast'));await tick();await tick();
assert.equal(parallel.q.jobs.find(j=>j.id==='fast').state,'saved','late independent job saves while earlier request remains in flight');
assert.equal(parallel.q.jobs.find(j=>j.id==='slow').state,'saving');
assert(!parallelSent.includes('slow-successor'),'same-record successor still waits');
const parallelTab=new SaveQueue(parallel.storage,async()=>{throw Error('second tab must not send');},parallel.exclusive);
await parallelTab.run();assert.equal(parallel.q.jobs.find(j=>j.id==='slow').attempts,1);
slowGate.resolve();await idle(parallel.q);assert.equal(parallel.q.jobs.find(j=>j.id==='slow-successor').state,'saved');
// Concurrency is bounded while slow requests are outstanding.
const capGate=deferred();let inflight=0,peak=0;
const capped=harness(async()=>{inflight++;peak=Math.max(peak,inflight);await capGate.promise;inflight--;return {};});
for(let i=0;i<6;i++)await capped.q.enqueue(input('cap-'+i,'Tracker:'+i));
await tick();assert.equal(peak,3);capGate.resolve();await idle(capped.q);assert.equal(capped.done.length,6);assert.equal(peak,3);
console.log('PASS late independent saves bypass slow requests, same-record order and cross-tab ownership survive, and concurrency is bounded.');
// Durable browser saves do not trap navigation; an interrupted in-flight entry is retained.
const {startSaveQueue,enqueueSave,queueSnapshot}=await import('../lib/save-queue');
const priorGlobals=Object.fromEntries(['window','navigator','localStorage','fetch'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
const browserWindow=new EventTarget(),browserDisk=new Map(),browserGate=deferred();
try{
 Object.defineProperty(globalThis,'window',{configurable:true,value:browserWindow});
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:async(_name,_options,run)=>run({})}}});
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>browserDisk.get(key)||null,setItem:(key,value)=>browserDisk.set(key,value)}});
 Object.defineProperty(globalThis,'fetch',{configurable:true,value:async()=>{await browserGate.promise;return {ok:true,json:async()=>({ok:true})};}});
 startSaveQueue('test@example.invalid');
 await enqueueSave(input('browser-durable','Planner:browser'));await tick();
 const leaving=new Event('beforeunload',{cancelable:true});browserWindow.dispatchEvent(leaving);
 assert.equal(leaving.defaultPrevented,false,'durable background saves must not block leaving the page');
 assert.equal(JSON.parse([...browserDisk.values()][0])[0].id,'browser-durable');
 browserGate.resolve();for(let i=0;i<100&&queueSnapshot()[0]?.state!=='saved';i++)await tick();
 assert.equal(queueSnapshot()[0]?.state,'saved');
}finally{browserGate.resolve();for(const [key,descriptor]of Object.entries(priorGlobals)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}
console.log('PASS durable browser queue retains proposals without blocking page navigation.');
// A failed browser proposal must not hold a separately version-checked current KPI action.
const failedKpi={...kp('old-conflict'),id:'old-conflict',state:'failed',createdAt:1,attempts:1,error:'Record changed. Refresh before saving.'};
const freshKpi=(id,version='current',action='kpi.records.verify')=>({...kp(id),payload:{...kp(id).payload,action,expectedVersion:version,verified:true}});
const guardedAttempts=[];
const recovered=harness(async job=>{guardedAttempts.push(clone(job));if(job.payload.expectedVersion!=='current')throw Error('Record changed. Refresh before saving.');return {record:{version:'current'}};},[failedKpi]);
await recovered.q.enqueue(freshKpi('fresh-verification'));await idle(recovered.q);
assert.equal(recovered.q.jobs.find(j=>j.id==='fresh-verification').state,'saved');
assert.deepEqual(recovered.storage.read().find(j=>j.id==='old-conflict').payload,failedKpi.payload,'failed proposal retained unchanged');
await recovered.q.enqueue(freshKpi('stale-verification','old'));await idle(recovered.q);
assert.equal(recovered.q.jobs.find(j=>j.id==='stale-verification').state,'failed','stale action reaches CAS and is rejected rather than waiting forever');
assert.deepEqual(guardedAttempts.map(j=>j.id),['fresh-verification','stale-verification']);
// Do not silently rebase later verification onto edits made after a failed proposal.
const editGate=deferred();let serverVersion='current',approved=false;
const noRebase=harness(async job=>{if(job.id==='fresh-edit')await editGate.promise;if(job.payload.expectedVersion!==serverVersion)throw Error('Record changed. Refresh before saving.');if(job.payload.action==='kpi.records.update')serverVersion='edited';else approved=true;return {record:{version:serverVersion}};},[failedKpi]);
await noRebase.q.enqueue(freshKpi('fresh-edit','current','kpi.records.update'));await tick();
await noRebase.q.enqueue(freshKpi('review-before-edit','current'));await tick();
assert.equal(noRebase.q.jobs.find(j=>j.id==='review-before-edit').state,'queued','in-flight same-record request remains ordered');
editGate.resolve();await idle(noRebase.q);
assert.equal(approved,false);assert.equal(noRebase.q.jobs.find(j=>j.id==='review-before-edit').payload.expectedVersion,'current');
assert.equal(noRebase.q.jobs.find(j=>j.id==='review-before-edit').state,'failed');
// A request without a version cannot use this exception; retained current actions recover on reload too.
const unversioned=harness(async()=>{throw Error('must remain blocked');},[failedKpi]);
const unsafe=freshKpi('unversioned');delete unsafe.payload.expectedVersion;await unversioned.q.enqueue(unsafe);await idle(unversioned.q);assert.equal(unversioned.q.jobs.find(j=>j.id==='unversioned').state,'queued');
const retainedFresh={...freshKpi('retained-current'),id:'retained-current',state:'queued',createdAt:2,attempts:0};
const reloaded=harness(async job=>({record:{version:job.payload.expectedVersion}}),[failedKpi,retainedFresh]);await reloaded.q.run();assert.equal(reloaded.q.jobs.find(j=>j.id==='retained-current').state,'saved');
console.log('PASS fresh version-checked KPI actions and retained queues pass old failures, stale requests still fail CAS, proposals remain intact, and verification is never silently rebased across a conflict.');
const parked=harness(async()=>{throw Error('unexpected write')},[
 {...input('blocked-link'),id:'blocked-link',state:'failed',attempts:1},
 {...input('later-change'),id:'later-change',state:'queued',attempts:0}
]);
await parked.q.keepDraft('blocked-link');await parked.q.run();
assert.deepEqual(parked.q.jobs.map(j=>[j.state,j.retained,j.attempts]),[['stopped',true,1],['stopped',true,0]]);
assert.equal(parked.q.jobs[1].payload.requestId,'later-change');
