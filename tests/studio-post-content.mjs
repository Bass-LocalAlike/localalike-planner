import assert from 'node:assert/strict';
import {postContentWithTasks} from '../lib/studio/post-content.ts';

const title='Prior/Status';
const reference='Content Reference / Planner Row';
const type='Related Record Type';
const trackerHeaders=['Status',reference,type];
const row=(id,values)=>({id,row:2,values});
const fixture=(failId)=>{
 const planner={sheet:'Planner',schema:{headers:[title,'Caption'],fields:[]},rows:[row('M139',['Drafting','Original'])]};
 const tracker={sheet:'Tracker',schema:{headers:trackerHeaders,fields:[{name:'Status',options:['Ready','Completed']}]},rows:[
  row('T1',['Not Started','M139','Content']),
  row('T2',['Blocked','M139','Content']),
  row('T3',['Ready','PRJ-M139','Project']),
  row('T4',['Ready','M140','Content']),
 ]};
 const writes=[];
 const call=async request=>{
  if(request.action==='v4.studio')return structuredClone({tables:{Planner:planner,Tracker:tracker},completedStatuses:['completed'],syncedAt:''});
  const table=request.sheet==='Planner'?planner:tracker;
  const record=table.rows.find(item=>item.id===request.id);
  for(const [name,expected] of Object.entries(request.expectedValues||{})){
   assert.equal(record.values[table.schema.headers.indexOf(name)],expected,'source changed');
  }
  if(request.action==='v4.validateRecord')return {ok:true};
  if(request.id===failId)throw new Error('Fixture write failed');
  writes.push(request);
  for(const [name,next] of Object.entries(request.changes))record.values[table.schema.headers.indexOf(name)]=next;
  return {ok:true,id:record.id,values:[...record.values]};
 };
 return {planner,tracker,writes,call};
};
const request={id:'M139',requestId:'fixture-post-123',changes:{[title]:'Posted',Caption:'ภาษาไทย\nEnglish'},expectedValues:{[title]:'Drafting',Caption:'Original'},actorEmail:'fixture@example.com',actorName:'Fixture'};
const success=fixture();
await postContentWithTasks(success.call,request,async()=>true);
assert.deepEqual(success.writes.map(write=>write.id),['T1','T2','M139']);
assert.deepEqual(success.tracker.rows.map(task=>task.values[0]),['Completed','Completed','Ready','Ready']);
assert.deepEqual(success.planner.rows[0].values,['Posted','ภาษาไทย\nEnglish']);
assert.equal(success.writes[2].intent,'markPosted');
assert.equal(success.writes[0].actorEmail,request.actorEmail);
await assert.rejects(postContentWithTasks(success.call,request,async()=>true),/already posted/);
assert.equal(success.writes.length,3);
const closed=fixture();
closed.tracker.rows[0].values[0]='Cancelled';
closed.tracker.rows[1].values[0]='Completed';
await postContentWithTasks(closed.call,request,async()=>false);
assert.deepEqual(closed.writes.map(write=>write.id),['M139']);
assert.deepEqual(closed.tracker.rows.slice(0,2).map(task=>task.values[0]),['Cancelled','Completed']);
const failure=fixture('T2');
await assert.rejects(postContentWithTasks(failure.call,request,async()=>true),/not marked Posted. 1 of 2/);
assert.deepEqual(failure.writes.map(write=>write.id),['T1']);
assert.deepEqual(failure.planner.rows[0].values,['Drafting','Original']);
const retryCall=async operation=>{
 if(operation.id==='T2'&&operation.action==='v4.writeRecord'){
  failure.tracker.rows[1].values[0]='Completed';
  failure.writes.push(operation);
  return {ok:true};
 }
 return failure.call(operation);
};
await postContentWithTasks(retryCall,request,async()=>true);
assert.deepEqual(failure.writes.map(write=>write.id),['T1','T2','M139']);
const denied=fixture();
await assert.rejects(postContentWithTasks(denied.call,request,async()=>false),/edit access/);
assert.equal(denied.writes.length,0);
const stale=fixture();
await assert.rejects(postContentWithTasks(stale.call,{...request,expectedValues:{Caption:'Stale'}},async()=>true),/source changed/);
assert.equal(stale.writes.length,0);
const unconfirmed=fixture('M139');
await assert.rejects(postContentWithTasks(unconfirmed.call,request,async()=>true),/content save could not be confirmed/);
assert.equal(unconfirmed.planner.rows[0].values[0],'Drafting');
assert.equal(unconfirmed.tracker.rows[0].values[0],'Completed');
console.log('PASS linked task scope, publishing order, permissions, stale drafts, partial failures and retries');
const ugc=fixture();ugc.planner.schema.headers.push('Creator IDs');ugc.planner.rows[0].values.push('UGC-C-0001');ugc.tracker.schema.headers.push('Workflow Stage');ugc.tracker.rows[0].values.push('Collect performance report');ugc.tracker.rows[1].values.push('Design');
await postContentWithTasks(ugc.call,request,async()=>true);
assert.equal(ugc.tracker.rows[0].values[0],'Not Started','post-publication UGC collection stays open');assert.equal(ugc.tracker.rows[1].values[0],'Completed');assert.equal(ugc.planner.rows[0].values[0],'Posted');
console.log('PASS creator content publishes while post-publication performance collection remains outstanding');
