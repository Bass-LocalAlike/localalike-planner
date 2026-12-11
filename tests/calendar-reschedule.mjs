const assert=require('node:assert/strict');
const {calendarMoveCandidate,calendarMoveFields}=require('../lib/studio/calendar-reschedule');
const {dateChanges}=require('../lib/studio/date-move');
const {entries}=require('../lib/studio/model');

const item={key:'marketing:Project:PRJ001',kind:'marketing.Projects',label:'Project',department:'marketing',title:'Synthetic campaign',owner:'Owner',status:'Active',start:'2026-12-01',end:'2026-12-05',source:{system:'Marketing',table:'Project',id:'PRJ001',href:'/studio'}};
const headers=['Project Name','Project Type','Start Date','End Date','Work key'];const projected={tables:{Project:{sheet:'Project',schema:{headers,fields:headers.map((name,i)=>({name,column:i+1,editable:false}))},rows:[{id:'VIEW-project',row:2,values:[item.title,'Project',item.start,item.end,item.key]}]}},permissions:{Project:{edit:false}},workFeed:{items:[item]}};const entry=entries(projected)[0];
assert.equal(calendarMoveCandidate(projected.tables.Project,entry,projected.workFeed),true);
assert.equal(projected.permissions.Project.edit,false,'projection never becomes a writable source');assert(entry.record.id.startsWith('VIEW-'));
assert.equal(calendarMoveCandidate(projected.tables.Project,entry,{...projected.workFeed,items:[{...item,responsibility:'review'}]}),false);
assert.equal(calendarMoveCandidate(projected.tables.Project,entry,{...projected.workFeed,items:[{...item,source:{...item.source,system:'Sales & Operations'}}]}),false);
const table={sheet:'Project',schema:{headers:[],fields:['Start Date','End Date','Departure Date'].map((name,i)=>({name,column:i+1,editable:true}))},rows:[]};
const original={...entry,record:{...entry.record,id:'PRJ001'},dateField:'Start Date',milestones:[{field:'Start Date'},{field:'End Date'}]};
assert.deepEqual(dateChanges(original,'2026-12-08'),{'Start Date':'2026-12-08','End Date':'2026-12-12'});
assert.deepEqual(calendarMoveFields({...entry,milestones:[{field:'Start Date'}]}, {...original,dateField:'Departure Date',end:original.start},table,true),['Departure Date']);
assert.deepEqual(calendarMoveFields({...entry,milestones:[{field:'End Date'}]},original,{...table,schema:{...table.schema,fields:table.schema.fields.map(f=>({...f,formulaControlled:true}))}},true),[]);
console.log('PASS calendar projection references, source-only writes, review exclusion, duration and real milestone mapping');
