// Admin is the highest level: with the real access code, an Admin reaches what the main account reaches. Every other role, an Admin
// limited to chosen projects, someone who left and a stranger do not.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');
sqlite.exec("CREATE TABLE members(id INTEGER PRIMARY KEY,email TEXT,role TEXT,permissions_json TEXT,added_by TEXT DEFAULT '',created_at TEXT DEFAULT '');CREATE TABLE people_profiles(email TEXT,data TEXT)");
const stmt=(sql,values=[])=>({bind:(...next)=>stmt(sql,next),first:async()=>sqlite.prepare(sql).get(...values)||null,all:async()=>({results:sqlite.prepare(sql).all(...values)}),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...values).changes)}})});
const db={prepare:sql=>stmt(sql),batch:async list=>{for(const item of list)await item.run();return [];}};
let person=null;const mocks={'server-only':{},'cloudflare:workers':{env:{DB:db}},'@/app/chatgpt-auth':{getChatGPTUser:async()=>person&&{email:person}}},cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const find=name=>{const base=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name);return [base,base+'.ts',base+'.mjs',path.join(base,'index.ts')].find(at=>fs.existsSync(at)&&fs.statSync(at).isFile());};
 new Function('require','module','exports',code)(name=>name in mocks?mocks[name]:name.startsWith('@/')||name.startsWith('.')?load(find(name)):require(name),m,m.exports);return m.exports;}
const A=load('lib/access.ts'),{ROLE_PRESETS}=load('lib/page-permissions.ts'),{pricingCaps}=load('lib/pricing/access.ts'),{directionCaps}=load('lib/marketing-direction/access.ts'),{surveyCaps}=load('lib/surveys/access.ts');
const add=(email,role,extra=null)=>sqlite.prepare('INSERT INTO members(email,role,permissions_json) VALUES(?,?,?)').run(email,role,extra&&JSON.stringify(extra));
const {projectScope}=load('lib/project-access-policy.ts'),limited=[{__projectIds:['PRJ001']},{__projectScope:['PRJ001']},{__projects:['PRJ001']}].find(raw=>projectScope(raw)!==null);
assert.ok(limited,'the stored shape of a project limit');
(async()=>{
 for(const role of ROLE_PRESETS)add(role+'@example.test',role);
 add('old@example.test','admin',{'pricing.costs':'none','finance.budgets':'read'});add('limited@example.test','admin',limited);add('left@example.test','admin');
 sqlite.prepare('INSERT INTO people_profiles VALUES(?,?)').run('left@example.test',JSON.stringify({status:'Resigned'}));
 const top=await pricingCaps(A.OWNER_EMAIL),plan=await directionCaps(A.OWNER_EMAIL),survey=await surveyCaps(A.OWNER_EMAIL);
 for(const email of ['admin@example.test','Admin@Example.test','old@example.test']){
  assert.equal(await A.isAdmin(email),true,email);assert.deepEqual(await pricingCaps(email),top);assert.deepEqual(await directionCaps(email),plan);assert.deepEqual(await surveyCaps(email),survey);
 }
 for(const email of [...ROLE_PRESETS.filter(role=>role!=='admin').map(role=>role+'@example.test'),'limited@example.test','left@example.test','stranger@example.test','']){
  assert.equal(await A.isAdmin(email),false,email);
  const caps=await pricingCaps(email);assert.ok(Object.entries(caps).every(([key,level])=>key==='owner'?level===false:level==='none'),'no supplier cost, price or margin: '+email);
  assert.equal((await directionCaps(email)).owner,false,email);assert.equal((await surveyCaps(email)).owner,false,email);
 }
 // The main account stays an Admin even with no row, and nobody else can take that place.
 assert.equal(await A.isAdmin(A.OWNER_EMAIL),true);assert.equal(await A.getRole(' '+A.OWNER_EMAIL.toUpperCase()+' '),'owner');
 // No screen or service may go back to reserving something for one account.
 const kept=new Set(['app/api/internal/marketing-verification/route.ts','app/api/internal/migration-meta/route.ts','lib/ideas/server.ts']),found=[];
 const walk=dir=>{for(const item of fs.readdirSync(dir,{withFileTypes:true})){const at=dir+'/'+item.name;if(item.isDirectory())walk(at);else if(/\.tsx?$/.test(item.name)&&!kept.has(at)&&/getRole\([^)]*\)\)*\s*[!=]==\s*['"]owner['"]|only the (site |workspace |office )?owner\b(?! or)[^'"`\n]*(can|may)\b[^'"`\n]*['"`]\s*[,)}]/i.test(fs.readFileSync(at,'utf8')))found.push(at);}};
 walk('app');walk('lib');assert.deepEqual(found.filter(at=>!['lib/assignments/task-lifecycle.ts','lib/workforce/mcp.ts'].includes(at)),[]);
 console.log('PASS Admin equals the main account in pricing, the annual plan and surveys; other roles, a project-limited Admin, someone who left and strangers do not');
})().catch(error=>{console.error(error);process.exit(1);});
