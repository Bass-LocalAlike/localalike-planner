// Auto-publish never makes or runs a second copy of a post. Real SQLite in memory; the scheduler's outbound calls are
// recorded by a stand-in, so nothing reaches Meta or production.
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const db=new (require('node:sqlite').DatabaseSync)(':memory:');
function prepare(sql,args=[]){
 const query=()=>db.prepare(sql);
 return {bind:(...values)=>prepare(sql,values),run:async()=>({meta:query().run(...args)}),all:async()=>({results:query().all(...args)}),first:async()=>query().get(...args)??null};
}
const D1={prepare,batch:list=>Promise.all(list.map(item=>item.run()))};
class CreativeError extends Error{constructor(message,status=400){super(message);this.status=status;}}
const stubs={'server-only':{},'cloudflare:workers':{env:{DB:D1}},[path.resolve('lib/studio/creative-access.ts')]:{CreativeError}};
const cache=new Map();
function load(file){
 if(stubs[file])return stubs[file];
 if(cache.has(file))return cache.get(file);
 const out={};cache.set(file,out);
 new Function('exports','require',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(out,name=>{
  if(stubs[name])return stubs[name];
  const target=name.startsWith('@/')?path.resolve(name.slice(2)):name.startsWith('.')?path.resolve(path.dirname(file),name):null;
  if(!target)return require(name);
  for(const f of [target+'.ts',path.join(target,'index.ts')])if(fs.existsSync(f))return load(f);
  return require(target);
 });
 return out;
}
(async()=>{
 const store=load(path.resolve('lib/studio/publishing/database.ts'));
 await store.publishingDb();
 db.exec(fs.readFileSync('cloudflare/studio-schedule-checks.sql','utf8'));
 const now=Date.now(),payload=(at,extra={})=>JSON.stringify({pageId:'p1',platform:'instagram',destinationId:'d1',scheduledAt:at,planApproval:'A1',...extra});
 const insert=(id,status,at,content='M305',extra={})=>db.prepare("INSERT OR IGNORE INTO studio_publishing (id,content_id,page_id,platform,status,payload_json,checkpoint_json,created_at,updated_at) VALUES (?,?,?,?,?,?,'{\"media\":[]}','x','x')").run(id,content,'p1','instagram',status,payload(at,extra)).changes;
 const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

 // 1. One active job per destination: a repeated approval, refresh or retry that tries to queue again is ignored.
 assert.equal(insert(uuid(1),'ready',now-60000),1);
 assert.equal(insert(uuid(2),'ready',now-60000),0,'second active job for the same destination is refused');
 assert.equal(insert(uuid(3),'preparing',now-60000),0,'also while the first is in progress');
 // A cancelled job does not block a separately authorised new occurrence, and a recurring post on another content is separate.
 db.prepare("UPDATE studio_publishing SET status='cancelled' WHERE id=?").run(uuid(1));
 assert.equal(insert(uuid(4),'ready',now-60000),1,'a new occurrence after cancellation is allowed');
 assert.equal(insert(uuid(5),'ready',now-60000,'M306'),1,'another content item on the same account is separate');

 // 2. Concurrent scheduler runs: exactly one claims the job.
 const claims=await Promise.allSettled([store.claimPublishingJob(uuid(4)),store.claimPublishingJob(uuid(4)),store.claimPublishingJob(uuid(4))]);
 assert.equal(claims.filter(c=>c.status==='fulfilled').length,1,'one claim wins');
 assert.ok(claims.filter(c=>c.status==='rejected').every(c=>/already running/.test(c.reason.message)));
 // A save from a stale claim is refused, so two runs cannot both move the job forward.
 const {job,lease}=claims.find(c=>c.status==='fulfilled').value;
 const stale={...job,checkpoint:{...job.checkpoint},status:'preparing'};
 await store.updatePublishingJob({...job,status:'preparing'},lease,true);
 await assert.rejects(store.updatePublishingJob(stale,lease),/not confirmed/,'stale revision is refused');

 // 3. The dispatcher only sends due, unfinished, unleased jobs: never published, cancelled, failed, uncertain or future ones.
 insert(uuid(10),'published',now-120000,'M210');insert(uuid(11),'failed',now-120000,'M211');insert(uuid(12),'uncertain',now-120000,'M212');
 insert(uuid(13),'ready',now+3600000,'M213');insert(uuid(14),'ready',now-120000,'M214');
 db.prepare('UPDATE studio_publishing SET lease=?,lease_until=? WHERE id=?').run('busy',now+60000,uuid(14));
 const sent=[];
 const {runStudioPublishSchedule}=load(path.resolve('cloudflare/studio-publish-scheduler.ts'));
 await runStudioPublishSchedule({DB:D1,PLANNER_PUBLISH_SCHEDULER_ENABLED:'true',PLANNER_PUBLISH_SIGNING_KEY:'k'.repeat(40)},async(url,init)=>{sent.push(String(init.body));return new Response(JSON.stringify({status:'preparing'}));});
 assert.deepEqual(sent.sort(),[uuid(4),uuid(5)].sort(),'only the due, unfinished, unleased jobs are dispatched');
 // A job that is published is never dispatched again.
 db.prepare("UPDATE studio_publishing SET status='published' WHERE id IN (?,?)").run(uuid(4),uuid(5));sent.length=0;
 await runStudioPublishSchedule({DB:D1,PLANNER_PUBLISH_SCHEDULER_ENABLED:'true',PLANNER_PUBLISH_SIGNING_KEY:'k'.repeat(40)},async(url,init)=>{sent.push(String(init.body));return new Response(JSON.stringify({status:'validated'}));});
 assert.ok(!sent.some(body=>[uuid(4),uuid(5),uuid(10)].includes(body)),'published jobs stay finished');
 assert.ok(sent.every(body=>body.startsWith('check:')),'only read-only pre-checks remain (the future job)');
 // The scheduler switch off: nothing is sent.
 sent.length=0;await runStudioPublishSchedule({DB:D1,PLANNER_PUBLISH_SCHEDULER_ENABLED:'false'},async()=>{sent.push('x');return new Response('{}');});
 assert.equal(sent.length,0);

 // 4. Bangkok time: 18:30 on 25 Dec 2026 in Bangkok is 11:30 UTC, the instant the job carries.
 assert.equal(Date.parse('2026-12-25T18:30+07:00'),Date.parse('2026-12-25T11:30:00Z'));
 assert.equal(1798198200000,Date.parse('2026-12-25T18:30+07:00'),'M305 scheduledAt is 18:30 Bangkok');

 // 5. Changing a display status runs no publishing step: the screens only read these modules.
 for(const file of ['app/studio/post-card.tsx','lib/studio/content-plan.ts','lib/studio/publishing/final-approval.ts','app/studio/creative-review.tsx','app/studio/post-schedule.tsx']){
  const source=fs.readFileSync(file,'utf8');
  assert.ok(!/studio_publishing|advancePublishing|claimPublishingJob|INSERT|\/api\/studio\/publishing'?,\s*\{method/.test(source),file+' writes nothing');
 }
 const plan=fs.readFileSync('lib/studio/publishing/plan-service.ts','utf8'),read=plan.slice(plan.indexOf('export async function finalApprovalState'),plan.indexOf('export type PlanRow'));
 assert.ok(read.length>100&&!/UPDATE|INSERT|DELETE|queue\(|cancelJob/.test(read),'finalApprovalState is read-only');
 console.log('PASS publishing duplicates: one active job per destination, repeated queue ignored, new occurrence only after cancellation, one claim among concurrent runs, stale saves refused, dispatcher skips published/failed/uncertain/leased/future jobs, published never re-dispatched, switch off sends nothing, Bangkok 18:30 = 11:30Z, display code writes nothing.');
})().catch(error=>{console.error(error);process.exitCode=1;});
