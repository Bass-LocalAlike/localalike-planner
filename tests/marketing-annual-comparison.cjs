const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');let serial=Promise.resolve();
const stmt=(query,values=[])=>({bind(...v){return stmt(query,v);},async first(){return sqlite.prepare(query).get(...values)||null;},async all(){return {results:sqlite.prepare(query).all(...values)};},async run(){const r=sqlite.prepare(query);if(/^\s*select/i.test(query)){r.all(...values);return {meta:{changes:0}};}return {meta:{changes:Number(r.run(...values).changes)}};}});
const db={prepare:q=>stmt(q),batch(list){const job=serial.then(async()=>{sqlite.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}});serial=job.catch(()=>{});return job;}};
const mocks={'cloudflare:workers':{env:{DB:db}}},cache=new Map();
function load(file){file=path.resolve(file);if(file.endsWith(path.join('lib','access.ts')))return {OWNER_EMAIL:'bass@localalike.com'};if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n),m,m.exports);return m.exports;}
Object.assign(mocks,{'@/app/chatgpt-auth':{getChatGPTUser:async()=>({email:'bass@localalike.com'})},'@/lib/marketing-direction/access':{directionCaps:async()=>({owner:true})},'@/lib/marketing-direction/store':{directionDb:async()=>db},'@/lib/once-per-database':{oncePerDatabase:(_,k,fn)=>fn()}});
const {POST,GET}=load('app/api/marketing-direction/dashboard/route.ts');
const {withFigure,yearView,delta}=load('lib/marketing-direction/dashboard.ts');
const origin='https://test.invalid',url=y=>origin+'/?year='+y;
const read=async y=>(await GET(new Request(url(y)))).json();
const save=(b,rev)=>POST(new Request(url(b.year)+'&rev='+rev,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(b)}));
(async()=>{
for(const y of [2026,2027])assert.equal((await save(withFigure(yearView(y),'Bookings','target',y===2026?'100':'120'),0)).status,200);
const first=await read(2026),second=await read(2027);
assert.equal((await save(withFigure(second.board,'Bookings','actual','0'),1)).status,200);
assert.deepEqual(await read(2026),first);
assert.equal((await save(second.board,1)).status,409);
const saved=await read(2027);
assert.equal(saved.board.figures.Bookings.actual,0);
assert.equal((await save(withFigure(first.board,'Bookings','target','80'),1)).status,200);
assert.deepEqual(await read(2027),saved);
assert.deepEqual(delta((await read(2026)).board.figures.Bookings.target,saved.board.figures.Bookings.target),['+40','+50%']);
console.log('PASS two-way isolation, CAS, reload, zero, delta');
})().catch(e=>{console.error(e);process.exit(1)});
