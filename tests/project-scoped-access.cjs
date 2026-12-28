const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE members(id INTEGER PRIMARY KEY,email TEXT UNIQUE,role TEXT,permissions_json TEXT,added_by TEXT,created_at TEXT,updated_at TEXT)');
const db={prepare(q){let args=[];return {bind(...v){args=v;return this},async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}}},async batch(list){const out=[];for(const s of list)out.push(await s.run());return out;}};
let email='bass@localalike.com',writes=0;const grants=[];
const headers=['Project ID','Project Name','Project Type','Owner','Status','Start Date','End Date'];
const dataset={completedStatuses:["completed"],tables:{Project:{sheet:'Project',schema:{headers,fields:headers.map(name=>({name,editable:true}))},rows:[{id:'PRJ009',row:2,values:['PRJ009','CPOT','Marketing Project','Bass','Active','','']},{id:'PRJ010',row:3,values:['PRJ010','Private other project','Marketing Project','Bass','Active','','']}]}}};
const mocks={'@/lib/projects/store':{projectSettingsIndex:async()=>({categories:[{id:'marketing'},{id:'government-funded'}],settings:{PRJ009:{categoryId:'marketing'},PRJ010:{categoryId:'government-funded',department:'Project'}}})},'server-only':{},'cloudflare:workers':{env:{DB:db}},'@/app/chatgpt-auth':{getChatGPTUser:async()=>email?{email}:null},'@/lib/studio/server':{callStudio:async b=>{if(b.action==='v4.studio')return structuredClone(dataset);if(b.action==='v4.teamDirectory')return {people:[]};if(b.action==='v4.ensureTeamMember'){assert.equal(b.actorEmail,email);assert.match(b.requestId,/^roles:/);return {ok:true};}if(b.action==='kpi.setAccess'){assert.equal(b.actorEmail,email);assert.match(b.requestId,/^roles:/);grants.push(b);return {ok:true};}if(b.action==='v4.writeRecord'){writes++;return {ok:true,id:b.id};}throw Error('Unexpected source action '+b.action);}},'@/lib/studio/publishing/service':{},'@/lib/ugc/content-validation':{},'@/lib/save-receipts':{queuedWrite:async(r,e,s,b,fn)=>fn()},'@/lib/studio/save-recovery':{studioSaveRecovery:()=>({})}};
const cache=new Map();function load(file){file=path.resolve(file);if(file===path.resolve('lib/studio/server.ts'))return mocks['@/lib/studio/server'];if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});new Function('require','module','exports',js)(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?(n.endsWith('.mjs')?require(path.resolve(path.dirname(file),n)):load(path.resolve(path.dirname(file),n+'.ts'))):require(n),mod,mod.exports);return mod.exports;}
(async()=>{const access=load('lib/access.ts'),policy=load('lib/project-access-policy.ts'),roles=load('app/api/roles/route.ts'),studio=load('app/api/studio/route.ts');
const origin='https://planner.localalike.com',post=(url,b,o=origin)=>new Request(origin+url,{method:'POST',headers:{origin:o,'Content-Type':'application/json'},body:JSON.stringify(b)});
assert.equal((await roles.POST(post('/api/roles',{command:'syncDirectory'},'https://other.test'))).status,403);
assert.equal(policy.projectScope({}),null);assert.deepEqual(policy.projectScope({__projectIds:'PRJ009'}),[]);assert.deepEqual(policy.projectScope({__projectIds:['PRJ009','PRJ009']}),['PRJ009']);
// Project grant holders use the shared Studio routes; the old simplified /api/project-editor is gone.
const projectStudio=fs.readFileSync('app/studio/project/page.tsx','utf8');assert.ok(!fs.existsSync('app/api/project-editor/route.ts'),'no separate project editor API');
assert.match(projectStudio,/<StudioPage[^>]*projectMember/);
assert.doesNotMatch(projectStudio,/RecordPopup|RecordEditor|project-create|api\/project-editor/);
assert.ok(!fs.existsSync('app/studio/project/project-create.tsx'),'no simplified create form');
assert.match(fs.readFileSync('app/project-editor/page.tsx','utf8'),/redirect\(/);
assert.match(fs.readFileSync('app/page.tsx','utf8'),/studio\/project\?project=/);
const limited={role:'custom',email:'ops@example.test',directProject:'PRJ009'};
const editUrl='/api/studio?project=PRJ009&kind=Projects';
const read=async path=>studio.GET(new Request(origin+path));
const editBody={sheet:'Project',id:'PRJ009',changes:{'Project Name':'New'},expectedValues:{'Project Name':'CPOT'}};
const saved=await roles.POST(post('/api/roles',limited));
assert.equal(saved.status,200);assert.equal(grants.length,0);
email=limited.email;
assert.deepEqual(policy.editorSections(await access.directProjects(email),'PRJ009'),{edit:true,kpis:false,budget:false});
assert.equal(policy.conflictingEditorRights({'finance.budgets':'read'}),true);
assert.equal((await access.pageAccess(email,'finance.budgets')).view,false);
headers.push('Budget (THB)','KPI / Target','Actual Result');
dataset.tables.Project.rows[0].values.push('secret-cost','secret-target','secret-result');
const visible=await read(editUrl);assert.equal(visible.status,200);
assert.doesNotMatch(await visible.text(),/secret-|PRJ010|Private other/);
assert.equal((await read(editUrl.replace('009','010'))).status,403);
assert.equal((await studio.POST(post('/api/studio',editBody))).status,200);
for(const key of ['Budget (THB)','KPI / Target','Actual Result','Project ID','Project Type']){
 assert.equal((await studio.POST(post('/api/studio',{...editBody,changes:{[key]:'1'}}))).status,403,key);
}
assert.equal((await studio.POST(post('/api/studio',{...editBody,id:'PRJ010'}))).status,403);
assert.equal((await studio.POST(post('/api/studio',{sheet:'Project',changes:{'Project Name':'New project'}}))).status,403,'grants never create projects');
assert.equal((await roles.POST(post('/api/roles',limited))).status,403);
const restrictedTeam=load('lib/studio/project-team-access.ts');
await assert.rejects(()=>restrictedTeam.projectTeamAccess(new Request(origin+'/api/projects/finance?project=PRJ009&kind=Projects')),/Restricted/);
assert.equal((await restrictedTeam.projectTeamAccess(new Request(origin+'/api/studio/project-team?project=PRJ009&kind=Projects'))).permission.edit,true);
for(const n of ['kpi/calculate','kpi/server-calculate','kpi/meta-refresh','kpi/meta-state','secure-value','kpi/model','company/store','company/project-finance-store','projects/finance-model','projects/expense-detail'])mocks['@/lib/'+n]={};
mocks['@/lib/website/sales-work']={salesWork:async()=>[],salesSourceExists:async()=>false,salesCustomers:async()=>[]};mocks['@/lib/website/delivery']={paidReceipts:async()=>[]};
const kpiRoute=load('app/api/kpi/route.ts'),financeRoute=load('app/api/projects/finance/route.ts');
for(const [api,path] of [[kpiRoute,'/api/kpi?project=PRJ009'],[financeRoute,'/api/projects/finance?project=PRJ009&kind=Projects']]){
 assert.equal((await api.GET(new Request(origin+path))).status,403);
 assert.equal((await (api.POST||api.PUT)(post(path,{}))).status,403);
}
assert.equal(writes,1);writes=0;
email='bass@localalike.com';assert.equal((await roles.POST(post('/api/roles',{...limited,removeDirect:true}))).status,200);
email=limited.email;assert.equal((await read(editUrl)).status,403);
email='bass@localalike.com';sql.prepare('DELETE FROM members WHERE email=?').run(limited.email);
const grant={actorEmail:'forged@example.test',email:'test-project@example.test',name:'TEST ONLY',role:'admin',enabled:true,permissions:{'marketing.projects':'edit'},projectIds:['PRJ009']};
assert.equal((await roles.POST(post('/api/roles',grant,'https://other.test'))).status,403);
assert.equal((await roles.POST(post('/api/roles',{...grant,projectIds:['PRJ999']}))).status,400);
assert.equal((await roles.POST(post('/api/roles',grant))).status,200);assert.equal(grants.length,1);assert.equal(grants[0].projectId,'PRJ009');assert.equal(grants[0].role,'editor');
email=grant.email;assert.deepEqual(await access.getProjectScope(email),['PRJ009']);assert.equal(await access.getRole(email),'custom');const p=await access.getPermissions(email);assert.equal(p['marketing.projects'],'edit');assert.ok(Object.entries(p).every(([k,v])=>k==='marketing.projects'||v==='none'),'even broad role cannot escape selected project permissions');
let result=await studio.GET(new Request(origin+'/api/studio?mode=projects'));assert.equal(result.status,200);assert.deepEqual((await result.json()).tables.Project.rows.map(r=>r.id),['PRJ009']);
result=await studio.GET(new Request(origin+'/api/studio'));assert.equal(result.status,200);assert.deepEqual((await result.json()).tables.Project.rows.map(r=>r.id),['PRJ009']);
assert.equal((await studio.GET(new Request(origin+'/api/studio?project=PRJ010'))).status,404);
assert.equal((await studio.GET(new Request(origin+'/api/studio?mode=create&source=Project'))).status,403);
for(const b of [{sheet:'Project',id:'PRJ010',changes:{Status:'Active'}},{sheet:'Project',changes:{'Project Name':'Escape'}},{sheet:'Planner',id:'M001',changes:{'Topic / Campaign':'Escape'}},{sheet:'Project',id:'PRJ009',changes:{'Project Type':'Join Tour'}}])assert.equal((await studio.POST(post('/api/studio',b))).status,403);
assert.equal(writes,0);assert.equal((await studio.POST(post('/api/studio',{sheet:'Project',id:'PRJ009',changes:{Remarks:'Synthetic source update'}}))).status,200);assert.equal(writes,1);
assert.equal((await roles.POST(post('/api/roles',{...grant,email:'other@example.test'}))).status,403);
const team=load('lib/studio/project-team-access.ts');await assert.rejects(()=>team.projectTeamAccess(new Request(origin+'/api/studio/project-team?project=PRJ010&kind=Projects')),/not assigned/);
// KPI context must reject other projects and share-token escapes before contacting the provider.
for(const n of ['server-calculate','meta-refresh','meta-state'])mocks['@/lib/kpi/'+n]={};mocks['@/lib/secure-value']={};
const kpi=load('app/api/kpi/route.ts');for(const suffix of ['?project=PRJ010','', '?project=PRJ009&share='+'a'.repeat(64)])assert.equal((await kpi.GET(new Request(origin+'/api/kpi'+suffix))).status,403);
const legacy=load('app/api/marketing-operations/route.ts');assert.equal((await legacy.GET(new Request(origin+'/api/marketing-operations?module=projects'))).status,403);assert.equal((await legacy.POST(post('/api/marketing-operations?module=projects',{id:'PRJ010',changes:{Status:'Active'}}))).status,403);
// The Projects page a selected-project account keeps does not open approvals, staff identities or photos outside its projects.
const approvalAccess=load('lib/approvals/access.ts');
assert.equal((await approvalAccess.recordAccess(email,dataset,'Project','PRJ010')).view,false,'approvals of a project outside the selection stay closed');
assert.deepEqual(await approvalAccess.recordAccess(email,dataset,'Project','PRJ009'),{view:true,manage:false,project:'PRJ009',scoped:false},'the selected project reads as before');
{const peopleStore=load('lib/people/store.ts'),insight=load('app/api/people/insight/route.ts'),photo=load('app/api/people/photo/route.ts');
 await peopleStore.ensureProfiles([email,'colleague@example.test'],'bass@localalike.com');const profiles=await peopleStore.allProfiles(),own=profiles.get(email).id,other=profiles.get('colleague@example.test').id;
 for(const id of [own,other])sql.prepare('INSERT INTO people_photos(person_id,mime,data,updated_at) VALUES(?,?,?,?)').run(id,'image/png','AAAA','2026-12-29');
 const identities=async()=>(await (await insight.GET(new Request(origin+'/api/people/insight?view=identities'))).json()).people.map(p=>p.email).sort();
 assert.deepEqual(await identities(),[email],'a selected-project account gets its own identity only');
 assert.equal((await photo.GET(new Request(origin+'/api/people/photo?id='+own))).status,200);assert.equal((await photo.GET(new Request(origin+'/api/people/photo?id='+other))).status,404,'and its own photo only');
 const scopedEmail=email;email='bass@localalike.com';assert.deepEqual(await identities(),['colleague@example.test',scopedEmail].sort(),'staff still get everyone');assert.equal((await photo.GET(new Request(origin+'/api/people/photo?id='+other))).status,200);email=scopedEmail;}
email='bass@localalike.com';assert.equal(await access.getProjectScope(email),null);result=await studio.GET(new Request(origin+'/api/studio?mode=projects'));assert.equal((await result.json()).tables.Project.rows.length,2);
assert.equal((await roles.POST(post('/api/roles',{command:'syncDirectory'}))).status,200);
assert.equal((await roles.POST(post('/api/roles',{email:'synthetic-team@example.test',name:'Synthetic teammate',role:'custom',permissions:{'marketing.tasks':'read'}}))).status,200);
// Organisation-wide project access is a separate explicit grant, never inherited by Marketing roles.
for(const role of ['marketing_head','marketing_internal','project_head','project_staff'])assert.equal(load('lib/page-permissions.ts').permissionsFor(role)['workspace.projects'],'none');
sql.prepare('INSERT INTO members(email,role,permissions_json) VALUES(?,?,?)').run('org-project@example.test','custom',JSON.stringify({'workspace.projects':'read'}));email='org-project@example.test';
assert.equal((await access.pageAccess(email,'marketing.projects')).view,false);result=await studio.GET(new Request(origin+'/api/studio?mode=projects'));assert.equal(result.status,200);assert.equal((await result.json()).tables.Project.rows.length,2);
assert.equal((await studio.POST(post('/api/studio',{sheet:'Project',id:'PRJ009',changes:{Remarks:'Denied read-only'}}))).status,403);
const orgTeam=await team.projectTeamAccess(new Request(origin+'/api/studio/project-team?project=PRJ009&kind=Projects'));assert.equal(orgTeam.permission.view,true);assert.equal(orgTeam.permission.edit,false);
sql.prepare('UPDATE members SET permissions_json=? WHERE email=?').run(JSON.stringify({'workspace.projects':'edit'}),email);access.forgetMember(email);assert.equal((await studio.POST(post('/api/studio',{sheet:'Project',id:'PRJ009',changes:{Remarks:'Explicit organization grant'}}))).status,200);
console.log('PASS selected-project grants persist in SQLite; CPOT-only reads/writes; cross-project URL, payload, creation, role escalation, KPI/share escape and team access denied; owner access preserved.');

const {inProjectTeams}=load('lib/projects/department.ts');
assert.equal(inProjectTeams({categoryId:'marketing',department:'Project'}),false);
assert.equal(inProjectTeams({categoryId:'government-funded',department:'Sales'}),false);
assert.equal(inProjectTeams({categoryId:'corporate-csr',department:''}),true);
assert.equal(inProjectTeams({categoryId:'',department:'Project'}),false);
assert.equal(inProjectTeams({categoryId:'other',department:'Project'}),true);
email='bass@localalike.com';
for(const query of ['mode=projects','workspace=Projects']){
 const response=await studio.GET(new Request(origin+'/api/studio?department=Project&'+query));
 assert.equal(response.status,200,await response.clone().text());
 const payload=await response.json();
 assert.deepEqual(payload.tables.Project.rows.map(r=>r.id),['PRJ010']);
 assert.deepEqual(payload.projectCategories.map(c=>c.id),['government-funded']);
}
assert.equal((await studio.GET(new Request(origin+'/api/studio?department=Project&project=PRJ009&kind=Projects'))).status,404);
email='org-project@example.test';assert.equal((await approvalAccess.recordAccess(email,dataset,'Project','PRJ010')).view,true,'staff without a project selection are unchanged');
// The older database pages share the Project sheet: each serves and saves only the project types its page, and the person, holds.
{const server=mocks['@/lib/studio/server'],base=server.callStudio,H=['Project ID','Project Name','Project Type'],saved=[];
 const sheetRows=[['PRJ101','Campaign','Marketing Project'],['PRJ102','Tour','Join Tour'],['PRJ103','Fair','Trade Fair'],['PRJ104','Partner','Long-Term Partnership']].map((values,i)=>({row:i+2,id:values[0],values}));
 server.callStudio=async b=>{
  if(b.action==='v3.readRecords'){assert.equal(b.sheet,'Project');let rows=sheetRows;for(const [k,v] of Object.entries(b.filters||{}))rows=rows.filter(r=>r.values[H.indexOf(k)].toLowerCase()===String(v).toLowerCase());return {ok:true,headers:H,schema:{headers:H},rows:rows.slice(b.offset,b.offset+b.limit),total:rows.length,hasMore:b.offset+b.limit<rows.length};}
  if(b.action==='v3.writeRecord'){saved.push(b);return {ok:true,id:b.id};}
  return base(b);};
 const ops=load('app/api/marketing-operations/route.ts'),save=(module,b)=>ops.POST(post('/api/marketing-operations?module='+module,b));
 const ids=async q=>{const r=await ops.GET(new Request(origin+'/api/marketing-operations?'+q));assert.equal(r.status,200,await r.clone().text());return (await r.json()).rows.map(x=>x.id);};
 const member=(e,p)=>{sql.prepare('INSERT INTO members(email,role,permissions_json) VALUES(?,?,?)').run(e,'custom',JSON.stringify(p));email=e;};
 email='bass@localalike.com';assert.deepEqual(await ids('module=projects'),['PRJ101','PRJ102','PRJ103','PRJ104'],'someone who holds every page sees what they saw before');
 member('projects-only@example.test',{'marketing.projects':'edit'});
 assert.deepEqual(await ids('module=projects'),['PRJ101','PRJ104'],'Join Tour and Exhibition rows need their own page');
 assert.deepEqual(await ids('module=projects&limit=1&offset=1'),['PRJ104'],'paging counts only the rows that are served');
 assert.equal((await ops.GET(new Request(origin+'/api/marketing-operations?module=joinTours'))).status,403);
 for(const b of [{row:3,id:'PRJ102',changes:{'Project Name':'x'}},{id:'PRJ103',changes:{'Project Name':'x'}},{row:2,id:'PRJ101',changes:{'Project Type':'Join Tour'}},{row:2,id:'PRJ101',changes:{' project  TYPE':'Trade Fair'}},{changes:{'Project Name':'New','Project Type':'Join Tour'}}])assert.equal((await save('projects',b)).status,403,JSON.stringify(b));
 assert.equal((await save('projects',{row:9,changes:{'Project Name':'x'}})).status,404);assert.equal(saved.length,0);
 assert.equal((await save('projects',{row:2,changes:{'Project Name':'Campaign 2'}})).status,200);assert.equal(saved.at(-1).expectedId,'PRJ101','the save is pinned to the record that was checked');
 assert.equal((await save('projects',{changes:{'Project Name':'New campaign','Project Type':'Marketing Project'}})).status,200);
 member('tours-only@example.test',{'marketing.join_tour':'edit'});
 assert.deepEqual(await ids('module=joinTours'),['PRJ102']);assert.equal((await ops.GET(new Request(origin+'/api/marketing-operations?module=projects'))).status,403);
 const before=saved.length;
 for(const b of [{row:2,id:'PRJ101',changes:{Status:'x'}},{id:'PRJ101',changes:{Status:'x'}},{row:5,changes:{Status:'x'}},{row:3,id:'PRJ102',changes:{'Project Type':'Marketing Project'}}])assert.equal((await save('joinTours',b)).status,403,JSON.stringify(b));
 assert.equal(saved.length,before,'a Join Tours editor cannot change other projects, or turn a tour into one');
 assert.equal((await save('joinTours',{row:3,id:'PRJ102',changes:{'Project Name':'Tour 2'}})).status,200);
 assert.equal((await save('joinTours',{changes:{'Project Name':'New tour'}})).status,200);assert.equal(saved.at(-1).changes['Project Type'],'Join Tour');
 member('projects-and-tours@example.test',{'marketing.projects':'edit','marketing.join_tour':'read'});
 assert.deepEqual(await ids('module=projects'),['PRJ101','PRJ102','PRJ104'],'Join Tour rows show on Projects for someone who also holds Join Tours');
 assert.equal((await save('projects',{row:3,id:'PRJ102',changes:{'Project Name':'x'}})).status,403,'but are changed only with Join Tours edit');
 server.callStudio=base;email='bass@localalike.com';}
})().catch(e=>{console.error(e);process.exitCode=1});
