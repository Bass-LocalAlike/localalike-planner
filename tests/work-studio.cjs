const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;let m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?(n.endsWith('.mjs')?require(path.resolve(path.dirname(file),n)):load(path.resolve(path.dirname(file),n+'.ts'))):require(n),m,m.exports);return m.exports;}
const {workStudioData,mergeNativeTasks}=load('lib/work/studio-adapter.ts'),{entries}=load('lib/studio/model.ts');
const item={key:'sales:booking:shared',kind:'sales-master.booking',label:'Sales booking',department:'sales',title:'Synthetic booking',status:'Active',owner:'person@example.test',start:'2026-12-05',end:'2026-12-09',source:{system:'Sales',table:'Pipeline',id:'shared',href:'/pipeline?booking=shared'}};
let data=workStudioData({items:[item,{...item,key:'work.task:shared',kind:'work.task',source:{system:'Local Alike',table:'Tasks',id:'shared',href:'/my-tasks?task=shared'}}],sources:[],scope:'personal',observedAt:'synthetic'},'person@example.test');const view=entries(data);assert.equal(view.length,2);assert.notEqual(view[0].key,view[1].key);assert.equal(view[0].end,'2026-12-09');assert.equal(data.permissions.Tracker.edit,false);assert.equal(data.workFeed.items[0].source.href,item.source.href);
const base={tables:{Tracker:{sheet:'Tracker',schema:{headers:['Task ID','Task Description','Status','Deadline'],fields:[{name:'Task Description',column:2,editable:true}]},rows:[{row:17,id:'T-original',values:['T-original','Original task','Pending','2026-12-07']}]}},permissions:{Tracker:{view:true,edit:true}},completedStatuses:[],syncedAt:'original',currentUser:{email:'person@example.test'},assigneeNames:['Person']};const saved=JSON.stringify(base),merged=mergeNativeTasks(base,data);assert.equal(JSON.stringify(base),saved);assert.equal(merged.tables.Tracker.rows[0].row,17);assert.deepEqual(merged.tables.Tracker.rows[0].values.slice(0,4),base.tables.Tracker.rows[0].values);assert.equal(merged.permissions.Tracker.edit,true);assert.equal(merged.tables.Tracker.rows[1].row,-1);assert(merged.tables.Tracker.schema.fields.slice(1).every(f=>!f.editable));
assert(fs.readFileSync('app/work/workspace.tsx','utf8').includes('<StudioPage workScope={scope}/>'),'all shared work routes must mount actual Studio');
console.log('PASS shared Studio: actual component reuse, namespaced record identity, multi-day ranges, original links, read-only projections and lossless original schema/row/value preservation.');
const metricBase={...item,key:'execution:test',kind:'work.task',status:'Done',responsibility:'execution',source:{system:'Local Alike',table:'Tasks',id:'test',href:'/my-tasks?task=test'}};
const metrics=workStudioData({items:[metricBase,{...metricBase,key:'followup:test',responsibility:'followup'},{...metricBase,key:'review:test',responsibility:'review'}],sources:[],scope:'personal',observedAt:'synthetic',counts:{all:3,assigned:1,followups:1,review:1}},'person@example.test');
assert.match(metrics.overview.metrics.find(m=>m.key==='completion').detail,/1\/1 tasks/,'personal follow-ups and reviews never inflate execution completion');

assert(fs.readFileSync('app/studio/studio-page.tsx','utf8').includes("'&work=tasks&attention=all'"),'personal mode changes reuse one authenticated feed instead of reloading every source');

// The read-only feed must retain the same computed workflow and metrics as Studio.
const {marketingWork}=load('lib/work/model.ts');
function table(sheet,headers,rows){return {sheet,schema:{headers,fields:headers.map((name,i)=>({name,column:i+1,editable:true}))},rows:rows.map((values,i)=>({id:values[0],row:i+2,values}))};}
const source={tables:{
 Planner:table('Planner',['ID','Topic / Campaign','Prior/Status','Publish Date'],[['content-test','Synthetic content','Drafting','2026-12-13']]),
 Project:table('Project',['ID','Project Name','Project Type','Status','Start Date','End Date','Minimum Pax','Maximum Pax','Confirmed Pax'],[['project-test','Synthetic tour','Join Tour','Active','2026-12-13','2026-12-19','4','10','6']]),
 Tracker:table('Tracker',['ID','Task Description','Status','Deadline','Related Record Type','Content Reference / Planner Row','Workflow Stage'],[
 ['production-test','Synthetic production','Completed','2026-12-14','Content','content-test','Design'],
 ['publishing-test','Synthetic publish','Not Started','2026-12-14','Content','content-test','Publish'],
 ['tour-test','Synthetic tour task','In Progress','2026-12-14','Project','project-test','Review']])},completedStatuses:['completed','published'],syncedAt:'synthetic'};
const projected=workStudioData({items:marketingWork(source),sources:[],scope:'marketing',observedAt:'synthetic'},'person@example.test');
const projectedEntries=entries(projected),content=projectedEntries.find(e=>e.category==='Content'),tour=projectedEntries.find(e=>e.category==='Join-Tour');
const {recordPresentation}=load('lib/studio/record-presentation.ts');
assert.equal(recordPresentation(projected,content).label,'Ready to Post');
assert.deepEqual(content.record.taskProgress,{completed:1,total:1},'publishing itself is not a production prerequisite');
assert.deepEqual(tour.record.taskProgress,{completed:0,total:1});
assert.equal(tour.record.participants,null,'a project with no chosen KPI highlight shows tasks only');
assert.equal(content.record.values[projected.tables.Planner.schema.headers.indexOf('Original ID')],'content-test','editor identity remains the original ID');
assert.equal(source.tables.Planner.rows[0].values[2],'Drafting','presentation does not overwrite business data');
console.log('PASS Work Hub preserves computed status, production task totals, customer progress and source identity.');
const {inContentStudio}=load('lib/studio/content-scope.ts');
const contentItems=entries(source).filter(e=>inContentStudio(source,e));
assert.deepEqual(contentItems.map(e=>e.record.id),['content-test','production-test','publishing-test']);
assert(!contentItems.some(e=>e.record.id==='tour-test'||e.source==='Project'));
const standalone={...source.tables.Tracker.rows[0],values:['standalone','Synthetic standalone','Not Started','','','','']};
assert.equal(inContentStudio(source,{source:'Tracker',record:standalone}),false);
console.log('PASS Studio scope keeps content and content-linked tasks, excludes projects and standalone tasks.');

const followup=workStudioData({items:[{...marketingWork(source)[0],key:'followup:synthetic',kind:'work.followup',responsibility:'followup',status:'Completed'}],sources:[],scope:'personal',observedAt:'synthetic'},'person@example.test');
assert.equal(recordPresentation(followup,entries(followup)[0]).label,'Done','follow-up status never inherits original content readiness');

assert.equal(content.status,'Ready to Post','filters use the same visible status');
const {workspaceOverview}=load('lib/studio/workspace-overview.ts');
assert.equal(workspaceOverview(projected,'Studio').metrics.find(m=>m.key==='ready').value,1,'overview counts projected readiness');

const {calendarOccurrences}=load('lib/studio/date-window.ts');
const {contentPlan}=load('lib/studio/content-plan.ts');
const scheduledSource=structuredClone(source);
const postRow=scheduledSource.tables.Planner.rows[0];
postRow.plan=contentPlan(['Instagram','Facebook'].map((channel,index)=>({
 channel,id:channel,plannedAt:Date.UTC(2026,11,13+index,2),caption:'Private creative',
 format:'Photo',assets:['private-asset'],pageId:'private-page'
})),[]);
for(const scope of ['personal','marketing','department']){
 const items=JSON.parse(JSON.stringify(marketingWork(scheduledSource)));
 const view=workStudioData({items,sources:[],scope,observedAt:'synthetic'},'person@example.test');
 const cards=entries(view).filter(e=>e.source==='Planner');
 assert.equal(cards.length,1);
 assert.deepEqual(cards[0].record.plan,postRow.plan);
 assert.deepEqual(calendarOccurrences(cards).map(e=>e.start),['2026-12-13','2026-12-14']);
 assert.doesNotMatch(JSON.stringify(view),/private-asset|private-page|Private creative/);
}
console.log('PASS shared content schedule, separate days, one list row and private creative exclusion');
