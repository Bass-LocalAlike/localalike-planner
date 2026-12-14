const assert=require('node:assert/strict');
const {taskWorkflow}=require('../lib/studio/workflow');
const {taskLinkContext,taskLinkState}=require('../lib/studio/task-links');
const {entries,linkedTasks}=require('../lib/studio/model');
const {dateWindow}=require('../lib/studio/date-window');
const table=(sheet,headers,rows)=>({sheet,schema:{headers,fields:[]},rows:rows.map((values,i)=>({id:values[0],row:i+2,values}))});
const data={tables:{Planner:table('Planner',['ID','Topic / Campaign','Publish Date'],[['M1','Synthetic parent','2026-10-01']]),Tracker:table('Tracker',['Task ID','Related Record Type','Content Reference / Planner Row','Task Description','Deadline','Status','Sequence'],[['T1',' Content ',' M1 ','Synthetic task','2026-12-10','In Progress','1']])},completedStatuses:[],syncedAt:''};
const task=entries(data).find(e=>e.source==='Tracker');
assert.equal(taskLinkState(data,task),'linked');assert.equal(taskWorkflow(data,task).label,'Ready to proceed');assert.equal(linkedTasks(data,entries(data).find(e=>e.source==='Planner')).length,1);
const windowed=dateWindow(data,'2026-12-01','2026-12-31');assert.equal(windowed.tables.Planner.rows.length,1,'keep out-of-range exact parent context');
const partial={...data,taskLinkStates:taskLinkContext(data),tables:{...data.tables,Planner:{...data.tables.Planner,rows:[]}}};assert.equal(taskWorkflow(partial,task).label,'Linked record not loaded','filtered context is not a broken link');
assert.equal(taskWorkflow({...data,tables:{Tracker:data.tables.Tracker}},task).label,'Linked record not loaded','unreadable source is not proof of a missing record');
for(const type of ['','General','Branding']){const standalone={...task,record:{...task.record,values:['T1',type,'','Synthetic standalone','2026-12-10','In Progress','1']}};assert.equal(taskWorkflow(data,standalone).label,'Standalone task');}
const orphan={...task,record:{...task.record,values:['T1','Content','M999','Synthetic orphan','2026-12-10','In Progress','1']}};assert.equal(taskWorkflow(data,orphan).label,'Linked record unavailable','genuine unresolved saved reference is retained');
const duplicates={...data,tables:{...data.tables,Planner:{...data.tables.Planner,rows:[data.tables.Planner.rows[0],{...data.tables.Planner.rows[0],row:4}]}}};assert.equal(taskWorkflow(duplicates,task).label,'Linked record duplicated');
assert.equal(data.tables.Tracker.rows[0].values[2],' M1 ','resolution never rewrites saved evidence');
console.log('PASS shared task link resolution: exact normalization, date context, unloaded source, standalone, real orphan and duplicate distinction');
