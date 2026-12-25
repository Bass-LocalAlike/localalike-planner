const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');let serial=Promise.resolve(),failEvent=false;
const db={prepare(query){let values=[];return {bind(...v){values=v;return this},async first(){return sqlite.prepare(query).get(...values)||null},async all(){return {results:sqlite.prepare(query).all(...values)}},async run(){if(failEvent&&query.startsWith('INSERT OR IGNORE INTO assignment_request_events'))throw Error('Synthetic audit outage');return {meta:{changes:Number(sqlite.prepare(query).run(...values).changes)}}}}},batch(statements){const job=serial.then(async()=>{sqlite.exec('BEGIN');try{const out=[];for(const s of statements)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}});serial=job.catch(()=>{});return job;}};
let actor='sender@example.test',allowed=true,heads=[],sourceAllowed=true,directoryAvailable=true,fenceAllowed=true;
let peerDepartments=[];
const mocks={'@/lib/work/team':{teamDepartmentsFor:async()=>peerDepartments},'cloudflare:workers':{env:{DB:db}},'@/app/chatgpt-auth':{getChatGPTUser:async()=>actor?{email:actor}:null},'@/lib/access':{pageAccess:async()=>({view:allowed,edit:allowed})},'./head-store':{listHeadPolicies:async()=>{if(!directoryAvailable)throw Error('Directory unavailable');return heads;},HeadPolicyError:class extends Error{},reviewWriteFence:async()=>({sql:fenceAllowed?'1=1':'1=0',values:[]})},'@/app/api/studio/route':{GET:async()=>sourceAllowed?Response.json({tables:{Tracker:{rows:[{id:'T-SYNTHETIC'}]}}}):Response.json({error:'private source unavailable'},{status:403})},'@/lib/website/sales-work':{salesSourceExists:async(kind,id)=>kind==='SALES PIPELINE'&&id==='BOOK-SYNTHETIC',salesWork:async()=>[],salesCustomers:async()=>[]}};
const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(name=>name in mocks?mocks[name]:name==='next/server'?{NextResponse:{json:(v,o)=>Response.json(v,o)}}:name.endsWith('.mjs')?require(path.resolve(path.dirname(file),name)):name.startsWith('@/')?load(name.slice(2)+'.ts'):name.startsWith('.')?load(path.resolve(path.dirname(file),name+'.ts')):require(name),m,m.exports);return m.exports;}
(async()=>{const route=load('app/api/assignments/route.ts'),views=load('lib/assignments/request-views.ts'),types=load('lib/assignments/request-types.ts'),files=load('lib/platform/private-files.ts');
const root='https://planner.localalike.com/api/assignments',post=b=>route.POST(new Request(root,{method:'POST',headers:{origin:'https://planner.localalike.com','Content-Type':'application/json'},body:JSON.stringify(b)})),get=async(q='')=>{const r=await route.GET(new Request(root+q));return {status:r.status,body:await r.json()};};
let n=0;const m=()=>'synthetic-my-requests-'+String(++n).padStart(4,'0');
const notices=(id,kind)=>sqlite.prepare("SELECT recipient FROM work_notices WHERE ref=? AND kind=? ORDER BY recipient").all('request:'+id,kind).map(r=>r.recipient);
heads=[{email:'mkt-head@example.test',name:'Marketing head',effective:true,departments:['marketing']},{email:'fin-head@example.test',name:'Finance head',effective:true,departments:['finance']}];

// Smart request types: unknown keys and invalid options are dropped; confidential types are forced private.
assert.throws(()=>types.cleanTypeDetails('artwork',{channel:'Not a channel'},false),/listed channel/);assert.throws(()=>types.cleanTypeDetails('artwork',{secret:'x'},false));assert.deepEqual(types.cleanTypeDetails('artwork',{format:' A4 ',channel:''},false),{requestType:'artwork',details:{format:'A4'},confidential:false});
assert.equal(types.cleanTypeDetails('payment',{},false).confidential,true);assert.throws(()=>types.cleanTypeDetails('unknown',{},false));


// A. Cross-department: sender (sales) asks marketing for artwork; the marketing head is told once and sees it as new.
actor='sales@example.test';const A='REQ-synthetic-my-requests-a';
assert.equal((await post({action:'create',id:A,mutationId:m(),expectedRevision:0,department:'marketing',representation:{kind:'personal'},brief:{outcome:'Launch artwork',deliverables:'Two posters',context:'',requestedDate:'2026-12-30',requestType:'artwork',details:{format:'A4',bogus:'x'}}})).status,400,'unknown detail fields are refused');assert.equal((await post({action:'create',id:A,mutationId:m(),expectedRevision:0,department:'marketing',representation:{kind:'personal'},brief:{outcome:'Launch artwork',deliverables:'Two posters',context:'',requestedDate:'2026-12-30',requestType:'artwork',details:{format:'A4'}}})).status,200);
let one=(await get('?id='+A)).body.request;assert.equal(one.brief.requestType,'artwork');assert.deepEqual(one.brief.details,{format:'A4'});
actor='mkt-head@example.test';assert.equal((await get('?mode=workspace')).body.requests.length,0,'private draft stays with its creator');
actor='sales@example.test';const submitA={action:'submit',id:A,expectedRevision:1,mutationId:m()};assert.equal((await post(submitA)).status,200);assert.equal((await post(submitA)).status,200,'retry is idempotent');
assert.deepEqual(notices(A,'received'),['department:marketing'],'one notice to the receiving department, none duplicated by the retry');
actor='mkt-head@example.test';let ws=(await get('?mode=workspace')).body;assert.equal(ws.requests.length,1);const viewer={email:actor,leads:ws.context.incomingDepartments};
assert(views.inTab(ws.requests[0],'incoming',viewer));assert(views.attention(ws.requests[0],viewer,'2026-12-22').has('new'));assert.equal(views.nextParty(ws.requests[0],viewer).party,'me');
actor='other@example.test';assert.equal((await get('?mode=workspace')).body.requests.length,0,'unrelated staff see nothing');assert.equal((await get('?id='+A)).status,404);

// B. More information: the head asks, the sender is told and answers, the department is told.
actor='mkt-head@example.test';assert.equal((await post({action:'prepare',id:A,expectedRevision:2,mutationId:m(),prepared:{summary:'Launch artwork',deliverables:'Two posters',questions:['Which sizes?']}})).status,200);assert.deepEqual(notices(A,'information'),['sales@example.test']);
actor='sales@example.test';ws=(await get('?mode=workspace')).body;assert(views.attention(ws.requests[0],{email:actor,leads:[]},'2026-12-22').has('answer'));
assert.equal((await post({action:'respond',id:A,expectedRevision:3,mutationId:m(),text:'A4 and story'})).status,200);assert.deepEqual(notices(A,'answered'),['department:marketing']);
ws=(await get('?mode=workspace')).body;assert.equal(ws.requests[0].messageCount,2,'question and answer are counted');

// Follow-up: only the requester, at most once per 12 hours, and the receiver is told.
actor='mkt-head@example.test';assert([403,404].includes((await post({action:'follow_up',id:A,expectedRevision:4,mutationId:m()})).status),'only the requester follows up');
actor='sales@example.test';assert.equal((await post({action:'follow_up',id:A,expectedRevision:4,mutationId:m(),text:'Any update?'})).status,200);assert.deepEqual(notices(A,'followup_request'),['department:marketing']);
const again=await post({action:'follow_up',id:A,expectedRevision:5,mutationId:m()});assert.equal(again.status,429);assert.match((await again.json()).error,/followed up recently/);

// D. Deadlines: the confirmed date drives tracking while the requested date is kept.
actor='mkt-head@example.test';assert.equal((await post({action:'prepare',id:A,expectedRevision:5,mutationId:m(),prepared:{summary:'Launch artwork',deliverables:'Two posters',questions:[]}})).status,200);
assert.equal((await post({action:'accept',id:A,expectedRevision:6,mutationId:m(),ownerEmail:'mkt-head@example.test',agreedDate:'2027-01-05',scope:'Two posters'})).status,200);assert.deepEqual(notices(A,'accepted'),['sales@example.test']);assert.deepEqual(notices(A,'assigned'),[],'no notice to the person who accepted it themself');
one=(await get('?id='+A)).body.request;const d=views.deadline(one,'2027-01-05');assert.equal(d.requested,'2026-12-30');assert.equal(d.confirmed,'2027-01-05');assert.equal(d.changed,true);assert.equal(d.state,'today');assert.equal(views.deadline(one,'2027-01-06').state,'overdue');

// E. Restricted access: a confidential finance request is invisible to finance team members and other heads.
actor='sales@example.test';const E='REQ-synthetic-my-requests-e';
assert.equal((await post({action:'create',id:E,mutationId:m(),expectedRevision:0,department:'finance',representation:{kind:'personal'},brief:{outcome:'Supplier payment',deliverables:'Pay supplier',context:'',requestedDate:'2026-12-28',requestType:'payment',details:{amount:'1000'}}})).status,200);
assert.equal((await get('?id='+E)).body.request.brief.confidential,true);assert.equal((await post({action:'submit',id:E,expectedRevision:1,mutationId:m()})).status,200);
actor='fin-head@example.test';assert.equal((await get('?mode=workspace')).body.requests.some(r=>r.id===E),true,'receiving head sees it');assert.equal((await get('?id='+E)).status,200);
actor='fin-staff@example.test';peerDepartments=['finance'];assert.equal((await get('?mode=workspace')).body.requests.some(r=>r.id===E),false,'department membership alone does not expose it');assert.equal((await get('?id='+E)).status,404);peerDepartments=[];
actor='mkt-head@example.test';assert.equal((await get('?mode=workspace')).body.requests.some(r=>r.id===E),false);assert.equal((await get('?id='+E)).status,404);

// F. Saving failure: nothing is half-written, and the exact retry succeeds once.
actor='sales@example.test';const F={action:'create',id:'REQ-synthetic-my-requests-f',mutationId:m(),expectedRevision:0,department:'marketing',representation:{kind:'personal'},brief:{outcome:'Retry me',deliverables:'x',context:'',requestedDate:''}};
failEvent=true;assert.equal((await post(F)).status,502);failEvent=false;assert.equal(sqlite.prepare('SELECT count(*) n FROM assignment_requests WHERE id=?').get(F.id).n,0);assert.equal((await post(F)).status,200);assert.equal((await post(F)).status,200);assert.equal(sqlite.prepare('SELECT count(*) n FROM assignment_requests WHERE id=?').get(F.id).n,1);
// Routing down: drafts still save, sending is refused with a clear error rather than lost.
directoryAvailable=false;assert.equal((await post({...F,id:'REQ-synthetic-my-requests-g',mutationId:m()})).status,200);const blocked=await post({action:'submit',id:'REQ-synthetic-my-requests-g',expectedRevision:1,mutationId:m()});assert.notEqual(blocked.status,200);directoryAvailable=true;
ws=(await get('?mode=workspace')).body;const mine={email:actor,leads:[]};assert.equal(ws.requests.filter(r=>views.inTab(r,'drafts',mine)).length,2);assert.equal(ws.requests.filter(r=>views.inTab(r,'sent',mine)).length,2);

// Completed: declined and withdrawn requests move to the paged completed list.
actor='sales@example.test';assert.equal((await post({action:'withdraw',id:E,expectedRevision:2,mutationId:m()})).status,200);assert.deepEqual(notices(E,'withdrawn'),['department:finance']);
const done=(await get('?view=completed')).body;assert.deepEqual(done.requests.map(r=>r.id),[E]);assert.equal((await get('?mode=workspace')).body.requests.some(r=>r.id===E),false);
console.log('PASS my requests workspace: typed details, private drafts, cross-department routing and notices, more-information loop, follow-up limits, confirmed vs requested deadlines, confidential access, save-failure rollback and retry, routing-down drafts, completed paging.');})().catch(e=>{console.error(e);process.exitCode=1;});
