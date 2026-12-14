import assert from 'node:assert/strict';
import {executeMarketingAction} from '../lib/marketing/engine.mjs';
import {fixture} from './task-cascade.mjs';
let state=fixture();const options={now:new Date('2026-12-11T03:00:00Z')},call=body=>executeMarketingAction(state,{actorEmail:'owner@example.test',...body},options);
let out=call({action:'v4.writeRecord',sheet:'Tracker',changes:{'Task Description':'Synthetic independent review',Status:'Not Started'},requestId:'standalone-create-fixture'});state=out.state;const id=out.result.id;assert(id);let row=state.Tracker.rows.find(r=>r[0]===id);assert.equal(row[1],'');assert.equal(row[6],'');
out=call({action:'v4.writeRecord',sheet:'Tracker',id,changes:{'Task Brief':'An independent task needs no related record',Deadline:'2026-12-18'},expectedValues:{'Task Brief':'',Deadline:''},requestId:'standalone-edit-fixture'});state=out.state;row=state.Tracker.rows.find(r=>r[0]===id);assert.equal(row[5],'An independent task needs no related record');
out=call({action:'v4.completeWorkflow',sheet:'Tracker',id,changes:{Status:'Completed'},expectedValues:{Status:'Not Started','Related Record Type':'','Content Reference / Planner Row':'','Workflow Stage':'',Sequence:''},taskCompletionAllowed:true,requestId:'standalone-complete-fixture'});assert.equal(out.state.Tracker.rows.find(r=>r[0]===id)[11],'Completed');assert.equal(out.state.Tracker.rows.find(r=>r[0]==='T001')[11],'Not Started','standalone completion never cascades unrelated tasks');
assert.throws(()=>call({action:'v4.writeRecord',sheet:'Tracker',id:'T001',changes:{'Related Record Type':'','Content Reference / Planner Row':''},expectedValues:{'Related Record Type':'Project','Content Reference / Planner Row':'PRJ001'},requestId:'standalone-implicit-unlink'}),/valid related record/);
out=call({action:'v4.writeRecord',sheet:'Tracker',id:'T001',changes:{'Related Record Type':'','Content Reference / Planner Row':'','Task Brief':'Explicit standalone choice'},expectedValues:{'Related Record Type':'Project','Content Reference / Planner Row':'PRJ001','Task Brief':''},intent:'standaloneTask',requestId:'standalone-explicit-unlink'});assert.equal(out.state.Tracker.rows[0][1],'');
console.log('PASS standalone creation, brief/date editing, completion without unrelated cascade and explicit unlink in production database engine');

for(const type of ['General','Project','Content']){
 const broken=fixture();broken.Tracker.rows[0][6]=type;broken.Tracker.rows[0][1]='missing-parent';broken.Tracker.rows[1][6]=type;broken.Tracker.rows[1][1]='missing-parent';
 const original=structuredClone(broken.Tracker.rows[0]);
 let edited=executeMarketingAction(broken,{action:'v4.writeRecord',sheet:'Tracker',id:'T001',changes:{Deadline:'2026-12-21','Task Brief':'Independent update'},expectedValues:{Deadline:original[10],'Task Brief':original[5]},requestId:'retained-date-'+type},options);
 assert.equal(edited.state.Tracker.rows[0][1],'missing-parent','historical link retained');assert.equal(edited.state.Tracker.rows[0][10].$date.slice(0,10),'2026-12-21');
 const done=executeMarketingAction(edited.state,{action:'v4.completeWorkflow',sheet:'Tracker',id:'T001',changes:{Status:'Completed'},expectedValues:{Status:original[11],'Related Record Type':type,'Content Reference / Planner Row':'missing-parent','Workflow Stage':original[3],Sequence:original[2]},taskCompletionAllowed:true,requestId:'independent-complete-'+type},options);
 assert.equal(done.state.Tracker.rows[0][11],'Completed');assert.equal(done.state.Tracker.rows[1][11],broken.Tracker.rows[1][11],'no cascade through missing parent');
 assert.throws(()=>executeMarketingAction(edited.state,{action:'v4.writeRecord',sheet:'Tracker',id:'T001',changes:{'Content Reference / Planner Row':'different-missing'},expectedValues:{'Content Reference / Planner Row':'missing-parent'},requestId:'invalid-relink-'+type},options),/valid related record/);
}
console.log('PASS legacy and missing-parent date/brief saves, self-only completion, retained links and invalid relink rejection');
