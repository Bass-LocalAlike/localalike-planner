import assert from 'node:assert/strict';
import {saveAssignment,queue} from '../lib/workforce/service.ts';
import {advance,decode,encode} from '../lib/workforce/model.ts';
const names=['Task Description','Task Brief','Assigned To','Related Record Type','Content Reference / Planner Row','Remarks','Deadline','Status'];
const table={sheet:'Tracker',schema:{headers:names,fields:names.map(name=>({name,editable:true,options:name==='Status'?['Not Started','Completed']:undefined}))},rows:[]};
let writes=0;
async function call(body){
 if(body.action==='v4.studio')return {tables:{Tracker:table}};
 if(body.action==='v3.readRecords')return {headers:['Display Name'],rows:[{values:['Existing member']}]};
 assert.equal(body.action,'v4.writeRecord');assert.equal(body.sheet,'Tracker');
 let row=table.rows.find(r=>r.id===body.id);
 if(row&&body.expectedValues)for(const [key,v] of Object.entries(body.expectedValues))assert.equal(row.values[names.indexOf(key)],v,'optimistic write preserved');
 if(!row){row={id:'TEST-T1',row:2,values:names.map(()=> '')};table.rows.push(row);}
 for(const [key,value] of Object.entries(body.changes))row.values[names.indexOf(key)]=value;
 writes++;return {ok:true,id:row.id};
}
const actor='test@example.invalid';
const initial={action:'assign',requestId:'test-assign-001',profile:'social',title:'TEST ONLY: prepare a community travel caption',brief:'Return finished copy and a CTA. No posting.',parentSource:'Project',parentId:'TEST-P1',assignee:'Existing member'};
await assert.rejects(()=>saveAssignment(call,initial,actor,async()=>false),/accessible/);assert.equal(writes,0);
await assert.rejects(()=>saveAssignment(call,{...initial,assignee:'Invented AI account'},actor,async()=>true),/existing/);assert.equal(writes,0);
await assert.rejects(()=>saveAssignment(call,{...initial,deadline:'2026-02-31'},actor,async()=>true),/deadline/);
await saveAssignment(call,initial,actor,async()=>true);assert.equal(writes,1);
await saveAssignment(call,initial,actor,async()=>true);assert.equal(writes,1,'assignment replay cannot duplicate records');
await assert.rejects(()=>saveAssignment(call,{...initial,title:'Changed payload'},actor,async()=>true),/different work/);
const original=queue(table)[0];
await assert.rejects(()=>saveAssignment(call,{action:'approve',id:original.id,requestId:'test-approve-early',expectedRemarks:original.raw,text:'Approve'},actor,async()=>true),/returned deliverable/);
async function action(name,text,url){const current=queue(table)[0],body={action:name,id:current.id,requestId:'test-'+name+'-'+writes,expectedRemarks:current.raw,text,url};await saveAssignment(call,body,actor,async()=>true);const count=writes;await saveAssignment(call,body,actor,async()=>true);assert.equal(writes,count,'lost-response replay must not duplicate events');return body;}
await action('message','Prepare a complete caption, not an outline.');
await action('start','Test executor began drafting the supplied brief.');
const stale=queue(table)[0].raw;
await action('submit','Meet the people who make a place feel like home. Travel with curiosity, listen to local stories and leave with a deeper connection. Ask our team about community-led journeys.','https://example.invalid/test-deliverable');
assert.equal(queue(table)[0].assignment.state,'review');
await assert.rejects(()=>saveAssignment(call,{action:'message',id:'TEST-T1',requestId:'test-stale-write',expectedRemarks:stale,text:'Stale'},actor,async()=>true),/changed/);
await action('revise','Make the CTA shorter.');
await action('submit','Discover local stories, one community at a time. Explore community-led journeys with Local Alike.');
await action('approve','Test review accepted. No social publishing authorized.');
const final=queue(table)[0];assert.equal(final.assignment.state,'approved');assert.equal(final.assignment.events.length,7);assert.equal(final.assignment.deliverable.actor,actor);assert.equal(table.rows.length,1);assert.equal(final.taskStatus,'Not Started','workforce review does not change business workflow status');
assert.throws(()=>advance(final.assignment,'block',{text:'no'},actor,'now'),/Approved/);
assert.throws(()=>advance({...final.assignment,state:'working'},'submit',{text:'unsafe',url:'javascript:alert(1)'},actor,'now'),/HTTPS/);
assert.throws(()=>advance({...final.assignment,state:'working',profile:'video'},'submit',{text:'Only an editing plan'},actor,'now'),/playable/);
assert.equal(decode('[AI-WORKFORCE:v1]\n{}'),null);assert.equal(decode('Existing remarks are preserved'),null);
assert.throws(()=>encode({...final.assignment,events:[{at:'now',actor,action:'message',text:'x'.repeat(30000)}]}),/history is full/);
console.log('PASS workforce service: assignment → message → start → deliverable → revision → return → approval; replay, conflicts, parent access, directory and URL boundaries. Synthetic fixture only; not proof of live automation.');
