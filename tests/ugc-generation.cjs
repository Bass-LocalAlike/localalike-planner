const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');
const db={prepare(sql){let values=[];const s={bind(...v){values=v;return s;},async first(){return sqlite.prepare(sql).get(...values)||null;},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...values).changes)}};}};return s;}};
const table=(sheet,headers,options={})=>({sheet,schema:{headers,fields:headers.map((name,i)=>({name,column:i+1,editable:!['ID','Task ID','Project ID','Preference ID'].includes(name),formulaControlled:name==='Preference ID',options:options[name]}))},rows:[]});
const initial=()=>({tables:{Planner:table('Planner',['ID','Note','Topic / Campaign','Creator IDs','UGC Deliverable ID','Project','Preference ID','Platform','Content Type','Publish Date'],{Project:['Trip'],Platform:['IG','FB'],'Content Type':['Reel']}),Tracker:table('Tracker',['Task ID','Remarks','Task Description','Related Record Type','Content Reference / Planner Row','Assigned To','Workflow Stage','Status','Deadline'],{'Assigned To':['Bass'],'Workflow Stage':['Preparation'],Status:['To Do','Done']}),Project:{...table('Project',['Project ID','Project Name','Project Type']),rows:[{id:'P1',row:2,values:['P1','Trip','Project']}]}},completedStatuses:['done'],syncedAt:''});
let data=initial(),collaboration={'Collaboration ID':'COL1','Creator ID':'C1','Project ID':'P1','Experience / Tour':'Trip','Confirmed Date':'2026-11-30','Approval Status':'Approved','Collaboration Status':'Confirmed'},deliverables=[{'Deliverable ID':'D1','Collaboration ID':'COL1','Creator ID':'C1',Quantity:1,Platform:'Instagram','Content Type':'Reel','Content Brief':'Agreed brief','Due Date':'2026-12-01',Status:'Not Started','Verification Status':'Not Submitted','Content ID':''}];
let access=true,creates=0,links=0,uncertain=false;
const cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file);const m={exports:{}};cache.set(file,m.exports);const code=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});new Function('require','module','exports',code)(name=>{
 if(name==='server-only')return {};
 if(name==='cloudflare:workers')return {env:{DB:db}};
 if(name==='@/lib/access')return {pageAccess:async()=>({view:access,edit:access})};
 if(name==='@/lib/studio/server')return {callStudio:async b=>{
  if(b.action==='v4.studio')return structuredClone(data);
  if(b.action==='v3.readRecords')return {headers:['Display Name','Email'],rows:[{values:['Bass','bass@example.com']}]};
  assert.equal(b.action,'v4.writeRecord');creates++;const t=data.tables[b.sheet],id=(b.sheet==='Planner'?'M':'T')+creates;
  assert(!('Preference ID' in b.changes));assert(!('UGC Deliverable ID' in b.changes));
  t.rows.push({id,row:t.rows.length+2,values:t.schema.headers.map((h,i)=>i===0?id:b.changes[h]||'')});
  if(uncertain){uncertain=false;throw Error('Lost create acknowledgement');}return {ok:true,id};
 }};
 if(name==='./integration-server')return {integrationIndex:async()=>({capabilities:{creatorLinks:true,deliverableLinks:true},projects:[{id:'P1'}],creators:[{id:'C1'}],deliverables:deliverables.map(d=>({id:d['Deliverable ID']}))})};
 if(name==='./server'&&file.endsWith('generation-server.ts'))return {callUGC:async()=>structuredClone({collaboration,deliverables}),noStore:{}};
 if(name==='./relationship-server')return {writeRelationship:async(email,index,b)=>{links++;const p=data.tables.Planner,row=p.rows.find(r=>r.id===b.contentId);row.values[p.schema.headers.indexOf('UGC Deliverable ID')]=b.deliverableId;deliverables[0]['Content ID']=b.contentId;return {state:'complete'};}};
 if(name.startsWith('@/'))return load(name.slice(2)+'.ts');
 if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name.endsWith('.mjs')?name:name+'.ts'));
 return require(name);
 },m,m.exports);return m.exports;}
process.env.META_ENCRYPTION_KEY=Buffer.alloc(32,7).toString('base64');
const {buildGenerationPlan,generationSource}=load('lib/ugc/generation-plan.ts'),{runGenerationStep}=load('lib/ugc/generation-run.ts'),api=load('lib/ugc/generation-server.ts');
(async()=>{
 const plan=buildGenerationPlan(data,collaboration,deliverables,'Bass');assert.equal(plan.steps.length,4);assert.equal(plan.steps[0].changes.Platform,'IG');assert(!('Preference ID' in plan.steps[0].changes));assert.equal(plan.steps[2].changes.Status,'To Do');assert(!('Workflow Stage' in plan.steps[2].changes));
 assert.throws(()=>buildGenerationPlan(data,{...collaboration,'Approval Status':'Pending'},deliverables,'Bass'),/approved/);
 assert.throws(()=>buildGenerationPlan(data,{...collaboration,'Collaboration Status':'Cancelled'},deliverables,'Bass'),/Cancelled/);
 assert.throws(()=>buildGenerationPlan(data,collaboration,[{...deliverables[0],Quantity:2}],'Bass'),/quantity/);
 assert.throws(()=>buildGenerationPlan(data,collaboration,[...deliverables,...deliverables],'Bass'),/Duplicate/);
 assert.equal(buildGenerationPlan(data,collaboration,[{...deliverables[0],'Verification Status':'Verified'}],'Bass').steps.length,2);
 assert.notEqual(generationSource(collaboration,deliverables),generationSource({...collaboration,'Collaboration Status':'Cancelled'},deliverables));
 access=false;await assert.rejects(()=>api.generationStatus('bass@example.com','COL1'),/edit access/);assert.equal(creates,0);access=true;
 const preview=await api.previewGeneration('bass@example.com','COL1','Bass');assert.equal(creates,0);assert(!preview.token.includes('Agreed brief'));
 await assert.rejects(()=>api.startGeneration('other@example.com','COL1',preview.token),/expired/);
 collaboration['Experience / Tour']='Changed';await assert.rejects(()=>api.startGeneration('bass@example.com','COL1',preview.token),/source changed/);collaboration['Experience / Tour']='Trip';
 let job=await api.startGeneration('bass@example.com','COL1',preview.token),again=await api.startGeneration('bass@example.com','COL1',preview.token);assert.equal(job.requestId,again.requestId);
 sqlite.prepare('UPDATE ugc_generation_jobs SET lease_until=?').run(Date.now()+10000);await assert.rejects(()=>api.advanceGeneration(job.actor,'COL1',job.requestId),/already running/);assert.equal(creates,0);sqlite.prepare('UPDATE ugc_generation_jobs SET lease_until=0').run();
 await assert.rejects(()=>api.advanceGeneration('other@example.com','COL1',job.requestId),/staff account/);
 uncertain=true;await assert.rejects(()=>api.advanceGeneration(job.actor,'COL1',job.requestId),/Lost create/);assert.equal(creates,1);
 job=await api.advanceGeneration(job.actor,'COL1',job.requestId);assert.equal(creates,1);assert.equal(job.plan.steps[0].state,'done');
 for(let i=0;i<4&&!job.complete;i++)job=await api.advanceGeneration(job.actor,'COL1',job.requestId);
 assert(job.complete);assert.equal(creates,3);assert.equal(links,1);assert.equal(data.tables.Planner.rows.length,1);assert.equal(data.tables.Tracker.rows.length,2);
 await api.advanceGeneration(job.actor,'COL1',job.requestId);assert.equal(creates,3);
 const repeat=await api.previewGeneration(job.actor,'COL1','Bass');assert(repeat.job.complete);assert.equal(creates,3);
 const completedPlan=buildGenerationPlan(data,collaboration,deliverables,'Bass');assert.equal(completedPlan.steps.length,0);
 const savedContent=deliverables[0]['Content ID'];deliverables[0]['Content ID']='';assert.throws(()=>buildGenerationPlan(data,collaboration,deliverables,'Bass'),/reconcile/);deliverables[0]['Content ID']=savedContent;
 data.tables.Planner.rows[0].values[data.tables.Planner.schema.headers.indexOf('Project')]='Other project';assert.throws(()=>buildGenerationPlan(data,collaboration,deliverables,'Bass'),/different project/);data.tables.Planner.rows[0].values[data.tables.Planner.schema.headers.indexOf('Project')]='Trip';
 const phase=load('lib/studio/task-phase.ts');assert(phase.postPublicationTask(data,data.tables.Planner.rows[0],data.tables.Tracker.rows[0]));
 // An unknown create is never resent, even when its old acknowledgement is missing.
 let count=0;const unknown={requestId:'saved',actor:'staff',plan:{...plan,steps:[{...plan.steps[0],state:'running'}]},message:'',complete:false};
 await assert.rejects(()=>runGenerationStep(unknown,{find:async()=>null,create:async()=>{count++;return 'duplicate';},link:async()=>{},save:async()=>{}}),/not confirmed/);assert.equal(count,0);
 console.log('PASS reviewed source/actor binding, native fields, cancellations, quantity/duplicate guards, real SQLite leases, lost-ack create recovery, no repeat creation, verified follow-ups and post-publication preservation');
})().catch(e=>{console.error(e);process.exitCode=1;});
