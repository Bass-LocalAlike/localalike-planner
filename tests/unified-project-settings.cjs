const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const {createHash}=require('node:crypto');
(async()=>{
 const {PGlite}=await import('@electric-sql/pglite');const {serializers}=await import('../node_modules/postgres/src/types.js');const pg=new PGlite();
 await pg.exec('CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE localalike_sales_server;');await pg.exec(fs.readFileSync('supabase/migrations/20261204201757_marketing_runtime.sql','utf8'));
 await pg.query("insert into marketing_runtime.datasets(id,ready,writes_enabled,source_digest,properties) values('live',true,true,'synthetic','{}')");
 await pg.query("insert into marketing_runtime.table_definitions values('live','Project',$1::jsonb)",[{headers:['Project ID','Project Name','Project Type']}],{serializers});
 await pg.query("insert into marketing_runtime.records(dataset_id,table_name,source_position,record_id,cell_values) values('live','Project',0,'PRJTEST',$1::jsonb)",[['PRJTEST','Synthetic project','Marketing Project']],{serializers});
 const tagged=client=>{const sql=(strings,...values)=>{let query='',params=[];strings.forEach((str,i)=>{query+=str;if(i<values.length){const value=values[i];params.push(value?.nativeJSON??value);query+='$'+params.length+(value?.nativeJSON!==undefined?'::jsonb':'');}});return client.query(query,params,{serializers}).then(result=>result.rows);};sql.json=nativeJSON=>({nativeJSON});return sql;};
 const sql=tagged(pg);sql.begin=fn=>pg.transaction(tx=>fn(tagged(tx)));
 let allowed=true,editable=true,admin=true,scoped=false,actor='admin@example.invalid';
 const mocks={'server-only':{},'@/lib/marketing/database':{marketingDatabase:()=>sql},'@/lib/marketing/store.mjs':{fingerprint:value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')},'@/lib/access':{getProjectScope:async()=>scoped?['PRJTEST']:null,canManageRoles:role=>role==='admin',getRole:async email=>email==='missing@example.invalid'?null:admin?'admin':'custom'},'@/lib/studio/project-team-access':{TeamError:class TeamError extends Error{constructor(message,status=400){super(message);this.status=status;}},projectTeamAccess:async(request,write)=>{if(!allowed)throw new mocks['@/lib/studio/project-team-access'].TeamError('Denied',403);if(write&&(!editable||request.headers.get('origin')!==new URL(request.url).origin))throw new mocks['@/lib/studio/project-team-access'].TeamError('Denied',403);return {id:'PRJTEST',kind:'Projects',projectType:'Marketing Project',user:{email:actor},permission:{view:true,edit:editable}};}},'@/lib/studio/server':{callStudio:async()=>({tables:{Project:{schema:{headers:['Project Type']},rows:[{id:'PRJTEST',values:['Marketing Project']}]}}})}};
 const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const code=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});new Function('require','module','exports',code)(name=>{if(name in mocks)return mocks[name];if(name.startsWith('@/'))return load(name.slice(2)+'.ts');if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name+'.ts'));return require(name);},mod,mod.exports);return mod.exports;}
 const store=load('lib/projects/store.ts'),model=load('lib/projects/settings.ts'),api=load('app/api/studio/project-settings/route.ts');
 const url='https://planner.example.invalid/api/studio/project-settings?project=PRJTEST&kind=Projects',get=()=>api.GET(new Request(url)),put=(body,origin='https://planner.example.invalid')=>api.PUT(new Request(url,{method:'PUT',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)}));
 try{await pg.exec('SET ROLE localalike_sales_server');
 const original=(await pg.query('select record_id,cell_values,revision from marketing_runtime.records')).rows;
 const initial=await(await get()).json();assert.equal(initial.record.settings.categoryId,'marketing');assert.equal(initial.record.revision,0);assert.equal(initial.catalog.categories.length,8);
 const command={action:'save',requestId:'synthetic-settings-save-1',revision:0,settings:{...initial.record.settings,managerEmail:'manager@example.invalid',department:'Project',supportingDepartments:['Marketing','Finance'],sections:['tasks']}};
 let response=await put(command);assert.equal(response.status,200);const saved=await response.json();assert.equal(saved.record.revision,1);assert.deepEqual(saved.record.settings.sections,['overview','tasks','history']);assert.equal(saved.record.history[0].actor,actor);
 assert.deepEqual(await(await put(command)).json(),saved,'lost acknowledgement replays exact original result');
 assert.equal((await put({...command,requestId:'synthetic-settings-stale'})).status,409);
 assert.equal((await put({...command,settings:{...command.settings,province:'changed retry'}})).status,409);
 assert.equal((await put({...command,requestId:'synthetic-settings-origin'},'https://other.invalid')).status,403);
 assert.equal((await api.PUT(new Request(url,{method:'PUT',headers:{origin:'https://planner.example.invalid'},body:'x'.repeat(64001)}))).status,413);
 editable=false;assert.equal((await put(command)).status,403);editable=true;allowed=false;assert.equal((await get()).status,403);allowed=true;
 assert.equal((await put({...command,revision:1,requestId:'synthetic-manager-missing',settings:{...command.settings,managerEmail:'missing@example.invalid'}})).status,400);
 admin=false;assert.equal((await put({action:'catalog',requestId:'synthetic-forged-admin',admin:true,change:{action:'rename',id:'marketing',name:'Forged',requestId:'synthetic-forged-admin',expectedRevision:0}})).status,403);admin=true;
 const rename={action:'catalog',requestId:'synthetic-category-rename',change:{action:'rename',id:'marketing',name:'Marketing & Brand',requestId:'synthetic-category-rename',expectedRevision:0}};
 assert.equal((await put(rename)).status,200);const renamed=await(await get()).json();assert.equal(renamed.record.settings.categoryId,'marketing');assert.equal(renamed.catalog.categories[0].name,'Marketing & Brand');
 // Shared categories: an internal project editor adds one; an account limited to selected projects only picks from the list.
 {admin=false;const add=n=>({action:'catalog',requestId:'synthetic-category-add-'+n,change:{action:'add',id:'category-synthetic-'+n,name:'Synthetic '+n,requestId:'synthetic-category-add-'+n,expectedRevision:renamed.catalog.revision}});
  scoped=true;assert.equal((await put(add(1))).status,403,'a selected-project account does not add shared categories');const picker=await(await get()).json();assert.equal(picker.canAddCategories,false);assert.equal(picker.canManageCategories,false);assert.deepEqual(picker.catalog.receipts,[]);assert.equal(picker.catalog.categories.length,8);assert.ok(picker.catalog.categories.every(c=>!c.archived&&Object.keys(c).every(k=>['id','name','archived','order','department','parent','icon'].includes(k))));
  admin=true;assert.equal((await put(add(1))).status,403,'whatever its role says');assert.equal((await(await get()).json()).canManageCategories,false);admin=false;
  scoped=false;assert.equal((await put(add(1))).status,200,'an internal editor still adds');const full=await(await get()).json();assert.equal(full.canAddCategories,true);assert.ok(full.catalog.categories.some(c=>c.id==='category-synthetic-1'));admin=true;}
 await pg.exec("RESET ROLE;CREATE FUNCTION marketing_runtime.fail_project_receipt() returns trigger language plpgsql as $$begin raise exception 'Synthetic receipt failure';end$$;CREATE TRIGGER fail_project_receipt before insert on marketing_runtime.receipts for each row execute function marketing_runtime.fail_project_receipt();SET ROLE localalike_sales_server;");
 const before=(await pg.query('select properties from marketing_runtime.datasets')).rows;
 await assert.rejects(()=>store.writeProjectSettings('PRJTEST','Marketing Project',{...command,revision:1,requestId:'synthetic-settings-rollback'},actor,true),/Synthetic receipt failure/);
 assert.deepEqual((await pg.query('select properties from marketing_runtime.datasets')).rows,before,'configuration and history roll back when receipt fails');
 await pg.exec('RESET ROLE;DROP TRIGGER fail_project_receipt ON marketing_runtime.receipts;SET ROLE localalike_sales_server;');
 await assert.rejects(()=>store.writeProjectSettings('MISSING','Project',{...command,requestId:'synthetic-missing-project'},actor,true),/unavailable/);
 assert.deepEqual((await pg.query('select record_id,cell_values,revision from marketing_runtime.records')).rows,original,'original business row, fields and revision are untouched');
 const index=await store.projectSettingsIndex([{id:'PRJTEST',type:'Marketing Project'}]);assert.equal(Object.keys(index.settings).length,1);assert(!('history'in index.settings.PRJTEST));
 await pg.exec('RESET ROLE;SET ROLE authenticated');await assert.rejects(()=>pg.query('select properties from marketing_runtime.datasets'),/permission denied/);
 assert.throws(()=>model.validateProjectSettings({...command.settings,supportingDepartments:['Project']},renamed.catalog,saved.record.settings),/distinct/);
 // Lead department: required once set, only its own people may choose it, any number of shared departments, typed categories per department.
{const fs=require('fs'),read=f=>fs.readFileSync(require('path').join(__dirname,'..',f),'utf8');const settings=read('lib/projects/settings.ts'),route=read('app/api/studio/project-settings/route.ts'),catalog=read('lib/projects/category-catalog.ts'),setup=read('app/projects/project-setup.tsx');
 if(!/!department&&before\.department\)throw Error\('Choose the lead department/.test(settings))throw Error('a project keeps its lead department');
 if(!/!c\.admin&&!await inDepartment\(c\.user\.email,incoming\.department\)/.test(route))throw Error('only department members choose it as lead');
 if(!/authority\.role === 'Editor' && change\.action === 'add'/.test(catalog)||!/department\?: string/.test(catalog))throw Error('editors may type a department category; only admins rename or archive');
 if(!/Type a new category/.test(setup)||!/Lead department/.test(setup)||!/Shared with departments/.test(setup))throw Error('setup shows lead, shared departments and typed categories');}
console.log('PASS project setup: restricted-role Postgres persistence/history, exact retries, atomic rollback, stale denial, authenticated UI/API access boundaries, admin spoof rejection, manager validation, original-row preservation and redacted portfolio projection. Synthetic data only.');
 }finally{await pg.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
