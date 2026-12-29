import assert from 'node:assert/strict';
import {runStudioPublishSchedule} from '../cloudflare/studio-publish-scheduler.ts';
import {verifyScheduler} from '../lib/platform/scheduler-security.ts';
const id=crypto.randomUUID(),key=crypto.randomUUID(),legacy=crypto.randomUUID();
let calls=0;
const DB={prepare:sql=>({first:async()=>({ok:1}),bind:()=>({all:async()=>({results:sql.includes("NOT EXISTS")?[{id,due:Date.now()+3600000}]:[]}),run:async()=>{}})})};
await runStudioPublishSchedule({DB,PLANNER_PUBLISH_SCHEDULER_ENABLED:'true',PLANNER_META_SCHEDULER_SECRET:legacy,PLANNER_PUBLISH_SIGNING_KEY:key},async(url,init)=>{
 const req=new Request(url,init);
 assert.equal(init.body,'check:'+id);
 const used=new Set(),once=async nonce=>!used.has(nonce)&&!!used.add(nonce);
 assert.equal(await verifyScheduler(req,init.body,key,{once}),true);
 assert.equal(await verifyScheduler(req,init.body,key,{once}),false,'the same call is refused the second time');
 assert.equal(await verifyScheduler(req,init.body,legacy,{once:async()=>true}),false);
 calls++;
 return Response.json({status:'validated'});
});
assert.equal(calls,1);
console.log('PASS dedicated signing and check-only dispatch');
