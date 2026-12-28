const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return { bind: (...values) => prepare(sql, values), run: async () => ({ meta: query().run(...args) }), all: async () => ({ results: query().all(...args) }), first: async () => query().get(...args) };
}
// Like D1, a batch is one transaction: all of it happens or none of it.
const batch = async (list) => { db.exec("BEGIN"); try { const out = []; for (const item of list) out.push(await item.run()); db.exec("COMMIT"); return out; } catch (error) { db.exec("ROLLBACK"); throw error; } };
const stubs = { "cloudflare:workers": { env: { DB: { prepare, batch } } } }, cache = new Map();
function load(file) {
  if (file.endsWith(".json.ts")) return require(file.slice(0, -3));
  if (cache.has(file)) return cache.get(file);
  const out = {};
  cache.set(file, out);
  new Function("exports", "require", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))(out, (name) => stubs[name] || (name.startsWith("@/") ? load(path.resolve(name.slice(2) + ".ts")) : name.startsWith(".") ? load(path.resolve(path.dirname(file), name + ".ts")) : require(name)));
  return out;
}
let level='edit';
const email='sales@example.invalid';
stubs['@/app/chatgpt-auth']={getChatGPTUser:async()=>({email})};
stubs['@/lib/access']={canManageRoles:role=>role==='owner'||role==='admin',getPermissions:async()=>({'sales.pipeline':level}),getRole:async()=>'member',listMembers:async()=>[{email,permissions:{'sales.pipeline':'edit'}}]};
db.exec("CREATE TABLE tour_programs(slug TEXT PRIMARY KEY,record TEXT);INSERT INTO tour_programs VALUES('test',json_object('title','Sample tour'));CREATE TABLE website_content(id TEXT,kind TEXT,data_json TEXT);INSERT INTO website_content VALUES('trip:fixed','trip',json_object('title','Second tour'))");
const api=load('app/api/program-tasks/route.ts');
const call=(slug,body,origin='https://example.invalid')=>api[body?'POST':'GET'](new Request('https://example.invalid/api/program-tasks?slug='+slug,body?{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}:{}));
const change=(revision,title)=>({id:'PT-'+crypto.randomUUID(),mutation:crypto.randomUUID(),revision,changes:{'Task Description':title,'Assigned Email':email}});
(async()=>{
const first=change(0,'Check pickup');
assert.equal((await call('test',first,'https://other.invalid')).status,403);
assert.equal((await call('missing',first)).status,404);
assert.equal((await call('test',first)).status,200);
assert.equal((await call('test',first)).status,200);
assert.equal((await call('test',change(0,'Stale'))).status,409);
assert.equal((await call('test',{...change(1,'Bad'),changes:{'Task Description':'Bad','Assigned Email':'other@example.invalid'}})).status,400);
const second=change(1,'Confirm passengers');
assert.equal((await call('test',second)).status,200);
const moved=await (await call('test',{id:second.id,move:-1,revision:2,mutation:crypto.randomUUID()})).json();
assert.equal(moved.steps[0].id,second.id);
const edit={id:first.id,mutation:crypto.randomUUID(),revision:3,changes:{Status:'Done',Deadline:'2027-02-28'}};
assert.equal((await call('test',edit)).status,200);
assert.equal((await call('fixed',change(0,'Separate'))).status,200);
const {programWork}=load('lib/work/program-tasks.ts');
const mine=await programWork(email,false);
assert.equal(mine.length,3);
assert.equal(new Set(mine.map(i=>i.key)).size,3);
assert.equal(mine.find(i=>i.source.id===first.id).status,'Done');
assert.ok(mine.some(i=>i.source.href.includes('trip=fixed')));
assert.equal((await programWork('other@example.invalid',false)).length,0);
const other='other@example.invalid';
stubs['@/lib/access'].listMembers=async()=>[email,other].map(email=>({email,permissions:{'sales.pipeline':'edit'}}));
assert.equal((await call('test',{id:second.id,revision:4,mutation:crypto.randomUUID(),changes:{'Assigned Email':other,'Task Description':'New owner'}})).status,200);
assert.equal((await programWork(email,false)).length,2);
assert.equal((await programWork(other,false))[0].title,'New owner');
assert.equal((await programWork(email,true)).length,3);
stubs['@/lib/access'].getRole=async()=>'sales_staff';
assert.deepEqual((await (await call('test')).json()).steps.map(s=>s.id),[first.id]);
for(const action of [{remove:true},{move:1},{changes:{Status:'Done'}}]){
 assert.equal((await call('test',{...action,id:second.id,revision:5,mutation:crypto.randomUUID()})).status,403);
}
stubs['@/lib/access'].getRole=async()=>'sales_head';
level='read';
assert.equal((await call('test',change(4,'Denied'))).status,403);
const view=await (await call('test')).json();
assert.equal(view.edit,false);
assert.equal(view.steps.length,2);
assert.equal(view.steps[1].values.Status,'Done');
const remove={id:second.id,revision:5,mutation:crypto.randomUUID(),remove:true};
assert.equal((await call('test',remove)).status,403);
level='edit';
assert.equal((await call('test',{...remove,revision:4})).status,409);
assert.equal((await call('test',remove)).status,200);
assert.equal((await call('test',remove)).status,200);
assert.equal((await programWork(other,false)).length,0);
assert.equal((await programWork(email,true)).length,2);
level='none';
assert.equal((await call('test')).status,403);
console.log('PASS project-free tasks, program isolation, retries, stale revisions, owner validation, order, completion, read-only and denied access');
})().catch(e=>{console.error(e);process.exitCode=1});
