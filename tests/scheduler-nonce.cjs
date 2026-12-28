// A signed scheduler call is accepted once. A copy of it is refused, on all three internal routes.
// No network: the database is in memory.
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHmac}=require('node:crypto');
const sqlite=new (require('node:sqlite').DatabaseSync)(':memory:');
function prepare(sql,args=[]){const query=()=>sqlite.prepare(sql);
 return {bind:(...values)=>prepare(sql,values),run:async()=>({meta:query().run(...args)}),all:async()=>({results:query().all(...args)}),first:async()=>query().get(...args)??null};}
const D1={prepare},bindings={env:{DB:D1}};
const env={};let closed=0;
const stubs={'cloudflare:workers':bindings,'@/lib/website/payment-window':{closeLateBookings:async()=>{closed++;return {cancelled:[],retry:[],paid:[]};}}};
const cache=new Map();
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file);
 const out={};cache.set(file,out);
 new Function('exports','require','process',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(out,name=>{
  if(stubs[name])return stubs[name];
  if(name.startsWith('@/'))return load(name.slice(2)+'.ts');
  if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts');
  throw Error('Unexpected import '+name);
 },{env});
 return out;
}

(async()=>{
 const sec=load('lib/platform/scheduler-security.ts'),store=load('lib/platform/scheduler-nonce.ts');
 const secret='s'.repeat(48),body='job-body',url='https://planner.localalike.com/api/internal/studio-publish';
 const call=(signed,extra={},text=body)=>new Request(url,{method:'POST',body:text,headers:{'X-Planner-Timestamp':signed.timestamp,'X-Planner-Signature':signed.signature,...signed.once,...extra}});
 const firstFormat=signed=>call({...signed,once:{}});
 const memory=()=>{const used=new Set();return async nonce=>!used.has(nonce)&&!!used.add(nonce);};

 // The sender: a new random value for every call, and the first-format signature is exactly what it always was,
 // so an application released before this change still accepts the new scheduler.
 const a=await sec.signScheduler(body,secret),b=await sec.signScheduler(body,secret,a.timestamp);
 assert.match(a.nonce,/^[a-f0-9]{32}$/);assert.notEqual(a.nonce,b.nonce);assert.equal(a.once['X-Planner-Nonce'],a.nonce);
 assert.equal(a.signature,createHmac('sha256',secret).update(a.timestamp+'.'+body).digest('hex'),'first-format signature unchanged');
 assert.equal(a.signature,b.signature);assert.notEqual(a.once['X-Planner-Signature-V2'],b.once['X-Planner-Signature-V2']);
 assert.notEqual(a.once['X-Planner-Signature-V2'],a.signature);

 // Allowed once; the copy is refused. Another call with its own value is allowed.
 let once=memory();
 assert.equal(await sec.verifyScheduler(call(a),body,secret,{once}),true);
 assert.equal(await sec.verifyScheduler(call(a),body,secret,{once}),false,'a copy of a call is refused');
 assert.equal(await sec.verifyScheduler(call(b),body,secret,{once}),true);
 // Refused: nowhere to record it, a store that fails, a changed value, body or key, a missing half, an old timestamp.
 const c=await sec.signScheduler(body,secret);
 assert.equal(await sec.verifyScheduler(call(c),body,secret),false,'a single-use call that cannot be recorded is refused');
 assert.equal(await sec.verifyScheduler(call(c),body,secret,{once:async()=>{throw Error('database');}}),false);
 let asked=0;const counting=async()=>{asked++;return true;};
 assert.equal(await sec.verifyScheduler(call(c,{'X-Planner-Nonce':'f'.repeat(32)}),body,secret,{once:counting}),false,'another value does not fit the signature');
 assert.equal(await sec.verifyScheduler(call(c,{'X-Planner-Nonce':'short'}),body,secret,{once:counting}),false);
 assert.equal(await sec.verifyScheduler(call(c,{},body+' '),body+' ',secret,{once:counting}),false);
 assert.equal(await sec.verifyScheduler(call(c),body,'t'.repeat(48),{once:counting}),false);
 assert.equal(await sec.verifyScheduler(call({...c,once:{'X-Planner-Nonce':c.nonce}}),body,secret,{once:counting}),false,'a value without its signature');
 assert.equal(await sec.verifyScheduler(call({...c,once:{'X-Planner-Signature-V2':c.once['X-Planner-Signature-V2']}}),body,secret,{once:counting}),false);
 // The first-format signature cannot stand in for the single-use one, nor the reverse.
 assert.equal(await sec.verifyScheduler(call(c,{'X-Planner-Signature-V2':c.signature}),body,secret,{once:counting}),false);
 assert.equal(await sec.verifyScheduler(call({timestamp:c.timestamp,signature:c.once['X-Planner-Signature-V2'],once:{}}),body,secret,{once:counting}),false);
 assert.equal(await sec.verifyScheduler(call({timestamp:c.timestamp,signature:c.once['X-Planner-Signature-V2'],once:{}}),c.nonce+'.'+body,secret,{once:counting}),false);
 const late=await sec.signScheduler(body,secret,String(Date.now()-60000));
 assert.equal(await sec.verifyScheduler(call(late),body,secret,{once:counting}),false);
 assert.equal(asked,0,'nothing is recorded for a call that is not ours');
 // A single-use call does not need the first-format signature at all.
 assert.equal(await sec.verifyScheduler(call(c,{'X-Planner-Signature':'0'.repeat(64)}),body,secret,{once:memory()}),true);

 // The first format (a scheduler released before this change): accepted during the change-over, refused once required.
 assert.equal(await sec.verifyScheduler(firstFormat(c),body,secret,{once:memory()}),true);
 assert.equal(await sec.verifyScheduler(firstFormat(c),body,secret,{once:memory(),required:true}),false);
 assert.equal(await sec.verifyScheduler(call(await sec.signScheduler(body,secret)),body,secret,{once:memory(),required:true}),true);

 // The record: made on first use, true once per value, kept apart per value, tidied when past.
 assert.equal(await store.recordSchedulerNonce('a'.repeat(32),Date.now()+90000),true);
 assert.equal(await store.recordSchedulerNonce('a'.repeat(32),Date.now()+90000),false);
 assert.equal(await store.recordSchedulerNonce('b'.repeat(32),Date.now()-1),true,'recorded, then tidied as already past');
 assert.deepEqual(sqlite.prepare('SELECT nonce FROM portable_scheduler_nonces ORDER BY nonce').all().map(row=>row.nonce),['a'.repeat(32)]);
 assert.equal(await store.recordSchedulerNonce('c'.repeat(32),Date.now()+90000,undefined),true);
 const none=bindings.env.DB;bindings.env.DB=undefined;assert.equal(await store.recordSchedulerNonce('d'.repeat(32),Date.now()+90000),false,'no database: refused');bindings.env.DB=none;
 assert.equal(store.schedulerGuard().required,false);env.PLANNER_SCHEDULER_NONCE='required';assert.equal(store.schedulerGuard().required,true);delete env.PLANNER_SCHEDULER_NONCE;

 // A route, end to end: the payment close runs once for a call and not at all for its copy.
 env.PLANNER_PUBLISH_SIGNING_KEY='p'.repeat(48);
 const route=load('app/api/internal/payment-expiry/route.ts'),key=await sec.paymentExpiryKey(env);
 const pay=async(signed)=>(await route.POST(new Request('https://planner.localalike.com/api/internal/payment-expiry',{method:'POST',body:sec.PAYMENT_EXPIRY_BODY,headers:{'X-Planner-Timestamp':signed.timestamp,'X-Planner-Signature':signed.signature,...signed.once}}))).status;
 const signed=await sec.signScheduler(sec.PAYMENT_EXPIRY_BODY,key);
 assert.equal(await pay(signed),200);assert.equal(await pay(signed),401,'the copy is refused');assert.equal(closed,1);
 assert.equal(await pay({...signed,once:{}}),200,'first format still accepted during the change-over');assert.equal(closed,2);
 env.PLANNER_SCHEDULER_NONCE='required';
 assert.equal(await pay({...signed,once:{}}),401,'first format refused once single use is required');
 assert.equal(await pay(await sec.signScheduler(sec.PAYMENT_EXPIRY_BODY,key)),200);assert.equal(closed,3);
 delete env.PLANNER_SCHEDULER_NONCE;

 // All three routes check through the same guard, and every sender sends the single-use headers.
 for(const name of ['studio-publish','meta-sync','payment-expiry'])assert.match(fs.readFileSync('app/api/internal/'+name+'/route.ts','utf8'),/verifyScheduler\([^;]*schedulerGuard\(\)\)/,name);
 const senders=['cloudflare/database-bridge.ts','cloudflare/meta-scheduler.ts','cloudflare/studio-publish-scheduler.ts'].map(file=>fs.readFileSync(file,'utf8')).join('\n');
 assert.equal(senders.match(/'X-Planner-Signature':signed\.signature/g).length,5);assert.equal(senders.match(/'X-Planner-Signature':signed\.signature,\.\.\.signed\.once/g).length,5);
 console.log('PASS scheduler calls are single use: copy refused, changed or unrecordable call refused, first format accepted only until required, senders stay compatible with an earlier receiver');
})().catch(error=>{console.error(error);process.exitCode=1;});
