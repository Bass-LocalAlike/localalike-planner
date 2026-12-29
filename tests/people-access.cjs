// People & Access: the rules that decide who may change what, and what each kind of account sees.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const cache=new Map();
function load(file){
 const full=path.resolve(file);if(cache.has(full))return cache.get(full).exports;
 const module={exports:{}};cache.set(full,module);
 const code=ts.transpile(fs.readFileSync(full,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});
 const local=name=>{if(name.startsWith('@/'))return load(path.join(process.cwd(),name.slice(2)+'.ts'));if(name.startsWith('.')){const base=path.join(path.dirname(full),name);return load(fs.existsSync(base+'.ts')?base+'.ts':base);}if(name==='lucide-react')return new Proxy({},{get:()=>()=>null});return require(name);};
 vm.runInNewContext(code,{exports:module.exports,module,require:local,console});
 return module.exports;
}
const P=load('lib/page-permissions.ts'),M=load('lib/people/model.ts'),V=load('app/people/page-visible.ts'),policy=load('lib/project-access-policy.ts');
const none=Object.fromEntries(P.PAGE_KEYS.map(key=>[key,'none']));
const access=(role,extra={})=>({role,granted:true,permissions:{...P.ROLE_PERMISSIONS[role==='owner'?'admin':role]},projectIds:null,directProjects:[],projectOwners:[],...extra});
const OWNER='owner@example.test';
// Values made inside the sandbox belong to another realm; compare them as plain data.
const same=(actual,expected,message)=>assert.deepEqual(JSON.parse(JSON.stringify(actual)),expected,message);

// --- Profile editing: a person can never give themselves a permission or an employment fact.
for(const field of ['department','position','manager','employmentType','employeeId','kind','status','role','permissions','email','id','projectIds'])
 assert.throws(()=>M.cleanProfile({[field]:'x'},'self'),/Only an administrator/,field+' must be refused in a self profile');
same(M.cleanProfile({nickname:'  Nok ',skills:['A','A',' B '],language:'th'},'self'),{nickname:'Nok',skills:['A','B'],language:'th'});
assert.throws(()=>M.cleanProfile({phone:'call me'},'self'),/phone/);
assert.throws(()=>M.cleanProfile({displayName:'x',permissions:{}},'org'),/Not an organization field/);
same(M.cleanProfile({department:'Sales',manager:' Boss@Example.test '},'org'),{department:'Sales',manager:'boss@example.test'});

// --- Reporting lines cannot loop.
const lines={'a@x.t':'b@x.t','b@x.t':'c@x.t','c@x.t':''};
assert.equal(M.reportingLoop(lines,'c@x.t','a@x.t'),true,'a reports up to c, so c cannot report to a');
assert.equal(M.reportingLoop(lines,'a@x.t','a@x.t'),true);
assert.equal(M.reportingLoop(lines,'a@x.t','c@x.t'),false);
assert.equal(M.reportingLoop(lines,'a@x.t',''),false);
same(M.chain(lines,'a@x.t'),['b@x.t','c@x.t']);

// --- Who may save access.
const draft=(role,changes={},more={})=>({enabled:true,role,permissions:{...P.ROLE_PERMISSIONS[role],...changes},projectIds:null,...more});
const admin={email:'admin@example.test',role:'admin',permissions:P.ROLE_PERMISSIONS.admin};
const delegate={email:'hr@example.test',role:'custom',permissions:{...none,overview:'read','settings.roles':'edit','marketing.team':'edit','people.directory':'edit'}};
assert.match(M.accessRefusal(admin,OWNER,{email:OWNER},draft('custom')),/main Admin account cannot be changed/);
assert.match(M.accessRefusal(admin,OWNER,{email:admin.email,role:'admin'},draft('custom')),/your own access/,'no self-lockout and no self-escalation');
assert.match(M.accessRefusal(admin,OWNER,{email:admin.email,role:'admin'},null),/your own access/,'cannot remove your own sign-in');
assert.equal(M.accessRefusal(admin,OWNER,{email:'x@example.test'},draft('admin')),'');
assert.match(M.accessRefusal(delegate,OWNER,{email:'x@example.test'},draft('admin')),/Only an Admin can grant Admin/);
assert.match(M.accessRefusal(delegate,OWNER,{email:'x@example.test'},draft('custom',{'settings.roles':'read'})),/access management/);
assert.match(M.accessRefusal(delegate,OWNER,{email:'x@example.test'},draft('custom',{'finance.budgets':'read'})),/more than your own access: Budgets/);
assert.match(M.accessRefusal(delegate,OWNER,{email:'boss@example.test',role:'admin'},draft('custom')),/change an Admin/);
assert.equal(M.accessRefusal(delegate,OWNER,{email:'x@example.test'},draft('custom',{'marketing.team':'read'})),'','granting within your own access is allowed');
assert.equal(M.accessRefusal(delegate,OWNER,{email:'x@example.test'},{...draft('custom'),enabled:false}),'','removing someone else is allowed');
// A head role name carries authority of its own: only an Admin assigns it. Someone already a head keeps the name while their pages change.
{const all={...delegate,permissions:{...P.ROLE_PERMISSIONS.admin,'settings.roles':'edit'}},plain=role=>({enabled:true,role,permissions:{...none,overview:'read'},projectIds:null});
 for(const role of ['marketing_head','sales_head','project_head']){
  assert.equal(M.isHeadRole(role),true);
  assert.match(M.accessRefusal(all,OWNER,{email:'x@example.test'},plain(role)),/Only an Admin can assign a head role/,'new person as '+role);
  assert.match(M.accessRefusal(all,OWNER,{email:'x@example.test',role:'custom'},plain(role)),/assign a head role/,'staff promoted to '+role);
  assert.equal(M.accessRefusal(all,OWNER,{email:'x@example.test',role},plain(role)),'','an existing '+role+' keeps the name while pages are edited');
  assert.equal(M.accessRefusal(admin,OWNER,{email:'x@example.test',role:'custom'},draft(role)),'','an Admin assigns '+role);
 }
 assert.match(M.accessRefusal(all,OWNER,{email:'x@example.test',role:'sales_head'},plain('marketing_head')),/assign a head role/,'one head role cannot be swapped for another');
 for(const role of ['marketing_internal','sales_staff','project_staff','custom'])assert.equal(M.accessRefusal(all,OWNER,{email:'x@example.test',role:'sales_head'},plain(role)),'','an access manager still assigns '+role);
 same(P.ROLE_PRESETS.filter(M.isHeadRole),['marketing_head','sales_head','project_head']);
 assert.ok(/can\.admin\|\|\(role!=='admin'&&\(!isHeadRole\(role\)\|\|role===start\.role\)\)/.test(fs.readFileSync('app/people/person-dialog.tsx','utf8')),'the role list hides head roles from a non-Admin manager');}

// --- Before and after, and what a scope really gives.
const before=M.draftOf(access('marketing_internal')),after={...before,permissions:{...before.permissions,'marketing.reports':'read','marketing.assets':'none'}};
same(JSON.parse(JSON.stringify(M.accessChanges(before,after))),[{label:'Reports',before:'No access',after:'View',more:true},{label:'Assets',before:'Edit',after:'No access',more:false}]);
same(Array.from(M.overridden('marketing_internal',after.permissions)).sort(),['marketing.assets','marketing.reports']);
const scoped={...before,projectIds:['PRJ001']};
assert.equal(Object.values(M.effective(scoped)).filter(level=>level!=='none').length,1,'a project scope leaves only Projects & Campaigns');
assert.ok(M.accessChanges(before,scoped).some(change=>change.label==='Project scope'&&/PRJ001/.test(change.after)));
assert.equal(M.accessChanges(before,before).length,0);
assert.ok(M.accessNotes(scoped,[]).some(note=>/Selected projects only/.test(note)));
assert.ok(M.accessNotes(before,['PRJ035']).some(note=>/no KPIs, budgets or finance/.test(note)));

// --- The ten account kinds: what the menu shows, and that money and access management stay closed.
const kinds={
 owner:P.ROLE_PERMISSIONS.admin,
 ceo:P.ROLE_PERMISSIONS.admin,
 departmentHead:P.ROLE_PERMISSIONS.marketing_head,
 hrStaff:{...none,overview:'read','people.directory':'edit','people.leave':'edit','marketing.team':'read'},
 internalEmployee:P.ROLE_PERMISSIONS.marketing_internal,
 internalProjectEditor:policy.scopedPermissions({...P.ROLE_PERMISSIONS.custom,'marketing.projects':'edit'},['PRJ035']),
 externalProjectEditor:policy.scopedPermissions(P.ROLE_PERMISSIONS.custom,[]),
 restrictedMember:{...none,overview:'read','marketing.calendar':'read'},
 inactive:null,
 revokedGuest:null,
};
const sees=(who,page)=>V.pageVisible(kinds[who],page);
const SENSITIVE=['Budgets','Expenses & Reimbursements','Invoices & Payments','Bank Transfers','Roles','Connections'];
for(const who of ['owner','ceo'])for(const page of [...SENSITIVE,'Team Management','HR Management','Studio'])assert.equal(sees(who,page),true,who+' sees '+page);
for(const who of ['departmentHead','hrStaff','internalEmployee','internalProjectEditor','externalProjectEditor','restrictedMember','inactive','revokedGuest'])
 for(const page of SENSITIVE)assert.equal(sees(who,page),false,who+' must not see '+page);
assert.equal(sees('departmentHead','Team Management'),true);assert.equal(sees('internalEmployee','Team Management'),true);
assert.equal(sees('hrStaff','Team Management'),true,'HR staff open the directory');assert.equal(sees('hrStaff','HR Management'),true);assert.equal(sees('hrStaff','Studio'),false);
assert.equal(sees('internalProjectEditor','Projects & Campaigns'),true);assert.equal(sees('internalProjectEditor','Team Management'),false,'a project scope hides the directory');
for(const who of ['externalProjectEditor','inactive','revokedGuest'])for(const page of ['Team Management','HR Management','Studio','Projects & Campaigns','Overview'])assert.equal(sees(who,page),false,who+' has no page');
assert.equal(sees('restrictedMember','Studio'),true);assert.equal(sees('restrictedMember','Team Management'),false);
// A restricted project editor edits the project, and never its KPIs or budget.
same({...policy.editorSections(['PRJ035'],'PRJ035')},{edit:true,kpis:false,budget:false});
same({...policy.editorSections(['PRJ035'],'PRJ001')},{edit:false,kpis:true,budget:true});
assert.equal(policy.conflictingEditorRights({'finance.budgets':'read'}),true);

// --- Directory: summaries, search, filters and grouping.
const person=(name,email,more={})=>({...M.emptyProfile(email,'P-'+email),name,teamId:'T',teamStatus:'Active',projects:[],...more});
const people=[
 person('Bass','owner@example.test',{department:'C-Levels',position:'CEO',access:access('owner')}),
 person('Prem','prem@example.test',{department:'Marketing',position:'Head',nickname:'P',manager:'owner@example.test',access:access('marketing_head')}),
 person('Editor','ed@example.test',{kind:'External',access:{...access('custom'),permissions:{...none},projectIds:[],directProjects:['PRJ035']},projects:['PRJ035']}),
 person('Gone','gone@example.test',{department:'Sales',status:'Inactive'}),
];
same(people.map(p=>M.accessLevel(p.access)),['owner','role','projects','none']);
assert.equal(M.accessSummary(people[0].access),'Every page');assert.match(M.accessSummary(people[2].access),/1 project editing/);assert.equal(M.accessSummary(undefined),'No access');
same(M.filterPeople(people,{...M.noFilters,q:'head'}).map(p=>p.name),['Prem'],'search reaches position');
same(M.filterPeople(people,{...M.noFilters,q:'ED@EXAMPLE'}).map(p=>p.name),['Editor'],'search reaches email');
same(M.filterPeople(people,{...M.noFilters,department:'Unassigned'}).map(p=>p.name),['Editor']);
same(M.filterPeople(people,{...M.noFilters,status:'Inactive'}).map(p=>p.name),['Gone']);
same(M.filterPeople(people,{...M.noFilters,project:'PRJ035',kind:'External'}).map(p=>p.name),['Editor']);
same(M.filterPeople(people,{...M.noFilters,level:'owner'}).map(p=>p.name),['Bass']);
const byDepartment=M.groupPeople(people,'department',email=>email);
same(byDepartment.map(g=>g.name),['C-Levels','Marketing','Sales','Unassigned'],'unassigned sorts last');
same(M.groupPeople(people,'manager',()=>'Bass').map(g=>[g.name,g.members.length]),[['Bass',1],['No manager set',3]]);
same(M.departmentNames([{id:'1',name:'Sales',parent:'',kind:'department',sort:1,archived:false},{id:'2',name:'Old',parent:'',kind:'department',sort:0,archived:true}],people),['Sales','C-Levels','Marketing','Central Team','Operations','Project Teams','Finance','Local Aroi','Local Alot'],'default departments are listed even with nobody in them');
same(M.departmentNames([],[]),[...M.DEFAULT_DEPARTMENTS],'no saved structure still shows every default department');
same(M.departmentNames([{id:'3',name:'Local Alot',parent:'',kind:'department',sort:0,archived:true}],[]).includes('Local Alot'),false,'an archived default stays archived');
// One person, several departments: listed and filtered under each, counted once.
const multi=[person('A','a@example.test',{department:'Central Team',otherDepartments:['Marketing']}),person('B','b@example.test',{department:'Marketing'})];
same(M.departmentsOf(multi[0]),['Central Team','Marketing']);
same(M.groupPeople(multi,'department',e=>e).map(g=>[g.name,g.members.map(p=>p.name)]),[['Central Team',['A']],['Marketing',['A','B']]]);
same(M.filterPeople(multi,{...M.noFilters,department:'Marketing'}).map(p=>p.name),['A','B']);
same(M.cleanProfile({otherDepartments:[' Marketing ','marketing','Sales','']},'org'),{otherDepartments:['Marketing','Sales']});
assert.throws(()=>M.cleanProfile({otherDepartments:'Marketing'},'org'),/other departments/);
assert.throws(()=>M.cleanProfile({otherDepartments:['x']},'self'),/Only an administrator/,'a person cannot add themselves to a department');
assert.equal(M.initials('Bass Local'),'BL');assert.equal(M.initials('เปรม'),'เป');assert.equal(M.initials('','ab@x.t'),'AB');

// --- Wiring that must not regress.
const read=file=>fs.readFileSync(file,'utf8');
const roles=read('app/api/roles/route.ts');
assert.equal((roles.match(/accessRefusal\(/g)||[]).length,3,'save, restricted editing and removal are all guarded');
assert.ok(/record\(user\.email,email/.test(roles),'access changes are written to the history');
assert.ok(/c\.module==='leave'&&!c\.manager/.test(read('app/api/company/route.ts')),'the retired leave form refuses ordinary writes');
const section=read('app/[section]/page.tsx');
for(const [from,to] of [['roles','/people?tab=access'],['team','/people'],['leave-requests','/hr-management']])assert.ok(section.includes('section==="'+from+'")redirect("'+to+'")'),from+' keeps working');
assert.ok(!/Team Performance/.test(read('app/page.tsx'))&&!/Team Performance/.test(read('app/api/marketing-operations/route.ts').split('//')[0]),'employee performance is no longer served');
assert.ok(!/teamMetrics\(/.test(read('lib/marketing/calculations.mjs')),'employee performance is no longer recalculated');
const me=read('app/api/people/me/route.ts'),people_api=read('app/api/people/route.ts');
assert.ok(/cleanProfile\(body\.fields,'self'\)/.test(me)&&!/'org'/.test(me),'the profile endpoint only accepts self fields');
assert.ok(/if\(!caps\.org\)throw/.test(people_api)&&/reportingLoop/.test(people_api));
assert.ok(/if\(!caps\.access\)throw/.test(read('app/api/people/insight/route.ts')),'only access managers can preview');
for(const file of ['app/api/people/route.ts','app/api/people/me/route.ts'])assert.ok(/headers\.get\('origin'\)!==new URL\(request\.url\)\.origin/.test(read(file)),file+' refuses cross-site writes');
const store=read('lib/people/store.ts');
assert.ok(!/DROP |DELETE FROM (members|company_records)|ALTER TABLE/i.test(store),'storage is additive');
assert.equal((store.match(/CREATE TABLE IF NOT EXISTS people_/g)||[]).length,4);
// AI members share the HR system: each sits in its department's org chart and the directory, from the same department list.
{const org=read('app/people/people-org.tsx'),ws=read('app/people/people-workspace.tsx'),route=read('app/api/people/route.ts'),roster=read('lib/workforce/roster.ts');
 if(!/label:'AI members',kind:'team'/.test(org)||!/departmentAlias\(label\)===agent\.department/.test(org))throw Error('AI members are grouped under their department');
 if(!/!node\.id\.startsWith\('ai:'\)/.test(org))throw Error('people cannot be dropped into the AI group');
 if(!/<AiMembers agents=\{data\.agents\}/.test(ws)||!/href=\{'\/ai-workforce\?agent='/.test(ws))throw Error('the directory lists AI members and links to their settings');
 if(!/aiRoster\(/.test(route)||!/\.catch\(\(\)=>\[\]\)/.test(route))throw Error('people still load if the AI roster cannot');
 if(!/agentDepartment\(p\.id,control\)/.test(roster))throw Error('the roster uses the department AI Office saves');}
// Inactive or Resigned removes site access; owner and HR may correct profile details; directory-only people can be updated.
{const access=read('lib/access.ts'),model=read('lib/people/model.ts'),route=read('app/api/people/route.ts'),dialog=read('app/people/person-dialog.tsx');
 if(!/json_extract\(p\.data,'\$\.status'\) IN \('Inactive','Resigned'\)/.test(access))throw Error('inactive and resigned people lose access');
 if(!/ACCOUNT_STATUSES=\['Active','On leave','Inactive','Resigned'\]/.test(model)||!/Choose an account status/.test(model))throw Error('account status is one of the listed values');
 if(!/HR_FIELDS=\['displayName','nickname','phone','workContact','intro','skills'\]/.test(model))throw Error('HR may correct only profile details');
 if(!/action==='profile'/.test(route)||!/cleanProfile\(body\.fields,'hr'\)/.test(route))throw Error('profile corrections go through the HR field list');
 if(!/\^team:\[\\w\.-\]\{1,80\}\$/.test(route)||!/'team:'\+person!\.teamId/.test(dialog))throw Error('a person without a work email can still be updated');}
console.log('PASS people & access: self-profile limits, reporting loops, access guards, change review, ten account kinds, directory search/filter/group, redirects, retired performance and leave form');
