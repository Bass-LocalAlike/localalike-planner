// Shared approval step: approval is a task type in the existing timeline. Planned approvals activate once, from
// task saves; decisions are explicit, authorized and versioned; revisions reuse the same step; publishing approval
// is the existing Save + Approve Auto-post. Synthetic example.test data only: no real records, emails or posts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sql=new DatabaseSync(':memory:');
const stmt=(q,args=[])=>({bind(...v){return stmt(q,v)},async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}});
const db={prepare:q=>stmt(q),async batch(list){const out=[];for(const s of list)out.push(await s.run());return out;}};
const OWNER='bass@localalike.com';let email=OWNER;
const TH=['Task ID','Task Description','Assigned To','Status','Deadline','Related Record Type','Content Reference / Planner Row','Workflow Stage','Sequence'];
const PH=['ID','Content Title','Publish Date','Prior/Status','Preference ID'],JH=['Project ID','Project Name','End Date','Status'];
const schema=(h,opts={})=>({headers:h,fields:h.map((name,i)=>({name,column:i+1,editable:!/^(ID|Task ID|Project ID)$/.test(name),options:opts[name]}))});
const people=[{name:'Approver One',email:'approver@example.test',status:'Active'},{name:'Writer',email:'writer@example.test',status:'Active'},{name:'Outsider',email:'out@example.test',status:'Active'},{name:'Bass',email:OWNER,status:'Active'},{name:'Ext Editor',email:'ext@example.test',status:'Active'}];
let tasks=[],nextTask=100;const log=[];
const task=(id,title,seq,status='Not Started',type='Content',ref='M900',stage='Production')=>({id,row:tasks.length+2,values:[id,title,'',status,'',type,ref,stage,String(seq)]});
const dataset=()=>({completedStatuses:['completed'],syncedAt:'2026-12-23T00:00:00Z',tables:{
 Tracker:{sheet:'Tracker',schema:schema(TH,{Status:['Not Started','In Progress','Completed','Cancelled'],'Assigned To':people.map(p=>p.name)}),rows:tasks.map(t=>({...t,values:[...t.values]}))},
 Planner:{sheet:'Planner',schema:schema(PH),rows:[{id:'M900',row:2,values:['M900','TEST ONLY content','2026-12-24','Draft','PRJ900']}]},
 Project:{sheet:'Project',schema:schema(JH),rows:[{id:'PRJ900',row:2,values:['PRJ900','Test Project','2026-12-31','Active']}]}}});
const col=n=>TH.indexOf(n);
const call=async b=>{log.push(b.action);
 if(b.action==='v4.studio')return dataset();if(b.action==='v4.teamDirectory')return {people};
 if(b.action==='v4.insertWorkflowTask'){const peers=tasks.filter(t=>t.values[col('Content Reference / Planner Row')]===b.placement.id).sort((a,c)=>a.values[8]-c.values[8]);const at=b.placement.before?peers.findIndex(t=>t.id===b.placement.before):peers.length;peers.forEach((t,i)=>t.values[8]=String((i+(i>=at?1:0)+1)*1024));const id='T'+(nextTask++);const row=task(id,'',(at+1)*1024);for(const [k,v] of Object.entries(b.changes))if(col(k)>=0)row.values[col(k)]=v;row.values[8]=String((at+1)*1024);tasks.push(row);return {ok:true,id};}
 if(b.action==='v4.writeRecord'){const t=tasks.find(x=>x.id===b.id);if(!t)throw Error('missing '+b.id);for(const [k,v] of Object.entries(b.expectedValues||{}))if(t.values[col(k)]!==v)throw Error('conflict');for(const [k,v] of Object.entries(b.changes))t.values[col(k)]=v;return {ok:true,id:b.id};}
 throw Error('Unexpected '+b.action);};
// Access: the owner, a marketing approver with publishing authority, a writer with task edit, an outsider with nothing.
const access={'approver@example.test':{content:'edit',tasks:'edit',approve:true},'writer@example.test':{content:'edit',tasks:'edit',approve:false},'out@example.test':{}};
const page=(e,key)=>{if(e===OWNER)return {view:true,edit:true};const a=access[e]||{};if(key==='marketing.content_studio')return {view:!!a.content,edit:a.content==='edit'};if(key==='marketing.tasks')return {view:!!a.tasks,edit:a.tasks==='edit'};if(key==='marketing.projects')return {view:!!a.projects,edit:a.projects==='edit'};return {view:false,edit:false};};
// An account limited to selected projects keeps the Projects page; scopes lists the projects it was given.
const scopes={};
let grants={};const admins=new Set();
// Department templates: the approver heads Marketing, the writer is a Marketing member, the outsider belongs nowhere.
const teamOf={'approver@example.test':{member:['marketing'],manage:['marketing']},'writer@example.test':{member:['marketing'],manage:[]}};
const mocks={'server-only':{},'cloudflare:workers':{env:{DB:db}},'@/app/chatgpt-auth':{getChatGPTUser:async()=>email?{email,fullName:email}:null},'@/lib/studio/server':{callStudio:call},
 '@/lib/access':{OWNER_EMAIL:OWNER,isAdmin:async e=>e===OWNER||admins.has(e),pageAccess:async(e,k)=>page(e,k),getRole:async e=>e===OWNER?'owner':admins.has(e)?'admin':'custom',directProjects:async e=>grants[e]?['PRJ900']:[],ownedProjects:async()=>[],getProjectScope:async e=>scopes[e]??null},
 '@/lib/projects/function-access-store':{projectGrant:async e=>grants[e]||null},
 '@/lib/projects/grant-studio':{projectAssignees:async()=>['Ext Editor','Approver One']},
 '@/lib/studio/creative-access':{studioAssetAccessFor:async(id,e)=>{if(e===OWNER)return {canApprove:true};if(grants[e])return {canApprove:grants[e].authority.approve};const a=access[e]||{};if(!a.content)throw Error('Content access is not assigned.');return {canApprove:!!a.approve};}},
 '@/lib/studio/project-scope':{contentProjectId:()=>'PRJ900'},'@/lib/approvals/template-departments':{templateDepartments:async(e,admin)=>admin?{member:['marketing','sales'],manage:['marketing','sales']}:teamOf[e]||{member:[],manage:[]}},'@/lib/assignments/head-policy':{ACCEPTANCE_DEPARTMENTS:[{id:'marketing',label:'Marketing'},{id:'sales',label:'Sales'}]},'@/lib/workforce/notices':{},'@/lib/studio/destination-store':{destinationOverview:async()=>({versions:[{id:'dest-ig'},{id:'dest-fb'}]})},'@/lib/studio/destinations':{directDestination:()=>true}};
const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});const resolve=p=>fs.existsSync(p+'.ts')?p+'.ts':fs.existsSync(p)?p:p+'.ts';new Function('require','module','exports',js)(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(resolve(n.slice(2))):n.startsWith('.')?load(resolve(path.resolve(path.dirname(file),n))):require(n),mod,mod.exports);return mod.exports;}
const origin='https://office.localalike.com';
const req=(url,method='GET',body)=>new Request(origin+url,{method,headers:{origin,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
const read=async r=>({status:r.status,body:await r.json()});
const status=id=>tasks.find(t=>t.id===id)?.values[col('Status')];
const setStatus=async(id,s)=>{tasks.find(t=>t.id===id).values[col('Status')]=s;await engine.evaluateAfterWrite({sheet:'Tracker',id},'test');};
let engine;
(async()=>{
 const model=load('lib/approvals/model.ts');engine=load('lib/approvals/engine.ts');const api=load('app/api/approvals/route.ts'),templates=load('app/api/workflow-templates/route.ts'),notices=load('lib/approvals/notices.ts'),store=load('lib/approvals/store.ts');
 const post=async(body,who=email)=>{email=who;return read(await api.POST(req('/api/approvals','POST',body)));};
 const get=async(record,who=email)=>{email=who;return read(await api.GET(req('/api/approvals?people=1&record='+record)));};

 // ---- Model ----
 const tl=[{id:'A',sequence:1024,row:2,done:true,cancelled:false},{id:'B',sequence:2048,row:3,done:false,cancelled:false},{id:'C',sequence:3072,row:4,done:false,cancelled:false}];
 assert.deepEqual(model.prerequisitesOf('C','previous',[],tl),['A','B'],'"All previous" follows the current order');
 assert.equal(model.readiness('C','selected',['A'],tl).met,true,'selected prerequisites only: unrelated tasks never delay');
 assert.equal(model.readiness('C','manual',[],tl).met,false,'manual approvals wait for Send');
 assert.deepEqual(model.readiness('C','selected',['A','Z'],tl).missing,['Z'],'a deleted prerequisite is never treated as completed');
 assert.throws(()=>model.validatePrerequisites('C',['C'],tl),/itself/);
 assert.throws(()=>model.validatePrerequisites('A',['C'],[...tl.slice(0,2),{...tl[2],approval:{state:'planned',mode:'selected',prerequisites:['A']}}]),/circular/);
 assert.equal(model.dueAt({kind:'hours',value:4},'2026-12-23T03:00:00.000Z'),'2026-12-23T07:00:00.000Z','relative deadlines start at activation');
 assert.equal(model.overdue({state:'planned',dueAt:'2000-01-01T00:00:00Z'}),false,'planned approvals are never overdue');
 assert.equal(model.deadlineConflict('2026-12-25T00:00:00Z','2026-12-24T00:00:00Z'),true);

 // ---- Scenario A: two tasks, approval as step 3 after both; activates exactly once; approve ----
 tasks=[task('T1','Shortlist footage',1024),task('T2','Edit final video',2048)];
 let r=await post({action:'create',record:'Content:M900',title:'Approve final creative',approver:'approver@example.test',mode:'selected',prerequisites:['T1','T2'],deadline:{kind:'hours',value:4},purpose:'final_creative',requestId:'a1'});
 assert.equal(r.status,200,JSON.stringify(r.body));const A=r.body.approval.task;assert.equal(r.body.approval.state,'planned');
 const created=tasks.find(t=>t.id===A);assert.equal(created.values[col('Workflow Stage')],'Approval');assert.equal(created.values[col('Assigned To')],'Approver One');
 assert.ok(Number(created.values[8])>2048,'appended after the existing steps');
 assert.equal((await notices.approvalNotices('approver@example.test')).length,0,'no notice while the approval waits for work');
 await setStatus('T1','Completed');assert.equal((await store.getApproval(A)).state,'planned','still waiting for step 2');
 await setStatus('T2','Completed');
 // Simultaneous completion events / refreshes: evaluate three times at once, still one activation.
 await Promise.all([engine.evaluateAfterWrite({sheet:'Tracker',id:'T2'},'x'),engine.evaluateAfterWrite({sheet:'Tracker',id:'T1'},'y'),get('Content:M900')]);
 let a=await store.getApproval(A);assert.equal(a.state,'active');assert.ok(a.dueAt,'deadline calculated at activation');
 const ev=await store.approvalEvents([A]);assert.equal(ev.filter(e=>e.kind==='activated').length,1,'activated exactly once');
 let n=await notices.approvalNotices('approver@example.test');assert.equal(n.length,1,'one notice for the approver');assert.match(n[0].href,/item=Planner%3AM900.*approval=/);
 assert.equal((await notices.approvalNotices('approver@example.test')).length,1,'refresh: same notice, no duplicate');
 // Generic completion can never decide an approval.
 await assert.rejects(engine.assertNotApprovalCompletion({sheet:'Tracker',id:A,changes:{Status:'Completed'}}),/Use Review/);
 assert.equal((await post({action:'decide',task:A,decision:'approve'},'writer@example.test')).status,403,'only the assigned approver decides');
 assert.equal((await post({action:'decide',task:A,decision:'approve',expectedRevision:a.revision-1},'approver@example.test')).status,409,'an outdated browser cannot approve');
 r=await post({action:'decide',task:A,decision:'approve',expectedRevision:a.revision},'approver@example.test');assert.equal(r.status,200,JSON.stringify(r.body));
 assert.equal(r.body.approval.state,'approved');assert.equal(r.body.approval.decidedBy,'approver@example.test');assert.equal(status(A),'Completed','step completes through the decision');
 assert.equal((await post({action:'decide',task:A,decision:'approve'},'approver@example.test')).status,409,'a second decision is refused');
 assert.equal((await notices.approvalNotices(OWNER)).filter(x=>/Approved/.test(x.title)).length,1,'requester hears the decision once');

 // ---- Scenario B: insert between steps; numbering moves, records and deadlines intact ----
 tasks=[task('B1','Caption',1024),task('B2','Artwork',2048)];tasks[1].values[col('Deadline')]='2026-12-23';
 r=await post({action:'create',record:'Content:M900',title:'Approve caption',approver:'approver@example.test',mode:'previous',before:'B2',after:'B1',requestId:'b1'},'writer@example.test');
 assert.equal(r.status,200,JSON.stringify(r.body));const B=r.body.approval.task;
 const order=[...tasks].sort((x,y)=>x.values[8]-y.values[8]).map(t=>t.id);assert.deepEqual(order,['B1',B,'B2'],'inserted between 1 and 2');
 assert.equal(tasks.find(t=>t.id==='B2').values[col('Deadline')],'2026-12-23','existing deadline untouched');
 r=await get('Content:M900');assert.deepEqual(r.body.approvals.find(x=>x.task===B).effectivePrerequisites,['B1'],'"All previous" = step 1 only');

 // ---- Scenario C: immediate request on an existing record ----
 tasks=[task('C1','Draft',1024,'Completed')];
 r=await post({action:'create',record:'Content:M900',title:'Quick decision',approver:'approver@example.test',mode:'immediate',requestId:'c1'},'writer@example.test');
 assert.equal(r.body.approval.state,'active','sent at once');
 // A retried create for the same task never adds a second approval record (INSERT OR IGNORE on the task ID).
 assert.equal(await store.insertApproval({...(await store.getApproval(r.body.approval.task)),state:'planned'}),false);

 // ---- Scenario D: four tasks, approval depends on 1 and 3 only ----
 tasks=[task('D1','One',1024),task('D2','Two',2048),task('D3','Three',3072),task('D4','Four',4096)];
 r=await post({action:'create',record:'Content:M900',title:'Selective',approver:'approver@example.test',mode:'selected',prerequisites:['D1','D3'],requestId:'d1'},'writer@example.test');const D=r.body.approval.task;
 await setStatus('D1','Completed');await setStatus('D3','Completed');assert.equal((await store.getApproval(D)).state,'active','2 and 4 do not delay it');

 // ---- Scenario E: request changes reopens only the chosen task; same step, new round ----
 tasks=[task('E1','Write caption',1024,'Completed'),task('E2','Design artwork',2048,'Completed')];
 r=await post({action:'create',record:'Content:M900',title:'Approve creative',approver:'approver@example.test',mode:'selected',prerequisites:['E1','E2'],requestId:'e1'},'writer@example.test');const E=r.body.approval.task;
 a=await store.getApproval(E);assert.equal(a.state,'active','already-completed prerequisites: active straight away');
 assert.equal((await post({action:'decide',task:E,decision:'changes',reason:''},'approver@example.test')).status,400,'a reason is required');
 assert.equal((await post({action:'decide',task:E,decision:'changes',reason:'Update the opening scene'},'approver@example.test')).status,400,'choose the work to revise');
 r=await post({action:'decide',task:E,decision:'changes',reason:'Update the opening scene',revise:['E2']},'approver@example.test');assert.equal(r.status,200,JSON.stringify(r.body));
 assert.equal(status('E2'),'Not Started','selected task reopened');assert.equal(status('E1'),'Completed','unrelated completed work untouched');
 await setStatus('E2','Completed');a=await store.getApproval(E);assert.equal(a.state,'active');assert.equal(a.round,2,'new review round on the same step');
 assert.equal(tasks.filter(t=>t.values[col('Workflow Stage')]==='Approval').length,1,'no duplicate approval task');
 assert.ok((await store.approvalEvents([E])).some(e=>e.kind==='changes'&&/opening scene/.test(e.summary)),'earlier feedback preserved');
 r=await post({action:'decide',task:E,decision:'reject',reason:'Off brief'},'approver@example.test');assert.equal(r.body.approval.state,'rejected');assert.notEqual(status(E),'Completed','rejection keeps later steps blocked');

 // ---- Prerequisite deleted / reopened ----
 tasks=[task('F1','One',1024),task('F2','Two',2048)];
 r=await post({action:'create',record:'Content:M900',title:'After F',approver:'approver@example.test',mode:'selected',prerequisites:['F1','F2'],requestId:'f1'},'writer@example.test');const F=r.body.approval.task;
 tasks=tasks.filter(t=>t.id!=='F2');await engine.evaluateAfterWrite({sheet:'Tracker',id:'F2'},'x');
 a=await store.getApproval(F);assert.equal(a.state,'attention');assert.match(a.attention,/F2/);
 tasks=[task('G1','One',1024,'Completed')];r=await post({action:'create',record:'Content:M900',title:'After G',approver:'approver@example.test',mode:'selected',prerequisites:['G1'],requestId:'g1'},'writer@example.test');const G=r.body.approval.task;
 assert.equal((await store.getApproval(G)).state,'active');await setStatus('G1','In Progress');assert.equal((await store.getApproval(G)).state,'planned','reopened prerequisite: back to waiting');

 // ---- Group completion and cascades never close an open approval ----
 await assert.rejects(engine.assertNoOpenApprovals('Content','M900'),/open approval/);

 // ---- Access: outsider, writer without publishing authority, external collaborator, reassign, cancel ----
 tasks=[task('H1','One',1024)];
 assert.equal((await post({action:'create',record:'Content:M900',title:'x',approver:'approver@example.test',mode:'immediate'},'out@example.test')).status,403,'no task edit: no request');
 assert.equal((await get('Content:M900','out@example.test')).status,403,'no record access: approvals hidden');
 r=await post({action:'create',record:'Content:M900',title:'x',approver:'out@example.test',mode:'immediate'},OWNER);assert.equal(r.status,422,'approver without access is refused with a reason');assert.match(r.body.error,/cannot open/);
 r=await post({action:'create',record:'Content:M900',title:'Publish',approver:'writer@example.test',mode:'immediate',purpose:'publishing'},OWNER);assert.equal(r.status,422,'publishing approval needs publishing authority');
 grants['ext@example.test']={expired:false,levels:{content:'edit',tasks:'edit',details:'edit'},authority:{approve:false,publish:false}};
 r=await post({action:'create',record:'Content:M900',title:'Ext asks',approver:'approver@example.test',mode:'manual',requestId:'x1'},'ext@example.test');assert.equal(r.status,200,'project collaborator with task edit can request');const X=r.body.approval.task;
 assert.equal((await post({action:'create',record:'Content:M900',title:'Ext publish',approver:'ext@example.test',mode:'immediate',purpose:'publishing'},'ext@example.test')).status,422,'requesting never grants publishing authority');
 grants['ext@example.test'].expired=true;assert.equal((await get('Content:M900','ext@example.test')).status,403,'expired collaborator: no access');grants['ext@example.test'].expired=false;
 r=await post({action:'send',task:X},'ext@example.test');assert.equal(r.body.approval.state,'active','manual: Send for approval');
 r=await post({action:'remind',task:X},'ext@example.test');assert.equal(r.status,200);assert.equal((await post({action:'remind',task:X},'ext@example.test')).status,429,'controlled reminders');
 r=await post({action:'reassign',task:X,approver:OWNER},'ext@example.test');assert.equal(r.body.approval.approverName,'Bass');
 r=await post({action:'cancel',task:X},'ext@example.test');assert.equal(r.body.approval.state,'cancelled');assert.equal(status(X),'Cancelled');
 // The Projects page alone does not open the approvals of a project outside the account's selection.
 access['scoped@example.test']={projects:'edit'};scopes['scoped@example.test']=['PRJ901'];
 assert.equal((await get('Project:PRJ900','scoped@example.test')).status,403,'a project outside the selection');
 scopes['scoped@example.test']=['PRJ900'];assert.equal((await get('Project:PRJ900','scoped@example.test')).status,200,'a selected project');
 delete scopes['scoped@example.test'];assert.equal((await get('Project:PRJ900','scoped@example.test')).status,200,'staff are unchanged');

 // ---- Nobody approves their own request: not when asking, not by moving it to themselves, not one made before this rule ----
 {tasks=[task('S1','Budget table',1024,'Completed')];const own=/own request/,ask=(more,who)=>post({action:'create',record:'Content:M900',title:'Own work',mode:'immediate',...more},who);
 r=await ask({approver:'approver@example.test',requestId:'s1'},'approver@example.test');assert.equal(r.status,422);assert.match(r.body.error,own);
 r=await ask({approver:'approver@example.test',requestId:'s2'},'writer@example.test');const S=r.body.approval.task;assert.equal(r.body.approval.state,'active');
 assert.equal((await post({action:'reassign',task:S,approver:'writer@example.test'},'writer@example.test')).status,422,'the requester cannot move it to themselves');
 assert.equal((await post({action:'reassign',task:S,approver:'writer@example.test'},'approver@example.test')).status,422,'nor can anyone hand it back to them');
 await db.prepare("UPDATE task_approvals SET approver='writer@example.test' WHERE task_id=?").bind(S).run();
 r=await post({action:'decide',task:S,decision:'approve'},'writer@example.test');assert.equal(r.status,403,'an older request is checked when it is decided');assert.match(r.body.error,own);assert.equal((await store.getApproval(S)).state,'active');
 r=await post({action:'decide',task:S,decision:'reject',reason:'Withdrawn'},'writer@example.test');assert.equal(r.status,200,'turning down your own request is fine');
 r=await ask({approver:OWNER,requestId:'s3'},'writer@example.test');const M=r.body.approval.task;
 assert.equal((await post({action:'reassign',task:M,approver:'approver@example.test'},'approver@example.test')).status,422,'someone else on the record cannot appoint themselves');
 assert.equal((await post({action:'reassign',task:M,approver:'approver@example.test'},'writer@example.test')).status,200);
 r=await post({action:'decide',task:M,decision:'approve'},'approver@example.test');assert.equal(r.body.approval.state,'approved','a colleague chosen by the requester still decides');
 r=await ask({approver:OWNER,requestId:'s4'},OWNER);assert.equal((await post({action:'decide',task:r.body.approval.task,decision:'approve'},OWNER)).status,200,'the Owner may');
 admins.add('approver@example.test');r=await ask({approver:'approver@example.test',requestId:'s5'},'approver@example.test');assert.equal(r.status,200,'and an Admin may');admins.clear();
 email='approver@example.test';r=await read(await templates.POST(req('/api/workflow-templates','POST',{action:'apply',record:'Content:M900',template:'builtin-artwork',approvers:{2:'approver@example.test'},requestId:'s6'})));assert.equal(r.status,422);assert.match(r.body.error,own);email='writer@example.test';}

 // ---- Publishing approval = Save + Approve Auto-post, per destination ----
 tasks=[task('P1','Final media',1024,'Completed')];
 r=await post({action:'create',record:'Content:M900',title:'Approve auto-post',approver:'approver@example.test',mode:'selected',prerequisites:['P1'],purpose:'publishing',destinations:['dest-ig','dest-fb'],requestId:'p1'});const P=r.body.approval.task;
 assert.equal((await post({action:'decide',task:P,decision:'approve'},'approver@example.test')).status,409,'decided through Creative, not a generic approve');
 await engine.satisfyPublishingApprovals('M900','approver@example.test','dest-ig');assert.equal((await store.getApproval(P)).state,'active','Instagram approval is not copied to Facebook');
 await engine.satisfyPublishingApprovals('M900','approver@example.test','dest-fb');a=await store.getApproval(P);assert.equal(a.state,'approved','both destinations approved: step done, no second approval');assert.equal(status(P),'Completed');
 assert.ok(!log.some(x=>/publish/i.test(x)),'approving never calls a publishing job');
 tasks=[task('Q1','Final media',1024,'Completed')];
 r=await post({action:'create',record:'Content:M900',title:'Approve all',approver:'approver@example.test',mode:'selected',prerequisites:['Q1'],purpose:'publishing',requestId:'q1'});const Q=r.body.approval.task;
 await engine.satisfyPublishingApprovals('M900',OWNER,'dest-ig');assert.equal((await store.getApproval(Q)).state,'active','"all destinations" needs every current destination');
 await engine.satisfyPublishingApprovals('M900',OWNER,'dest-fb');assert.equal((await store.getApproval(Q)).state,'approved');

 // ---- Templates: built-ins, save, apply without copying states; approvals wait for their tasks ----
 tasks=[];email=OWNER;
 r=await read(await templates.GET(req('/api/workflow-templates?record=Content:M900')));assert.ok(r.body.templates.some(t=>t.name==='Video production'));
 r=await read(await templates.POST(req('/api/workflow-templates','POST',{action:'apply',record:'Content:M900',template:'builtin-artwork',approvers:{}})));assert.equal(r.status,422,'approver must be chosen');
 r=await read(await templates.POST(req('/api/workflow-templates','POST',{action:'apply',record:'Content:M900',template:'builtin-artwork',approvers:{2:'approver@example.test'},requestId:'tpl'})));
 assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.created.length,3);
 const ap=await store.getApproval(r.body.created[2]);assert.equal(ap.state,'planned','not sent until its tasks are done');assert.deepEqual(ap.prerequisites,r.body.created.slice(0,2));
 assert.equal(tasks.find(t=>t.id===r.body.created[0]).values[col('Deadline')],'2026-12-21','relative deadline from the content date');
 tasks.find(t=>t.id===r.body.created[0]).values[col('Status')]='Completed';
 r=await read(await templates.POST(req('/api/workflow-templates','POST',{action:'save',record:'Content:M900',name:'My artwork',scope:'personal'})));assert.equal(r.status,200,JSON.stringify(r.body));
 assert.doesNotMatch(JSON.stringify(r.body.template.steps),/Completed|approved|decided/i,'no completion states or decisions in templates');
 email='writer@example.test';r=await read(await templates.POST(req('/api/workflow-templates','POST',{action:'save',record:'Content:M900',name:'Org',scope:'organization'})));assert.equal(r.status,403,'organization templates: administrators only');
 // ---- Department templates: saved by that department's head, used by its members only ----
 r=await read(await templates.POST(req('/api/workflow-templates','POST',{action:'save',record:'Content:M900',name:'Dept',scope:'department',department:'marketing'})));assert.equal(r.status,403,'a member who is not a head cannot save');
 email='approver@example.test';r=await read(await templates.POST(req('/api/workflow-templates','POST',{action:'save',record:'Content:M900',name:'Sales flow',scope:'department',department:'sales'})));assert.equal(r.status,403,'a head saves only for their own department');
 r=await read(await templates.POST(req('/api/workflow-templates','POST',{action:'save',record:'Content:M900',name:'Marketing review',scope:'department',department:'marketing'})));assert.equal(r.status,200,JSON.stringify(r.body));const deptTpl=r.body.template.id;
 r=await read(await templates.GET(req('/api/workflow-templates?record=Content:M900')));assert.deepEqual(r.body.departments,[{id:'marketing',label:'Marketing'}]);assert.ok(r.body.templates.some(x=>x.id===deptTpl&&x.scope==='department'&&x.scopeId==='marketing'));
 email='writer@example.test';r=await read(await templates.GET(req('/api/workflow-templates?record=Content:M900')));assert.ok(r.body.templates.some(x=>x.id===deptTpl),'members see it');assert.deepEqual(r.body.departments,[],'members cannot save for it');
 email=OWNER;r=await read(await templates.GET(req('/api/workflow-templates?record=Content:M900')));assert.ok(r.body.templates.some(x=>x.id===deptTpl),'administrators see every department');
 teamOf['approver@example.test']={member:[],manage:[]};email='approver@example.test';r=await read(await templates.GET(req('/api/workflow-templates?record=Content:M900')));assert.ok(!r.body.templates.some(x=>x.id===deptTpl),'leaving the department hides it');
 r=await read(await templates.POST(req('/api/workflow-templates','POST',{action:'apply',record:'Content:M900',template:deptTpl,approvers:{}})));assert.equal(r.status,404,'and it cannot be applied');
 teamOf['approver@example.test']={member:['marketing'],manage:['marketing']};email='writer@example.test';

 // ---- Readiness: approval steps are not production tasks; open blocking approvals keep content from ready ----
 const wf=load('lib/studio/workflow.ts');
 const ds=dataset();for(const row of ds.tables.Tracker.rows)row.values[col('Status')]='Completed';ds.tables.Tracker.rows[2].values[col('Status')]='Not Started';ds.tables.Tracker.rows[2].approval={state:'planned',blocking:true};
 const entry={source:'Planner',record:ds.tables.Planner.rows[0],status:'Draft'};
 const rd=wf.contentReadiness(ds,entry);assert.equal(rd.total,2,'approval not counted as production');assert.equal(rd.completed,2);assert.equal(rd.ready,false,'pending approval: not ready to publish');

 console.log('task approvals: ok');
})().catch(e=>{console.error(e);process.exit(1);});
