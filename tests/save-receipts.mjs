import assert from 'node:assert/strict';import {receiptWrite} from '../lib/save-receipt-core';
const entries=new Map();let writes=0;const store={claim:async(key,hash)=>{if(entries.has(key))return false;entries.set(key,{hash,status:'processing',result:null});return true;},read:async key=>entries.get(key)||null,complete:async(key,result)=>{Object.assign(entries.get(key),{status:'saved',result});}};
const encode=async s=>'encrypted:'+s,decode=async s=>s.slice(10),execute=async()=>{writes++;return {id:'QA1',ok:true};};
assert.deepEqual(await receiptWrite(store,'owner:request','hash',execute,encode,decode),{id:'QA1',ok:true});assert.deepEqual(await receiptWrite(store,'owner:request','hash',execute,encode,decode),{id:'QA1',ok:true});assert.equal(writes,1);
await assert.rejects(receiptWrite(store,'owner:request','changed',execute,encode,decode),/different changes/);assert.equal(writes,1);
await assert.rejects(receiptWrite(store,'uncertain','hash',async()=>{writes++;throw Error('Connection lost after source write');},encode,decode),/Connection lost/);
await assert.rejects(receiptWrite(store,'uncertain','hash',execute,encode,decode),/outcome is uncertain/);assert.equal(writes,2,'uncertain creation must never be blindly replayed');
let release;const gate=new Promise(r=>release=r);const first=receiptWrite(store,'concurrent','hash',async()=>{await gate;writes++;return {ok:true};},encode,decode);await new Promise(r=>setTimeout(r,0));await assert.rejects(receiptWrite(store,'concurrent','hash',execute,encode,decode),/still processing/);release();await first;assert.equal(writes,3);
console.log('PASS durable receipts replay confirmed result, reject changed payload, prevent duplicate ambiguous creates and exclude concurrent execution');
// Known validation errors must not strand a new receipt in processing.
let preflightCalls=0;const invalid={preflight:async()=>{preflightCalls++;throw Error('Select a valid related record for this task');}};
await assert.rejects(receiptWrite(store,'invalid-task','hash',execute,encode,decode,invalid),/valid related record/);assert(!entries.has('invalid-task'));assert.equal(writes,3);
// Existing ambiguous requests expose a concrete validation failure but never replay.
await assert.rejects(receiptWrite(store,'uncertain','hash',execute,encode,decode,invalid),/valid related record/);assert.equal(writes,3);
// Old applied writes are confirmed from source readback without re-executing them.
entries.set('old-applied',{hash:'hash',status:'processing',result:null,createdAt:new Date(Date.now()-20*60*1000).toISOString()});
const recovered=await receiptWrite(store,'old-applied','hash',execute,encode,decode,{recover:async()=>({id:'QA1',recovered:true}),preflight:async()=>{throw Error('Expected old value no longer matches');}});assert.equal(recovered.recovered,true);assert.equal(writes,3);assert.equal(entries.get('old-applied').status,'saved');
// Fresh in-flight writes cannot be declared recovered early.
entries.set('fresh',{hash:'hash',status:'processing',result:null,createdAt:new Date().toISOString()});let recoverCalls=0;await assert.rejects(receiptWrite(store,'fresh','hash',execute,encode,decode,{recover:async()=>{recoverCalls++;return {id:'QA1'};}}),/still processing/);assert.equal(recoverCalls,0);assert.equal(writes,3);
console.log('PASS validation before receipt claim, actionable stale errors, read-only applied-write recovery and in-flight exclusion');
const {studioSaveRecovery}=require('../lib/studio/save-recovery');
const recoveryBody={sheet:'Tracker',id:'TEST-T1',changes:{Status:'Completed'},requestId:'test-recover'};
let current='Completed',duplicate=false,readCalls=[];const call=async body=>{readCalls.push(body.action);if(body.action==='v4.validateRecord')return {ok:true};return {tables:{Tracker:{schema:{headers:['Status'],fields:[{name:'Status',column:1,editable:true}]},rows:[{id:'TEST-T1',row:2,values:[current]},...(duplicate?[{id:'TEST-T1',row:3,values:[current]}]:[])]}}};};
const recovery=studioSaveRecovery(recoveryBody,call);await recovery.preflight();assert.equal((await recovery.recover()).id,'TEST-T1');assert(readCalls.every(a=>a==='v4.validateRecord'||a==='v4.studio'));
current='Not Started';assert.equal(await recovery.recover(),null);current='Completed';duplicate=true;assert.equal(await recovery.recover(),null);assert.deepEqual(studioSaveRecovery({...recoveryBody,intent:'markPostedWithTasks'},call),{});
console.log('PASS Studio recovery verifies exact unique saved fields and never writes or replays workflow intents');
entries.set('old-standalone',{hash:'hash',status:'processing',result:null,createdAt:new Date(Date.now()-20*60*1000).toISOString()});let resumed=0;
assert.equal((await receiptWrite(store,'old-standalone','hash',execute,encode,decode,{preflight:async()=>{},resumeIdempotentUpdate:async()=>{resumed++;return {id:'TEST-T1',ok:true};}})).id,'TEST-T1');assert.equal(resumed,1);assert.equal(writes,3);
// The only allowed source replay is an existing standalone completion, using the original request ID and expected old status.
let sourceRequests=[];const standaloneCall=async body=>{sourceRequests.push(body);if(body.action==='v4.writeRecord')return {ok:true,id:'TEST-T1'};return {tables:{Tracker:{schema:{headers:['Status','Related Record Type','Content Reference / Planner Row'],fields:[]},rows:[{id:'TEST-T1',row:2,values:['Not Started','','']}]}}};};
const replayBody={...recoveryBody,expectedValues:{Status:'Not Started'}};const scoped=studioSaveRecovery(replayBody,standaloneCall,{email:'owner@example.com',name:'Test owner'});assert.equal((await scoped.resumeIdempotentUpdate()).id,'TEST-T1');const sent=sourceRequests.find(r=>r.action==='v4.writeRecord');assert.equal(sent.requestId,replayBody.requestId);assert.deepEqual(sent.expectedValues,replayBody.expectedValues);
sourceRequests=[];assert.equal(await studioSaveRecovery({...replayBody,id:undefined},standaloneCall,{email:'owner@example.com',name:'Test owner'}).resumeIdempotentUpdate?.(),undefined);assert(!sourceRequests.length);
console.log('PASS narrow standalone completion resumes with original source ID and expected values; ambiguous creates remain blocked');
entries.set('verified',{hash:'same',status:'processing',result:null});
const beforeProof=writes;
const verified=await receiptWrite(store,'verified','same',execute,encode,decode,{confirmed:async()=>({ok:true,id:'fixture',row:2})});
assert.equal(verified.id,'fixture');assert.equal(writes,beforeProof);
assert.equal(entries.get('verified').status,'saved');
