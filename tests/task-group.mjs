import assert from 'node:assert/strict';
import {fixture} from './task-cascade.mjs';
import {executeMarketingAction} from '../lib/marketing/engine.mjs';
const fields=['Status','Related Record Type','Content Reference / Planner Row','Workflow Stage','Sequence'];
function request(state,sheet='Project',id='PRJ001',mode='complete'){
 const headers=state.Tracker.headers,read=(row,name)=>String(row[headers.indexOf(name)]||'');
 return {action:'v4.finishTaskGroup',sheet,id,changes:{},taskCompletionAllowed:true,actorEmail:'owner@example.test',requestId:'synthetic-group-'+mode,taskGroup:{mode,expected:state.Tracker.rows.filter(row=>read(row,'Related Record Type')===(sheet==='Planner'?'Content':'Project')&&read(row,'Content Reference / Planner Row')===id).map(row=>({id:row[0],values:Object.fromEntries(fields.map(name=>[name,read(row,name)]))}))}};
}
for(const sheet of ['Project','Planner'])for(const mode of ['complete','cancel']){
 const state=fixture();const id=sheet==='Project'?'PRJ001':'CONTENT-GROUP';
 if(sheet==='Planner'){state.Planner.rows.push(['2026-12-20',id,'','Drafting','','','Instagram','Video','Synthetic content']);for(const row of state.Tracker.rows.slice(0,3)){row[1]=id;row[6]='Content';}}
 state.Tracker.rows[0][11]='Completed';state.Tracker.rows[1][11]='Cancelled';
 const body=request(state,sheet,id,mode),out=executeMarketingAction(state,body);
 assert.equal(out.state.Tracker.rows[2][11],mode==='complete'?'Completed':'Cancelled');assert.equal(out.state.Tracker.rows[0][11],'Completed');assert.equal(out.state.Tracker.rows[1][11],'Cancelled');assert.equal(out.state.Tracker.rows[3][11],'Not Started');assert.deepEqual(out.state[sheet].rows,state[sheet].rows,'parent status and date unchanged');
 const stale=structuredClone(state);stale.Tracker.rows[2][2]='999';assert.throws(()=>executeMarketingAction(stale,body),/changed/);assert.throws(()=>executeMarketingAction(state,{...body,taskCompletionAllowed:false}),/edit access/);
 const extra=structuredClone(body);extra.taskGroup.expected.pop();assert.throws(()=>executeMarketingAction(state,extra),/changed/);
 const protectedState=structuredClone(state);protectedState.Tracker.rows[2][3]='Rights approval';const protectedBody=request(protectedState,sheet,id,mode);if(mode==='complete')assert.throws(()=>executeMarketingAction(protectedState,protectedBody),/individually/);
}
console.log('PASS content/project final task actions: exact membership, CAS, permissions, protected steps, preserved history and no parent mutations');
