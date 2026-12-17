import assert from 'node:assert/strict';
import {headerIndex,value} from '../lib/studio/model.ts';

// The cached column lookup must answer exactly as the scan it replaced.
const scan=(headers,name)=>headers.findIndex(h=>h.trim().toLowerCase()===name.trim().toLowerCase());
const headers=['Task ID',' Status ','Assigned To','status','Due Date','','Prior/Status'];
const table={schema:{headers,fields:[]},rows:[]},row={id:'T1',values:['T1','Open','Bass','ignored','2026-12-17','', 0]};
for(const name of ['Task ID','task id','  STATUS','Status','status ','Assigned To','Due Date','','Missing','Prior/Status','prior/status'])assert.equal(headerIndex(headers,name),scan(headers,name),JSON.stringify(name));
assert.equal(headerIndex(headers,'status'),1,'first matching header wins, as before');
assert.equal(value(table,row,'STATUS '),'Open');assert.equal(value(table,row,'Missing'),'');assert.equal(value(table,row,'Prior/Status'),'','falsy cells read as empty text');
// Repeated and differently spelled names keep agreeing after the cache is warm.
for(let i=0;i<3;i++)for(const name of ['Status',' status','Assigned to'])assert.equal(headerIndex(headers,name),scan(headers,name));
// A different header list is indexed separately; a list that grows is re-indexed.
const other=['Status','Task ID'];assert.equal(headerIndex(other,'Task ID'),1);assert.equal(headerIndex(headers,'Task ID'),0);
const growing=['A'];assert.equal(headerIndex(growing,'B'),-1);growing.push('B');assert.equal(headerIndex(growing,'B'),1);
// The point of the change: lookups no longer scan every header on every call.
const wide=Array.from({length:60},(_,i)=>'Column '+i),wideTable={schema:{headers:wide,fields:[]},rows:[]},wideRow={id:'r',values:wide.map((_,i)=>String(i))};
let calls=0;const original=Array.prototype.findIndex;Array.prototype.findIndex=function(...args){calls++;return original.apply(this,args);};
try{for(let i=0;i<5000;i++)assert.equal(value(wideTable,wideRow,'Column 59'),'59');}finally{Array.prototype.findIndex=original;}
assert.equal(calls,0,'no header scans while reading values');
console.log('studio value lookup checks passed');