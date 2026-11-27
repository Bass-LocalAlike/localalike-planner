import assert from 'node:assert/strict';import {receiptWrite} from '../lib/save-receipt-core';
const entries=new Map();let writes=0;const store={claim:async(key,hash)=>{if(entries.has(key))return false;entries.set(key,{hash,status:'processing',result:null});return true;},read:async key=>entries.get(key)||null,complete:async(key,result)=>{Object.assign(entries.get(key),{status:'saved',result});}};
const encode=async s=>'encrypted:'+s,decode=async s=>s.slice(10),execute=async()=>{writes++;return {id:'QA1',ok:true};};
assert.deepEqual(await receiptWrite(store,'owner:request','hash',execute,encode,decode),{id:'QA1',ok:true});assert.deepEqual(await receiptWrite(store,'owner:request','hash',execute,encode,decode),{id:'QA1',ok:true});assert.equal(writes,1);
await assert.rejects(receiptWrite(store,'owner:request','changed',execute,encode,decode),/different changes/);assert.equal(writes,1);
await assert.rejects(receiptWrite(store,'uncertain','hash',async()=>{writes++;throw Error('Connection lost after source write');},encode,decode),/Connection lost/);
await assert.rejects(receiptWrite(store,'uncertain','hash',execute,encode,decode),/outcome is uncertain/);assert.equal(writes,2,'uncertain creation must never be blindly replayed');
let release;const gate=new Promise(r=>release=r);const first=receiptWrite(store,'concurrent','hash',async()=>{await gate;writes++;return {ok:true};},encode,decode);await new Promise(r=>setTimeout(r,0));await assert.rejects(receiptWrite(store,'concurrent','hash',execute,encode,decode),/still processing/);release();await first;assert.equal(writes,3);
console.log('PASS durable receipts replay confirmed result, reject changed payload, prevent duplicate ambiguous creates and exclude concurrent execution');
