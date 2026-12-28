// Reads made while answering one page request share one load of the marketing tables, and the tables are
// kept between requests only until the next save.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {marketingCall} from '../lib/marketing/store.mjs';
// The same small dataset tests/marketing-database.mjs uses.
const state=new Function(fs.readFileSync('tests/marketing-database.mjs','utf8').split(/\r?\n/).slice(4,12).join('\n')+';return state')();
let loads=0,writes=0,version='1';
const tx=(strings)=>{const q=strings.join('?');
 if(/from marketing_runtime\.datasets/.test(q))return [{id:'live',ready:true,writes_enabled:true,properties:{},version}];
 if(/from marketing_runtime\.table_definitions/.test(q))return Object.entries(state).map(([table_name,{rows,...definition}])=>({table_name,definition}));
 if(/from marketing_runtime\.records/.test(q)&&/^\s*select/i.test(q)){loads++;return Object.entries(state).flatMap(([table_name,t])=>t.rows.map((cell_values,source_position)=>({table_name,source_position,cell_values:structuredClone(cell_values),revision:1})));}
 if(/^\s*(insert|update)/i.test(q))writes++;
 return [];};
tx.json=v=>v;
const sql=Object.assign(async strings=>tx(strings),{begin:async(_mode,run)=>run(tx)});
const key=Symbol.for('__cloudflare-context__'),request=()=>{globalThis[key]={ctx:{}};};
const read=()=>marketingCall(sql,{action:'v4.studio',sheets:['Planner','Tracker','Project']});
// Outside a page request (a script, a test) every read loads, as before.
delete globalThis[key];await read();await read();assert.equal(loads,2);
// Inside one request: one load, however many reads, also when they start together.
request();loads=0;const [a,b]=await Promise.all([read(),read()]),c=await read();assert.equal(loads,1);assert.deepEqual(a.tables,b.tables);assert.deepEqual(a.tables,c.tables);
// Each read gets its own copy.
a.tables.Tracker.rows.length=0;assert.equal((await read()).tables.Tracker.rows.length,1);assert.equal(loads,1);
// A narrower read made after a full one reuses it; a different set of tables loads once for itself.
await marketingCall(sql,{action:'v4.teamDirectory'});assert.equal(loads,2);await marketingCall(sql,{action:'v4.teamDirectory'});assert.equal(loads,2);
// A refused save changed nothing, so the tables in memory are still right; a real one moves the time of the last save.
await assert.rejects(()=>marketingCall(sql,{action:'v4.writeRecord',userEmail:'example@example.com',requestId:'r1',sheet:'No such table',values:{}}));
const before=loads;await read();assert.equal(loads,before);
version='2';request();await read();assert.equal(loads,before+1);
// The next request asks only for the time of the last save. Nothing moved: no load, and its copy is its own.
request();loads=0;(await read()).tables.Tracker.rows.length=0;assert.equal(loads,0);assert.equal((await read()).tables.Tracker.rows.length,1);
// Ten requests that find a save together share one load.
version='3';loads=0;const ten=await Promise.all(Array.from({length:10},()=>{request();return read();}));assert.equal(loads,1);assert.equal(ten.length,10);
delete globalThis[key];
console.log('PASS marketing reads in one request share one load, copies are separate, later requests load again only after a save');
