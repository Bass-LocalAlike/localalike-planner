// Access decisions for the older Marketing database pages, shared project categories, project grants and creator reporting links.
// Synthetic example.test data only: every source, permission and database call is a local stand-in.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
let email='staff@example.test',scope=null,role='custom',pages={};
const calls=[],evaluated=[];let source=async()=>{throw Error('no source');};
const catalogWrites=[];
const fullCatalog={revision:4,categories:[{id:'marketing',name:'Marketing Project',archived:false,order:0},{id:'old',name:'Retired',archived:true,order:1},{id:'sub',name:'Sub',archived:false,order:2,parent:'marketing',department:'Marketing',icon:'flag'}],receipts:[{requestId:'r1',fingerprint:'f',actor:'someone@example.test'}]};
const mocks={
 'server-only':{},
 '@/app/chatgpt-auth':{getChatGPTUser:async()=>email?{email,fullName:'Synthetic Person',displayName:'Synthetic'}:null},
 '@/lib/access':{pageAccess:async(_e,key)=>({view:['read','edit'].includes(pages[key]),edit:pages[key]==='edit'}),getProjectScope:async()=>scope,getRole:async()=>role,canManageRoles:r=>r==='admin'||r==='owner',directProjects:async()=>[]},
 '@/lib/studio/server':{callStudio:async(body,...rest)=>{calls.push(body);return source(body,...rest);}},
 '@/lib/save-receipts':{queuedWrite:async(_r,_e,_s,_b,fn)=>fn()},
 '@/lib/approvals/engine':{assertNotApprovalCompletion:async b=>{if(b.sheet==='Tracker'&&b.id==='T2'&&/^(completed|done)$/i.test(String(b.changes?.Status||'').trim()))throw Object.assign(Error('This is an approval step. Use Review to approve, request changes or reject.'),{status:409});},assertNoOpenApprovals:async()=>{},evaluateAfterWrite:async b=>{evaluated.push(b);}},
 '@/lib/projects/store':{readCategoryCatalog:async()=>structuredClone(fullCatalog),writeCategoryCatalog:async change=>{catalogWrites.push(change);return {catalog:fullCatalog};}},
 '@/lib/marketing/store.mjs':{isReadAction:a=>/read|studio/i.test(a)},
 './function-access-store':{projectGrant:async()=>null,listCollaborators:async()=>({collaborators:[]})},
 '@/lib/ugc/integration-server':{integrationIndex:async()=>({})},
};
const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});new Function('require','module','exports',js)(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?(n.endsWith('.mjs')?require(path.resolve(path.dirname(file),n)):load(path.resolve(path.dirname(file),n+'.ts'))):require(n),mod,mod.exports);return mod.exports;}
const origin='https://planner.example.test',post=(url,b)=>new Request(origin+url,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(b)});
(async()=>{
 // ---- 1. Tasks saved from the database page follow the Studio task rules ------------------------------------------------
 {const H=['Task ID','Task Description','Status','Related Record Type','Content Reference / Planner Row','Workflow Stage','Sequence','Remarks'];
  const AI='[AI-WORKFORCE:v1]\n'+JSON.stringify({version:1,profile:'social',state:'working',events:[],decision:{by:'admin@example.test',result:'approved'}});
  const rows=[['T1','Write caption','In Progress','Content','M1','Production','2',''],['T2','Approve caption','Not Started','Content','M1','Approval','3',''],['T3','AI draft','In Progress','Content','M1','Production','1',AI],['','Legacy row without ID','In Progress','','','','','']].map((values,i)=>({row:i+2,id:values[0],values}));
  const writes=[];
  source=async b=>{if(b.action==='v4.studio')return {tables:{Tracker:{sheet:'Tracker',schema:{headers:H,fields:H.map((name,i)=>({name,column:i+1,editable:i>0}))},rows:structuredClone(rows)}}};if(b.action==='v3.writeRecord'||b.action==='v4.completeWorkflow'){writes.push(b);return {ok:true,id:b.id||'T99'};}throw Error('Unexpected '+b.action);};
  pages={'marketing.tasks':'edit'};scope=null;
  const ops=load('app/api/marketing-operations/route.ts'),save=b=>ops.POST(post('/api/marketing-operations?module=tasks',b));
  const refused=async(b,status,why)=>{const before=writes.length,r=await save(b);assert.equal(r.status,status,why+' '+await r.clone().text());assert.equal(writes.length,before,why+': nothing is written');return (await r.json()).error;};
  // The reported bypass: completing an approval step without its approver.
  assert.match(await refused({id:'T2',changes:{Status:'Completed'},requestId:'synthetic-request-0001'},409,'approval step by ID'),/Use Review/);
  await refused({row:3,changes:{' status ':'Done'}},409,'approval step by row and a loosely typed column name');
  // AI Workforce history and decisions in Remarks are not overwritten, cleared or forged.
  assert.match(await refused({id:'T3',changes:{Remarks:'gone'}},403,'overwrite workforce remarks'),/AI Workforce/);
  await refused({id:'T3',changes:{remarks:''}},403,'clear workforce remarks');
  await refused({id:'T1',changes:{Remarks:'[AI-WORKFORCE:v1]\n{"decision":"approved"}'}},403,'forge a workforce assignment on a task');
  await refused({changes:{'Task Description':'New',Remarks:'[AI-WORKFORCE:v1]\n{}'}},403,'forge a workforce assignment on a new task');
  // The save is pinned to the row the server found, not to an ID the caller sends.
  await refused({row:2,id:'T2',changes:{'Task Description':'x'}},409,'row and ID name different tasks');
  await refused({row:2,expectedId:'T3',changes:{'Task Description':'x'}},409,'expectedId names another task');
  await refused({id:'T404',changes:{'Task Description':'x'}},404,'unknown task');
  await refused({row:5,changes:{Status:'Completed'}},409,'a task without a permanent ID is completed in Studio');
  // Allowed: an ordinary edit, pinned and followed by the approval re-evaluation.
  evaluated.length=0;let r=await save({row:2,changes:{'Task Description':'Write the caption'}});assert.equal(r.status,200,await r.clone().text());
  assert.equal(writes.at(-1).action,'v3.writeRecord');assert.equal(writes.at(-1).expectedId,'T1');assert.equal(writes.at(-1).id,'T1');assert.deepEqual(evaluated,[{sheet:'Tracker',id:'T1'}],'approvals are re-evaluated after the save');
  // Allowed: completing an ordinary task goes through the workflow cascade with the task's place in its workflow.
  r=await save({id:'T1',changes:{Status:'Completed'},expectedValues:{Status:'In Progress'},requestId:'synthetic-request-0002'});assert.equal(r.status,200,await r.clone().text());
  const done=writes.at(-1);assert.equal(done.action,'v4.completeWorkflow');assert.equal(done.taskCompletionAllowed,true);assert.equal(done.actorEmail,email);
  assert.deepEqual(done.expectedValues,{'Related Record Type':'Content','Content Reference / Planner Row':'M1','Workflow Stage':'Production',Sequence:'2',Status:'In Progress'});
  // Allowed: other edits of an AI task (its status, or sending its remarks back unchanged), and a new plain task.
  assert.equal((await save({id:'T3',changes:{Status:'On Hold',Remarks:AI}})).status,200);assert.equal((await save({changes:{'Task Description':'New task',Remarks:'plain note'}})).status,200);assert.equal(evaluated.at(-1).id,'T99');
  // Unchanged: view-only people cannot save at all.
  pages={'marketing.tasks':'read'};assert.equal((await save({id:'T1',changes:{'Task Description':'x'}})).status,403);
  // Studio and this page share one rule set.
  const studio=fs.readFileSync('app/api/studio/route.ts','utf8'),page=fs.readFileSync('app/api/marketing-operations/route.ts','utf8');
  for(const name of ['assertApprovalGuards','completesWorkflow','workforceRemarksRefusal','afterTaskWrite']){assert.match(studio,new RegExp(name+'\\('),'Studio uses '+name);assert.match(page,new RegExp('guards\\.'+name+'\\('),'the database page uses '+name);}
  const guards=load('lib/studio/tracker-guards.ts');
  assert.equal(guards.completesWorkflow({sheet:'Tracker',id:'T1',changes:{Status:' done '}}),true);assert.equal(guards.completesWorkflow({sheet:'Tracker',changes:{Status:'Done'}}),false);assert.equal(guards.completesWorkflow({sheet:'Planner',id:'M1',changes:{'Prior/Status':'Posted'}}),true);
  assert.equal(guards.workforceRemarksRefusal('',{Status:'x'}),'');assert.equal(guards.workforceRemarksRefusal('note',{Remarks:'other note'}),'');
  console.log('PASS tasks saved from the database page: approval steps, workflow completion, AI Workforce remarks and row pinning follow Studio');
 }
 // ---- 2. Project lists: every visible row exactly once ------------------------------------------------------------------
 {const H=['Project ID','Project Name','Project Type'],all=Array.from({length:1203},(_,i)=>({row:i+2,id:'PRJ'+String(i).padStart(4,'0'),values:['PRJ'+String(i).padStart(4,'0'),'Project '+i,i%5===0?'Join Tour':'Marketing Project']}));
  // Hidden from this person: a scattering of rows, and one whole source page (500-999), dropped after the source cut each page.
  const hidden=row=>row.row%7===0||(row.row>=502&&row.row<1002);let reads=0;
  source=async b=>{if(b.action!=='v3.readRecords')throw Error('Unexpected '+b.action);reads++;let rows=all;for(const [k,v] of Object.entries(b.filters||{}))rows=rows.filter(r=>r.values[H.indexOf(k)].toLowerCase()===String(v).toLowerCase());const part=rows.slice(b.offset,b.offset+b.limit).filter(r=>!hidden(r));return {ok:true,headers:H,schema:{headers:H},rows:part,total:part.length,hasMore:b.offset+b.limit<rows.length};};
  const ops=load('app/api/marketing-operations/route.ts');
  const list=async module=>{const ids=[];let total=-1;for(let offset=0;;offset+=100){const r=await ops.GET(new Request(origin+'/api/marketing-operations?module='+module+'&limit=100&offset='+offset));assert.equal(r.status,200,await r.clone().text());const b=await r.json();total=b.total;ids.push(...b.rows.map(x=>x.id));if(!b.hasMore)break;assert.equal(b.rows.length,100,'full pages until the end');}return {ids,total};};
  pages={'marketing.projects':'edit','marketing.exhibitions':'read','marketing.join_tour':'read'};scope=null;
  const visible=all.filter(r=>!hidden(r)).map(r=>r.id);let got=await list('projects');
  assert.equal(new Set(got.ids).size,got.ids.length,'no row is repeated');assert.deepEqual(got.ids,visible,'every visible row is served, in order');assert.equal(got.total,visible.length);assert.ok(!got.ids.some(id=>hidden(all.find(r=>r.id===id))),'nothing hidden is served');
  pages={'marketing.projects':'edit'};got=await list('projects');assert.deepEqual(got.ids,all.filter(r=>!hidden(r)&&r.values[2]!=='Join Tour').map(r=>r.id),'the page-type rule still applies on top');
  pages={'marketing.join_tour':'read'};got=await list('joinTours');assert.deepEqual(got.ids,all.filter(r=>!hidden(r)&&r.values[2]==='Join Tour').map(r=>r.id),'Join Tours pages the same way');
  // A source that never ends is stopped rather than read forever.
  source=async b=>({ok:true,headers:H,rows:[{row:b.offset+2,id:'X'+b.offset,values:['X','x','Marketing Project']}],hasMore:true});reads=0;pages={'marketing.projects':'edit'};
  const endless=await ops.GET(new Request(origin+'/api/marketing-operations?module=projects'));assert.equal(endless.status,502);assert.match((await endless.json()).error,/too many project records/i);
  // The shared filter keeps the source's own total when the source already left hidden projects out, and never counts a hidden one.
  const visibility=load('lib/projects/visibility.ts'),policy={restricted:['PRJX'],scope:null,blocked:new Set(['PRJX']),names:new Set(['Hidden']),positions:new Set([9])};
  const pageOf=n=>Array.from({length:n},(_,i)=>({row:i+20,id:'P'+i,values:[]}));
  let out=visibility.visibleSourceResult({rows:pageOf(25),total:600,hasMore:true},{action:'v3.readRecords',sheet:'Project'},policy);assert.equal(out.total,600,'a page of a longer list keeps its total');assert.equal(out.hasMore,true);assert.equal(out.rows.length,25);
  out=visibility.visibleSourceResult({rows:[...pageOf(3),{row:9,id:'other',values:[]},{row:99,id:'PRJX',values:[]}],total:600},{action:'v3.readRecords',sheet:'Project'},policy);assert.deepEqual(out.rows.map(r=>r.id),['P0','P1','P2']);assert.equal(out.total,3,'a total that counted hidden rows is not passed on');
  console.log('PASS project lists: more than 500 rows are served once each, hidden rows never, and totals no longer cut the list short');
 }
 // ---- 4. Shared project categories: internal staff add; a selected-project account only picks ------------------------------
 {const api=load('app/api/projects/categories/route.ts'),put=b=>api.PUT(new Request(origin+'/api/projects/categories',{method:'PUT',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(b)}));
  const add={action:'add',id:'category-synthetic',name:'Synthetic',requestId:'synthetic-category-1',expectedRevision:4};
  pages={'marketing.projects':'edit'};scope=['PRJ009'];role='custom';
  let r=await api.GET();assert.equal(r.status,200);let b=await r.json();assert.equal(b.canAdd,false,'no add control');assert.equal(b.canManage,false);
  assert.deepEqual(b.catalog.categories.map(c=>c.id),['marketing','sub'],'current names only');assert.deepEqual(b.catalog.receipts,[],'not who changed the list');assert.ok(!JSON.stringify(b).includes('someone@example.test'));
  assert.equal((await put(add)).status,403);assert.equal((await put({action:'rename',id:'marketing',name:'x',requestId:'synthetic-category-2'})).status,403);
  role='admin';assert.equal((await put(add)).status,403,'a selected-project account is never a category admin');assert.equal((await (await api.GET()).json()).canManage,false);assert.equal(catalogWrites.length,0);
  scope=null;role='custom';r=await api.GET();b=await r.json();assert.equal(b.canAdd,true);assert.equal(b.catalog.categories.length,3,'internal staff keep the full list');assert.equal(b.catalog.receipts.length,1);
  assert.equal((await put(add)).status,200,'internal project editors still add');assert.equal(catalogWrites.length,1);assert.equal((await put({action:'rename',id:'marketing',name:'x',requestId:'synthetic-category-3'})).status,403,'renaming stays with admins');
  pages={'marketing.projects':'read'};assert.equal((await put({...add,requestId:'synthetic-category-4'})).status,403,'view-only internal staff do not add');assert.equal((await (await api.GET()).json()).canAdd,false);
  const {pickerCatalog}=load('lib/projects/category-catalog.ts');assert.deepEqual(pickerCatalog(fullCatalog,['old']).categories.map(c=>c.id),['marketing','old','sub'],'a category the project already uses still reads');
  const setup=fs.readFileSync('app/projects/project-setup.tsx','utf8'),home=fs.readFileSync('app/studio/projects-home.tsx','utf8'),settings=fs.readFileSync('app/api/studio/project-settings/route.ts','utf8');
  assert.equal((setup.match(/loaded\.canAddCategories&&<option value="__new">/g)||[]).length,2,'both "type a new category" choices are hidden without the right');assert.match(home,/rights\.canAdd&&<Button/);
  assert.match(settings,/body\.action==='catalog'&&!c\.internal\)return/);assert.match(settings,/canAddCategories:c\.internal&&c\.permission\.edit/);
  console.log('PASS shared categories: selected-project accounts pick from current names; internal editors add; admins manage');
 }
 // ---- 5. Project grants never edit budget or KPI columns ------------------------------------------------------------------
 {const g=load('lib/projects/grant-studio.ts'),fa=load('lib/projects/function-access.ts');
  const H=['Project ID','Project Name','Project Type','Owner','Status','Start Date','End Date','Objective','Budget (THB)','KPI / Target','Ads Status'];
  const full={completedStatuses:['completed'],syncedAt:'',tables:{Project:{sheet:'Project',schema:{headers:H,fields:H.map((name,i)=>({name,column:i+1,editable:true}))},rows:[{id:'PRJ009',row:2,values:['PRJ009','CPOT','Marketing Project','Bass','Active','','','Grow','50000','10 posts','On']}]}}};
  const ctx=levels=>({project:'PRJ009',grant:{levels,authority:fa.NO_AUTHORITY,preset:'custom',expiresAt:null}});
  const field=(data,name)=>data.tables.Project.schema.fields.find(f=>f.name===name),cell=(data,name)=>data.tables.Project.rows[0].values[H.indexOf(name)];
  const write=(levels,changes)=>g.checkGrantWrite(full,ctx(levels),{sheet:'Project',id:'PRJ009',changes});
  // Project Manager: edits project details, sees budget and KPIs, changes neither.
  const manager=fa.PRESETS.project_manager.levels;assert.equal(manager.details,'edit');assert.equal(manager.budget,'view');assert.equal(manager.kpis,'view');
  let data=g.grantDataset(structuredClone(full),ctx(manager));
  assert.equal(cell(data,'Budget (THB)'),'50000','Budget: View still shows the value');assert.equal(field(data,'Budget (THB)').editable,false,'and locks it');assert.equal(field(data,'KPI / Target').editable,false);
  assert.equal(field(data,'Objective').editable,true,'ordinary details stay editable');assert.equal(field(data,'Ads Status').editable,true);
  assert.throws(()=>write(manager,{'Budget (THB)':'1'}),e=>e instanceof g.GrantRefusal&&/view only/.test(e.message));assert.throws(()=>write(manager,{'KPI / Target':'1'}),g.GrantRefusal);
  assert.deepEqual(write(manager,{Objective:'New',Status:'Active'}),{Objective:'New',Status:'Active'},'an allowed write');
  // Hidden stays blank and refused, as before.
  const editor=fa.PRESETS.project_editor.levels;data=g.grantDataset(structuredClone(full),ctx(editor));assert.equal(cell(data,'Budget (THB)'),'');assert.equal(field(data,'Budget (THB)').editable,false);assert.throws(()=>write(editor,{'Budget (THB)':'1'}),/not part of your project access/);
  // Only the function's own edit level would unlock a column, and a grant can never hold it.
  assert.equal(g.lockedSensitiveField('Budget (THB)',{...manager,budget:'edit'}),false);assert.equal(g.lockedSensitiveField('KPI / Target',{...manager,kpis:'edit'}),false);
  assert.equal(fa.clamp({budget:'edit',kpis:'edit',finance:'edit'}).budget,'view');assert.equal(fa.clamp({budget:'edit',kpis:'edit'}).kpis,'view');
  console.log('PASS project grants: budget and KPI columns are read only at View, blank at Hide, and refused on save');
 }
 // ---- 6. Creator reporting link: UGC edit only ---------------------------------------------------------------------------
 {const server=load('lib/ugc/server.ts'),LINK='https://planner.example.test/ugc/report/'+'a'.repeat(64);
  const result={collaboration:{'Collaboration ID':'UGC1','Creator Reporting Link':LINK,'Reporting Access Expires':'2026-12-31','Reporting Token Reference':'HASH',Status:'Active'},history:[{'Field Changed':'Creator Reporting Link','New Value':LINK},{'Field Changed':'Status','New Value':'Active'}],records:[{'Collaboration ID':'UGC2','Creator Reporting Link':''}]};
  const viewer=server.redactUGC(structuredClone(result),false,false);
  assert.ok(!JSON.stringify(viewer).includes('/ugc/report/'),'view-only staff never receive the address');assert.equal(viewer.collaboration['Creator Reporting Link'],'');assert.equal(viewer.collaboration['Reporting Link Active'],'Yes');assert.equal(viewer.collaboration['Reporting Access Expires'],'2026-12-31','status and expiry still show');
  assert.equal(viewer.records[0]['Reporting Link Active'],'No');assert.deepEqual(viewer.history.map(h=>h['Field Changed']),['Status']);assert.ok(!JSON.stringify(viewer).includes('HASH'));
  assert.ok(!JSON.stringify(server.redactUGC(structuredClone(result),false)).includes('/ugc/report/'),'the safe side is the default');
  assert.equal(JSON.stringify(server.redactUGC({reportingLink:LINK},false,false)),'{"reportingLink":""}');
  const editor=server.redactUGC(structuredClone(result),false,true);assert.equal(editor.collaboration['Creator Reporting Link'],LINK,'people who can edit Creator partnerships keep the link');assert.equal(editor.history.length,2);assert.ok(!('Reporting Link Active' in editor.collaboration));
  mocks['@/lib/ugc/server']={...server,callUGC:async body=>body.action==='getCapabilities'?{version:'4',permissions:{staff:true,marketing:true,approve:true,finance:true,email},writeActions:[]}:structuredClone(result)};
  const api=load('app/api/ugc/route.ts'),read=async()=>{const r=await api.GET(new Request(origin+'/api/ugc?action=getCollaboration&collaborationId=UGC1'));assert.equal(r.status,200,await r.clone().text());return r.json();};
  pages={'marketing.ugc':'read'};let body=await read();assert.ok(!JSON.stringify(body).includes('/ugc/report/'));assert.equal(body.data.collaboration['Reporting Link Active'],'Yes');
  body=await (await api.GET(new Request(origin+'/api/ugc'))).json();assert.ok(!JSON.stringify(body).includes('/ugc/report/'),'nor in the first page load');
  pages={'marketing.ugc':'edit'};body=await read();assert.equal(body.data.collaboration['Creator Reporting Link'],LINK);
  const detail=fs.readFileSync('app/ugc/collaboration-detail.tsx','utf8');assert.match(detail,/linkActive=!!link\|\|r\?\.\['Reporting Link Active'\]==='Yes'/);assert.match(detail,/\{link\?<>.*Copy reporting link.*<\/>:linkActive\?<p>/s,'copy and preview show only with the address');
  console.log('PASS creator reporting link: blanked with a status flag for view-only staff, kept for editors');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
