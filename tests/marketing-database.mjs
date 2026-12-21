import assert from 'node:assert/strict';
import {executeMarketingAction} from '../lib/marketing/engine.mjs';
import {MarketingBook,formatDate} from '../lib/marketing/book.mjs';
import {fingerprint,isReadAction} from '../lib/marketing/store.mjs';
const table=(headers,rows,id,schema)=>({headers,rows,sheetId:id,maxRows:1000,maxColumns:headers.length,display:{},formulas:{},formats:{},validations:{},columnRules:{},schema});
const state={
 Project:table(['Project ID','Project Name','Objective','Project Type','Owner','Start Date','End Date','Status'],[['PRJ001','Example','','Marketing','','','','Active']],1),
 Planner:table(['Publish Date','ID','Mark','Prior/Status','Project','Preference ID','Platform','Content Type','Topic / Campaign','Words on Images/Videos','Brief or Raw Assets Link','Caption','Call to Action','Final URL','No Ads','FB Post','IG Post','Assigned by','Note','Creator IDs','UGC Deliverable ID'],[['','M001','','In Progress','Example','','Facebook','Photo','Example content','','','','','','','','','','','','']],2),
 Tracker:table(['Task ID','Content Reference / Planner Row','Sequence','Workflow Stage','Task Description','Task Brief','Related Record Type','Assigned To','Assigned Email','Start Date','Deadline','Status','Priority','Completed Date','Days Remaining','Deadline Status','Topic / Campaign','Remarks','Platform','Publish Date'],[['T001','M001',1,'Design','Example task','','Content','Example Person','example@example.com','',{$date:'2026-12-01T05:00:00.000Z'},'In Progress','Normal','','','','','','','']],3),
 'Team Directory':table(['Member ID','Active Members','Email','Role','Team Type','Status','Start Date','Primary Responsibilities','Remarks','','Display Name'],[['MKT001','Example Person','example@example.com','','','Active','','','','','Example Person']],4),
 'Operation Log':table(['Log ID','Date Recorded','Content ID','Task ID','Issue Type','Assigned To','Reported By','Original Deadline','Revised Deadline','Delay (Days)','Issue Description','Reason','Action Required','Resolution Status','Resolved Date','Impact Level','Remarks'],[],5)
};
const options={now:new Date('2026-12-05T00:00:00Z')};
let result=executeMarketingAction(state,{action:'v4.studio',sheets:['Planner','Tracker','Project']},options);assert.equal(result.result.tables.Tracker.rows[0].rawDates.Deadline,'2026-12-01');assert.equal(result.result.tables.Tracker.rows[0].values[15],'Overdue');assert.equal(result.result.tables.Planner.rows[0].values[5],'PRJ001');assert.equal(state.Planner.rows[0][5],'','Engine must not mutate input');
const props={'LA_OL_TRACKER_T001':JSON.stringify({id:'T001',content:'M001',relatedType:'Content',assigned:'Example Person',deadline:'2026-12-01',status:'In Progress',completed:''})};
const write={action:'v4.writeRecord',sheet:'Tracker',id:'T001',changes:{Deadline:'2026-12-07'},expectedValues:{Status:'In Progress'},requestId:'test-marketing-0001',actorEmail:'example@example.com'};
result=executeMarketingAction(state,write,{...options,properties:props});assert.equal(result.state['Operation Log'].rows.length,1);assert.equal(result.state['Operation Log'].rows[0][4],'Deadline Delay');assert.equal(result.state['Operation Log'].rows[0][9],6);assert.ok(result.state['Operation Log'].rows[0][0].startsWith('LOG'));assert.equal(props.LA_OL_TRACKER_T001.includes('2026-12-01'),true);
const baseline=executeMarketingAction(state,write,options);assert.equal(baseline.state['Operation Log'].rows.length,0,'Missing baseline cannot invent historical incident');
assert.throws(()=>executeMarketingAction(state,{...write,expectedValues:{Status:'Completed'}},{...options,properties:props}),/Concurrent/);
assert.throws(()=>executeMarketingAction(state,{...write,changes:{'Assigned Email':'other@example.com'}},options),/Protected/);
assert.equal(fingerprint({a:1,b:2}),fingerprint({b:2,a:1}));assert.equal(isReadAction('v4.writeRecord'),false);assert.equal(isReadAction('v4.studio'),true);
const book=new MarketingBook(state);assert.equal(book.getRange("'Tracker'!A2:B2").getValues()[0][0],'T001');assert.equal(formatDate(new Date('2026-12-04T18:00:00Z')),'2026-12-05');
const perfHeaders=['Team Member','Assigned Tasks','Completed','In Progress','Overdue','Completion Rate','On-Time Completion Rate','Total Issues','Open Issues','Resolved Issues','Revisions / Rebounds','Delay Incidents','Total Delay Days','Average Delay Days','High / Critical Issues','Issue Resolution Rate'];const perfState={...state,'Team Performance':table(perfHeaders,[Array(16).fill('')],6)};const perf=executeMarketingAction(perfState,{action:'v3.readRecords',sheet:'Team Performance'},options).result;// Retired: stored rows are returned as they are, never recalculated, and stay read-only.
assert.equal(perf.rows.length,0);assert.deepEqual(perfState['Team Performance'].rows,[Array(16).fill('')]);assert.ok(perf.schema.fields.every(f=>!f.editable));
console.log('Marketing database read, relation, date, transition, baseline, protection and conflict checks passed');

const deleteSnapshot=executeMarketingAction(state,{action:'v4.studio',sheets:['Tracker']},options).result.tables.Tracker;
const removed=executeMarketingAction(state,{action:'v4.deleteWorkflowTask',sheet:'Tracker',id:'T001',intent:'deleteTask',changes:{},taskDeletionAllowed:true,expectedValues:Object.fromEntries(deleteSnapshot.schema.headers.map((name,i)=>[name,deleteSnapshot.rows[0].values[i]||'']))},options);
assert.equal(removed.properties.LA_PERMANENT_ID_V3_Tracker,'1','deleted highest legacy identity is reserved permanently');assert(removed.state.Tracker.rows[0].every(v=>v===''));
