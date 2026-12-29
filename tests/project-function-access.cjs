// Project access: one shared Studio for project collaborators, per-function levels, delegated publishing authority,
// access duration, Manage Access, and guards against a separate simplified editor coming back. Synthetic data only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE members(id INTEGER PRIMARY KEY,email TEXT UNIQUE,role TEXT,permissions_json TEXT,added_by TEXT,created_at TEXT,updated_at TEXT)');
const stmt=(q,args=[])=>({bind(...v){return stmt(q,v)},async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}});
const db={prepare:q=>stmt(q),async batch(list){const out=[];for(const s of list)out.push(await s.run());return out;}};
let email='bass@localalike.com';const writes=[];
const H={Project:['Project ID','Project Name','Project Type','Owner','Status','Start Date','End Date','Budget (THB)','KPI / Target','Actual Result','Remarks'],Planner:['ID','Topic / Campaign','Platform','Content Type','Publish Date','Caption','Prior/Status','Preference ID','Project','Final URL','Ads Status','Boost Budget'],Tracker:['Task ID','Task Description','Deadline','Status','Assigned To','Related Record Type','Content Reference / Planner Row']};
const schema=(s,opts={})=>({headers:H[s],fields:H[s].map((name,i)=>({name,column:i+1,editable:!/^(ID|Task ID|Project ID)$/.test(name),options:opts[name]}))});
let endDate='2099-12-31';
const dataset=()=>({completedStatuses:['completed'],syncedAt:'2026-12-23T00:00:00Z',tables:{
 Project:{sheet:'Project',schema:schema('Project'),rows:[{id:'PRJ901',row:2,values:['PRJ901','Test Project','Marketing Project','Owner','Active','2026-12-01',endDate,'900000','secret-target','secret-result','']},{id:'PRJ902',row:3,values:['PRJ902','Other Private Project','Marketing Project','Owner','Active','','','1','x','y','']}]},
 Planner:{sheet:'Planner',schema:schema('Planner',{Platform:['Facebook','Instagram'],Project:['Test Project','Other Private Project']}),rows:[{id:'M901',row:2,values:['M901','Test post','Instagram','Reel','2026-12-22','cap','Draft','PRJ901','Test Project','','Planned','5000']},{id:'M902',row:3,values:['M902','Other post','Facebook','Reel','','cap','Draft','PRJ902','Other Private Project','','','']}]},
 Tracker:{sheet:'Tracker',schema:schema('Tracker',{'Assigned To':['Ext Editor','Outsider','Staff Member']}),rows:[{id:'T901',row:2,values:['T901','Shoot','','Not started','','Project','PRJ901']},{id:'T902',row:3,values:['T902','Edit reel','','Not started','','Content','M901']},{id:'T903',row:4,values:['T903','Other task','','Not started','','Project','PRJ902']}]}}});
const people=[{name:'Ext Editor',email:'ext.editor@example.test',status:'Active'},{name:'Outsider',email:'out@example.test',status:'Active'},{name:'Staff Member',email:'staff@example.test',status:'Active'}];
const call=async b=>{if(b.action==='v4.studio')return dataset();if(b.action==='v4.teamDirectory')return {people};if(['v4.writeRecord','v4.completeWorkflow'].includes(b.action)){writes.push(b);return {ok:true,id:b.id||'M999'};}if(b.action==='kpi.permissions')return {permissions:{}};if(b.action==='v3.schema')return schema(b.sheet);throw Error('Unexpected '+b.action);};
const mocks={'server-only':{},'cloudflare:workers':{env:{DB:db}},'@/app/chatgpt-auth':{getChatGPTUser:async()=>email?{email,fullName:email}:null},'@/lib/studio/server':{callStudio:call},
 '@/lib/studio/publishing/service':{assertPublishingEditable:async()=>{},assertNoPendingPublishing:async()=>{}},'@/lib/studio/plan-index':{applyPlans:async()=>{}},'@/lib/shown-error':{shown:e=>e.message},
 '@/lib/projects/store':{projectSettingsIndex:async()=>({categories:[],settings:{}})},'@/lib/ugc/content-validation':{validateContentCreators:async()=>{}},'@/lib/save-receipts':{queuedWrite:async(r,e,s,b,fn)=>fn()},'@/lib/studio/save-recovery':{studioSaveRecovery:()=>({})},'@/lib/ownership/requester':{requesterIdentity:async()=>undefined}};
const cache=new Map();function load(file){file=path.resolve(file);if(file===path.resolve('lib/studio/server.ts'))return mocks['@/lib/studio/server'];if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX});const resolve=p=>fs.existsSync(p+'.ts')?p+'.ts':fs.existsSync(p+'.tsx')?p+'.tsx':fs.existsSync(p)?p:p+'.ts';new Function('require','module','exports',js)(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(resolve(n.slice(2))):n.startsWith('.')?(n.endsWith('.mjs')?require(path.resolve(path.dirname(file),n)):load(resolve(path.resolve(path.dirname(file),n)))):require(n),mod,mod.exports);return mod.exports;}
const origin='https://office.localalike.com';
const req=(url,method='GET',body)=>new Request(origin+url,{method,headers:{origin,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
const read=async r=>({status:r.status,body:await r.json()});
const member=(e,role,data)=>sql.prepare('INSERT INTO members(email,role,permissions_json,added_by,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(e,role,JSON.stringify(data),'bass@localalike.com','x','x');
(async()=>{
 const model=load('lib/projects/function-access.ts'),store=load('lib/projects/function-access-store.ts'),studio=load('app/api/studio/route.ts'),manage=load('app/api/project-access/route.ts'),access=load('lib/access.ts'),creative=load('lib/studio/creative-access.ts');
 // ---- Model ----
 assert.equal(model.LEGACY_PRESET,'project_editor');
 for(const f of ['kpis','budget','finance'])assert.equal(model.PRESETS.project_editor.levels[f],'hide',f);
 for(const f of ['details','team','content','tasks','timeline','partners','documents'])assert.equal(model.PRESETS.project_editor.levels[f],'edit',f);
 assert.deepEqual(model.PRESETS.content_editor.authority,{approve:false,publish:false},'no publishing authority by default');
 assert.deepEqual(model.PRESETS.content_publisher.authority,{approve:true,publish:true});
 const marketing=model.PRESETS.project_marketing;
 assert.equal(model.presetFor(marketing.levels,marketing.authority),'project_marketing');
 assert.deepEqual(marketing.levels,model.PRESETS.project_editor.levels);
 assert.ok(model.authorityKeys.every(key=>marketing.authority[key]===true));
 assert.ok(Object.values(model.PRESETS).every(p=>p.label.length<=26),'short role names');
 assert.equal(model.clamp({kpis:'edit',budget:'edit',finance:'edit',history:'edit'}).kpis,'view');
 assert.match(model.effectiveExpiry('project',null,'2026-12-31')||'',/^2026-12-31/);
 assert.equal(model.effectiveExpiry('project',null,''),null,'no project end date: no expiry');
 assert.equal(model.presetFor(model.PRESETS.content_editor.levels,{approve:true,publish:false}),'custom');

 // ---- An external collaborator from before per-function access: Project Editor, the shared Studio for one project ----
 member('ext.editor@example.test','custom',{'marketing.content_studio':'none','marketing.tasks':'none','marketing.projects':'none',overview:'read',__projectIds:[],__directProjects:['PRJ901']});
 member('lead@example.test','custom',{'marketing.projects':'edit',__projectIds:['PRJ901'],__projectOwners:['PRJ901'],__projectFinanceRead:['PRJ901']});
 email='ext.editor@example.test';
 let r=await read(await studio.GET(req('/api/studio?project=PRJ901&kind=Projects&workspace=Projects')));
 assert.equal(r.status,200,JSON.stringify(r.body));
 assert.deepEqual(r.body.tables.Planner.rows.map(x=>x.id),['M901']);assert.deepEqual(r.body.tables.Tracker.rows.map(x=>x.id).sort(),['T901','T902']);
 assert.doesNotMatch(JSON.stringify(r.body.tables),/secret-|900000|PRJ902|M902|T903|Other Private|5000/,'no money, results or other projects, not even in dropdowns');
 assert.equal(r.body.permissions.Planner.edit,true);assert.equal(r.body.permissions.Tracker.edit,true);assert.equal(r.body.projectGrant.preset,'project_editor');
 const field=(s,n)=>r.body.tables[s].schema.fields.find(f=>f.name===n);
 assert.equal(field('Planner','Publish Date').editable,true,'scheduling is editable');assert.equal(field('Planner','Boost Budget').editable,false);assert.equal(field('Planner','Ads Status').editable,true,'Ads Status metadata stays editable');
 assert.deepEqual(field('Planner','Project').options,['Test Project']);assert.deepEqual(field('Tracker','Assigned To').options,['Ext Editor'],'assignees: project collaborators only');
 assert.equal(field('Project','Budget (THB)').editable,false);
 assert.equal((await studio.GET(req('/api/studio?project=PRJ902&kind=Projects'))).status,403,'no other project by URL');
 assert.equal((await studio.GET(req('/api/studio?project=PRJ901&mode=create&source=Project'))).status,403);
 r=await read(await studio.GET(req('/api/studio?mode=team')));assert.deepEqual(r.body.team.map(p=>p.name),['Ext Editor']);

 // Create through the same Studio save path; the server ties it to the project.
 r=await read(await studio.POST(req('/api/studio','POST',{sheet:'Planner',changes:{'Topic / Campaign':'TEST ONLY reel','Project':'Test Project','Platform':'Instagram','Publish Date':'2026-12-22'},requestId:'r1'})));
 assert.equal(r.status,200,JSON.stringify(r.body));let w=writes.pop();assert.equal(w.action,'v4.writeRecord');assert.equal(w.id,undefined);assert.equal(w.changes['Preference ID'],'PRJ901');assert.equal(w.changes.Project,'Test Project');
 // Project left on "Select…": someone in one project creates in that project (it used to fall through to page permissions and be refused).
 r=await read(await studio.POST(req('/api/studio','POST',{sheet:'Planner',changes:{'Topic / Campaign':'TEST ONLY no project chosen','Platform':'Facebook'},requestId:'r1b'})));
 assert.equal(r.status,200,JSON.stringify(r.body));w=writes.pop();assert.equal(w.changes['Preference ID'],'PRJ901');assert.equal(w.changes.Project,'Test Project');
 assert.match(fs.readFileSync('app/studio/record-editor.tsx','utf8'),/field\.name==='Project'&&\(data as \{projectGrant\?:unknown\}\)\.projectGrant/,'the project page pre-fills its project on new content');
 for(const b of [{sheet:'Planner',changes:{'Topic / Campaign':'x','Preference ID':'PRJ902'}},{sheet:'Planner',changes:{'Topic / Campaign':'x','Project':'Other Private Project'}},{sheet:'Planner',id:'M902',changes:{Caption:'x'}},{sheet:'Planner',id:'M901',changes:{'Preference ID':'PRJ902'}},{sheet:'Planner',id:'M901',changes:{'Boost Budget':'1'}},{sheet:'Planner',id:'M901',changes:{'Prior/Status':'Posted'}},{sheet:'Planner',id:'M901',changes:{Caption:'=HYPERLINK("x")'}},{sheet:'Project',changes:{'Project Name':'New'}},{sheet:'Project',id:'PRJ901',changes:{'Budget (THB)':'1'}},{sheet:'Project',id:'PRJ901',changes:{'Project Type':'Join Tour'}},{sheet:'Tracker',changes:{'Task Description':'x','Related Record Type':'Content','Content Reference / Planner Row':'M902'}},{sheet:'Tracker',changes:{'Task Description':'x','Related Record Type':'Project','Content Reference / Planner Row':'PRJ901','Assigned To':'Outsider'}},{sheet:'Tracker',id:'T903',changes:{Status:'Done'}}])
  assert.equal((await studio.POST(req('/api/studio','POST',b))).status,403,JSON.stringify(b));
 assert.equal(writes.length,0);
 assert.equal((await studio.POST(req('/api/studio','POST',{sheet:'Planner',id:'M901',changes:{'Publish Date':'2026-12-23',Caption:'new caption'},expectedValues:{'Publish Date':'2026-12-22',Caption:'cap'}}))).status,200,'reschedule');writes.pop();
 assert.equal((await studio.POST(req('/api/studio','POST',{sheet:'Tracker',changes:{'Task Description':'Edit','Related Record Type':'Content','Content Reference / Planner Row':'M901','Assigned To':'Ext Editor'}}))).status,200,'linked production task');writes.pop();
 assert.equal((await studio.POST(req('/api/studio','POST',{sheet:'Project',id:'PRJ901',changes:{Remarks:'Synthetic'}}))).status,200);writes.pop();

 // Media, destinations and scheduling share one access check; approval and publishing need delegated authority.
 let a=await creative.studioAssetAccessFor('M901','ext.editor@example.test',true,true);
 assert.equal(a.writable,true);assert.equal(a.canApprove,false);assert.equal(a.canPublish,false);
 await assert.rejects(()=>creative.studioAssetAccessFor('M901','ext.editor@example.test',true,false));
 await assert.rejects(()=>creative.studioAssetAccessFor('M902','ext.editor@example.test',false,true));

 // ---- Manage Access: owner and administrators only ----
 for(const who of ['ext.editor@example.test','lead@example.test',null]){email=who;assert.equal((await manage.GET(req('/api/project-access?project=PRJ901'))).status,who?403:401,String(who));}
 email='bass@localalike.com';
 r=await read(await manage.GET(req('/api/project-access?project=PRJ901')));assert.equal(r.status,200,JSON.stringify(r.body));
 const ext=r.body.collaborators.find(c=>c.email==='ext.editor@example.test');assert.equal(ext.preset,'project_editor');assert.equal(ext.internal,false);
 assert.equal(r.body.collaborators.find(c=>c.email==='lead@example.test').editable,false,'project owner is inherited');
 assert.ok(r.body.presets.some(p=>p.id==='content_publisher'));
 assert.ok((await manage.PUT(req('/api/project-access?project=PRJ901','PUT',{changes:[{email:'lead@example.test',levels:model.PRESETS.viewer.levels}]}))).status>=400,'stronger access is never overwritten');
 assert.ok((await manage.PUT(req('/api/project-access?project=PRJ901','PUT',{changes:[{email:'bass@localalike.com',levels:model.PRESETS.viewer.levels}]}))).status>=400);
 assert.equal((await manage.PUT(new Request(origin+'/api/project-access?project=PRJ901',{method:'PUT',headers:{origin:'https://evil.test'},body:'{}'}))).status,403);
 // Proposed access is calculated, never saved.
 r=await read(await manage.POST(req('/api/project-access?project=PRJ901','POST',{levels:model.PRESETS.viewer.levels,duration:'none'})));
 assert.equal(r.status,200,JSON.stringify(r.body));assert.deepEqual(r.body.access.canEdit,[]);assert.ok(r.body.access.restricted.includes('KPIs'));
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM project_function_access").get().n,0);
 // Delegate publishing for this project only.
 r=await read(await manage.PUT(req('/api/project-access?project=PRJ901','PUT',{changes:[{email:'ext.editor@example.test',levels:model.PRESETS.content_publisher.levels,authority:{approve:true,publish:true},duration:'project',expectedRevision:null},{email:'new.person@example.test',levels:model.PRESETS.content_editor.levels,duration:'date',expiresAt:'2099-01-31'}]})));
 assert.equal(r.status,200,JSON.stringify(r.body));
 assert.equal(r.body.verified.find(v=>v.email==='ext.editor@example.test').access.authority.length,8,'saved access is read back');
 assert.equal((await manage.PUT(req('/api/project-access?project=PRJ901','PUT',{changes:[{email:'ext.editor@example.test',levels:model.PRESETS.viewer.levels,expectedRevision:null}]}))).status,409,'conflicting edits are detected');
 const added=JSON.parse(sql.prepare('SELECT permissions_json AS p FROM members WHERE email=?').get('new.person@example.test').p);
 assert.deepEqual(added.__directProjects,['PRJ901']);assert.ok(Object.entries(added).every(([k,v])=>k.startsWith('__')||v==='none'||k==='overview'),'no company-wide access');
 r=await read(await manage.GET(req('/api/project-access?project=PRJ901')));
 assert.ok(r.body.history.some(h=>h.email==='ext.editor@example.test'&&/Approve/.test(h.summary)),JSON.stringify(r.body.history));
 r=await read(await manage.GET(req('/api/project-access?project=PRJ901&preview=ext.editor%40example.test')));assert.equal(r.body.access.preset,'content_publisher');assert.equal(r.body.access.counts.content,1);
 email='ext.editor@example.test';
 a=await creative.studioAssetAccessFor('M901','ext.editor@example.test',true,true);assert.equal(a.canApprove,true);assert.equal(a.canPublish,true);
 assert.ok(await creative.studioAssetAccessFor('M901','ext.editor@example.test',true,false),'delegated publisher may run background publishing');
 await assert.rejects(()=>creative.studioAssetAccessFor('M902','ext.editor@example.test',true,true),undefined,'authority stays in its project');
 assert.equal((await studio.POST(req('/api/studio','POST',{sheet:'Planner',id:'M901',changes:{'Prior/Status':'Posted'}}))).status,200,'publisher may mark posted');writes.pop();
 r=await read(await studio.GET(req('/api/studio?project=PRJ901&kind=Projects')));assert.equal(r.body.permissions.Project.edit,false,'Content Editor views project details');

 // ---- Duration: until project ends follows the project end date; revocation is immediate ----
 endDate='2020-01-01';store.forgetProjectEnds();access.forgetMember?.('ext.editor@example.test');
 assert.equal((await studio.GET(req('/api/studio?project=PRJ901&kind=Projects'))).status,403,'project ended');
 endDate='2099-12-31';store.forgetProjectEnds();access.forgetMember?.('ext.editor@example.test');
 assert.equal((await studio.GET(req('/api/studio?project=PRJ901&kind=Projects'))).status,200,'end date moved later: access returns');
 email='bass@localalike.com';
 assert.equal((await manage.PUT(req('/api/project-access?project=PRJ901','PUT',{changes:[{email:'new.person@example.test',levels:model.PRESETS.viewer.levels,duration:'date',expiresAt:'2000-01-01'}]}))).status,400,'no past end date');
 r=await read(await manage.GET(req('/api/project-access?project=PRJ901')));const rev=r.body.collaborators.find(c=>c.email==='ext.editor@example.test').revision;
 assert.equal((await manage.PUT(req('/api/project-access?project=PRJ901','PUT',{changes:[{email:'ext.editor@example.test',levels:null,expectedRevision:rev}]}))).status,200);
 email='ext.editor@example.test';assert.equal((await studio.GET(req('/api/studio?project=PRJ901&kind=Projects'))).status,403,'revoked immediately');
 await assert.rejects(()=>creative.studioAssetAccessFor('M901','ext.editor@example.test',false,true));

 // ---- KPIs and money stay closed to a grant without them ----
 email='new.person@example.test';
 const team=load('lib/studio/project-team-access.ts');
 await assert.rejects(()=>team.projectTeamAccess(req('/api/projects/finance?project=PRJ901&kind=Projects')),/Restricted/);
 email='bass@localalike.com';r=await read(await manage.GET(req('/api/project-access?project=PRJ901')));
 await manage.PUT(req('/api/project-access?project=PRJ901','PUT',{changes:[{email:'new.person@example.test',levels:model.PRESETS.finance_reviewer.levels,duration:'none',expectedRevision:r.body.collaborators.find(c=>c.email==='new.person@example.test').revision}]}));
 email='new.person@example.test';assert.ok(await team.projectTeamAccess(req('/api/projects/finance?project=PRJ901&kind=Projects')),'Finance & KPI Reviewer reaches the finance panel');

 // ---- One editor: guards against a separate simplified project editor returning ----
 const page=fs.readFileSync('app/studio/project/page.tsx','utf8'),studioPage=fs.readFileSync('app/studio/studio-page.tsx','utf8');
 assert.match(page,/<StudioPage[^>]*projectMember/);assert.doesNotMatch(page,/RecordEditor|RecordPopup|FieldControl|project-create|\/api\/project-editor|adapt\(/);
 for(const gone of ['app/api/project-editor/route.ts','app/studio/project/project-create.tsx','lib/projects/editor-policy.ts'])assert.ok(!fs.existsSync(gone),gone+' must not come back');
 assert.match(studioPage,/const member=!!projectMember/);assert.match(studioPage,/!member\|\|creationTarget\(type\)\.source!=='Project'/,'collaborators are never offered a new project');
 assert.match(fs.readFileSync('app/studio/record-type-choices.tsx','utf8'),/defaults\['Preference ID'\]=parent\.record\.id/,'new content is tied to the open project');
 assert.match(fs.readFileSync('app/studio/record-editor.tsx','utf8'),/filter\(tab=>grantTab\(data,tab\)\)/);
 const ma=fs.readFileSync('app/studio/manage-access.tsx','utf8');assert.match(ma,/from '\.\/record-popup'/,'Manage Access uses the shared popup');assert.match(ma,/Access history/);assert.match(ma,/Review changes/);
 console.log('PASS project access: shared Studio data and saves for one project, create/schedule/reschedule/tasks through /api/studio, cross-project and sensitive fields refused, publishing only with delegated authority in its project, Manage Access owner-only with presets, proposed/saved previews, conflicts, history and read-back, duration follows project end, revocation immediate, finance closed, no separate editor.');
})().catch(e=>{console.error(e);process.exit(1);});
