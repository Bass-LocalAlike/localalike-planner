// Trip links API and screens (Stage 2): who may read and change departures and trip types, the same-origin
// guard, conflicts as 409, and the two places a departure can be added from. Synthetic data only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sql=new DatabaseSync(':memory:');
sql.exec("CREATE TABLE website_orders(id TEXT PRIMARY KEY, trip_slug TEXT, travel_date TEXT, quantity INTEGER, payment TEXT, handling TEXT)");
const stmt=(q,args=[])=>({bind(...v){return stmt(q,v)},async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}});
const db={prepare:q=>stmt(q),async batch(list){sql.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
let email='ops@example.test';
const levels={'ops@example.test':{'marketing.join_tour':{view:true,edit:true}},'web@example.test':{'marketing.website':{view:true,edit:true}},'viewer@example.test':{'marketing.website':{view:true,edit:false}},'none@example.test':{}};
const docs=[{kind:'trip',data:{slug:'test-join',title:'Test Join Tour',published:true,booking:'online',perPerson:true,options:[{label:'1 February 2027',price:1650},{label:'1-3 March 2027',price:1650},{label:'11 December 2026',price:1650}]}},{kind:'trip',data:{slug:'test-city',title:'Test City Walk',published:true,booking:'online',perPerson:false,options:[{label:'1 February 2027',price:900}]}},{kind:'post',data:{slug:'p',title:'Post'}}];
const mocks={'server-only':{},'cloudflare:workers':{env:{DB:db}},'next/server':{NextResponse:{json:(body,init={})=>new Response(JSON.stringify(body),{status:init.status||200,headers:{'Content-Type':'application/json'}})}},
 '@/app/chatgpt-auth':{getChatGPTUser:async()=>email?{email}:null},'@/lib/access':{pageAccess:async(e,key)=>levels[e]?.[key]||{view:false,edit:false}},'@/lib/website/store':{readDocs:async()=>docs},'@/lib/website/model':{},
 // The Project Sheet as Studio returns it: one unlinked Join Tour Project on 1 March 2027 (PRJ31) and one Standard Project on that date.
 '@/lib/studio/server':{callStudio:async()=>({tables:{Project:{schema:{headers:['Project Name','Project Type','Departure Date']},rows:[{id:'PRJ31',values:['Test Join · 1 Mar','Join Tour','2027-03-01']},{id:'PRJ32',values:['City','Standard','2027-03-01']}]}}})}};
const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});const resolve=p=>fs.existsSync(p+'.ts')?p+'.ts':p;new Function('require','module','exports',js)(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(resolve(n.slice(2))):n.startsWith('.')?load(resolve(path.resolve(path.dirname(file),n))):require(n),mod,mod.exports);return mod.exports;}
const origin='https://planner.example.test';
const get=async q=>{const r=await route.GET(new Request(origin+'/api/trip-links?'+q));return {status:r.status,body:await r.json()};};
const post=async(body,from=origin)=>{const r=await route.POST(new Request(origin+'/api/trip-links',{method:'POST',headers:{origin:from,'Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()};};
let route;
(async()=>{
 route=load('app/api/trip-links/route.ts');
 // ---- Access ----
 email=null;assert.equal((await get('trip=test-join')).status,401);
 email='none@example.test';assert.equal((await get('trip=test-join')).status,403);
 email='viewer@example.test';let r=await get('trip=test-join');assert.equal(r.status,200);assert.equal(r.body.editDepartures,false);assert.equal(r.body.editType,false);assert.equal(r.body.suggested,'join');assert.equal(r.body.type,null);
 assert.equal((await post({action:'setType',tripSlug:'test-join',type:'join'})).status,403,'website viewers cannot set the type');
 assert.equal((await post({action:'addDeparture',projectId:'PRJ1',tripSlug:'test-join',date:'2027-02-01'})).status,403,'website viewers cannot add departures');
 email='web@example.test';
 assert.equal((await post({action:'addDeparture',projectId:'PRJ1',tripSlug:'test-join',date:'2027-02-01'})).status,403,'website editors do not change operations');
 r=await post({action:'setType',tripSlug:'test-join',type:'join'});assert.equal(r.status,200);assert.equal(r.body.types['test-join'],'join');
 assert.equal((await post({action:'setType',tripSlug:'test-join',type:'Join Tour'})).status,400);
 assert.equal((await post({action:'setType',tripSlug:'test-join',type:'join'},'https://evil.test')).status,403,'same-origin only');
 // ---- Departures (join tour edit) ----
 email='ops@example.test';
 assert.equal((await post({action:'setType',tripSlug:'test-city',type:'standard'})).status,403,'operations staff do not change website content');
 // Type and date are checked before anything is written.
 r=await post({action:'addDeparture',projectId:'PRJ1',tripSlug:'test-city',date:'2027-02-01'});assert.equal(r.status,400);assert.match(r.body.error,/confirmed as Join tour/,'a trip without a confirmed join type gets no departure');
 r=await post({action:'addDeparture',projectId:'PRJ1',tripSlug:'test-join',date:'2027-03-02'});assert.equal(r.status,400);assert.match(r.body.error,/not one of the trip's dated options \(2026-12-11, 2027-02-01, 2027-03-01\)/);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM project_trip_links').get().n,0,'refused links write nothing');
 r=await post({action:'addDeparture',projectId:'PRJ1',tripSlug:'test-join',date:'2027-02-01',seatsMax:10,seatsMin:4,deadline:'2027-01-25'});assert.equal(r.status,200);assert.equal(r.body.created,true);assert.equal(r.body.departure.stage,'draft','linked as a draft');
 // Before Add date creates a Project: an existing departure, or an unlinked Join Tour Project on the same date, is found first.
 r=await post({action:'checkDeparture',tripSlug:'test-join',date:'2027-02-01'});assert.equal(r.status,200);assert.equal(r.body.existing,'PRJ1');
 r=await post({action:'checkDeparture',tripSlug:'test-join',date:'2027-03-01'});assert.equal(r.status,200);assert.equal(r.body.existing,null);assert.deepEqual(r.body.studio,[{projectId:'PRJ31',name:'Test Join · 1 Mar'}],'link the existing Project instead of duplicating it');
 assert.equal((await post({action:'checkDeparture',tripSlug:'test-join',date:'2027-03-03'})).status,400,'a range end day is refused');
 email='web@example.test';assert.equal((await post({action:'checkDeparture',tripSlug:'test-join',date:'2027-03-01'})).status,403);email='ops@example.test';
 // A past date is saved as history: a record, never on sale.
 r=await post({action:'addDeparture',projectId:'PRJ5',tripSlug:'test-join',date:'2026-12-11',seatsMax:8});assert.equal(r.status,200);assert.equal(r.body.departure.stage,'historical');
 r=await post({action:'addDeparture',projectId:'PRJ2',tripSlug:'test-join',date:'2027-02-01'});assert.equal(r.body.created,false);assert.equal(r.body.departure.projectId,'PRJ1','the second page gets the same Project');
 sql.prepare('INSERT INTO website_orders VALUES (?,?,?,?,?,?)').run('o1','test-join','2027-02-01',3,'paid','new');
 r=await get('trip=test-join');assert.equal(r.body.departures.length,2);assert.equal(r.body.departures[1].paid,3);assert.equal(r.body.departures[1].left,7);assert.equal(r.body.type,'join');
 {const now=r.body.departures.find(d=>d.projectId==='PRJ1'),old=r.body.departures.find(d=>d.projectId==='PRJ5');assert.equal(now.suggestion,'draft');assert.deepEqual(now.activation,[],'seats set: it can be made active');assert.deepEqual(now.warnings,[]);
  assert.equal(old.suggestion,'historical');assert.deepEqual(old.warnings,[]);assert.deepEqual(old.activation,[]);}
 r=await get('project=PRJ1');assert.equal(r.status,200);assert.equal(r.body.tripTitle,'Test Join Tour');assert.equal(r.body.departure.paid,3);assert.deepEqual(r.body.trips.map(t=>t.slug).sort(),['test-city','test-join'],'only trips are offered');
 r=await get('project=PRJ7');assert.equal(r.body.link,null);assert.equal(r.body.departure,null);
 r=await post({action:'updateDeparture',projectId:'PRJ1',expectedRevision:1,changes:{goStatus:'go'}});assert.equal(r.status,400);assert.match(r.body.error,/Only an active departure/);
 r=await post({action:'updateDeparture',projectId:'PRJ1',expectedRevision:1,changes:{stage:'active'}});assert.equal(r.status,200);assert.equal(r.body.departure.stage,'active');
 r=await post({action:'updateDeparture',projectId:'PRJ1',expectedRevision:2,changes:{goStatus:'go'}});assert.equal(r.status,200);assert.equal(r.body.departure.goStatus,'go');
 assert.equal((await post({action:'updateDeparture',projectId:'PRJ1',expectedRevision:1,changes:{goStatus:'no_go'}})).status,409,'stale edits are a conflict');
 assert.equal((await post({action:'updateDeparture',projectId:'PRJ5',expectedRevision:1,changes:{stage:'active'}})).status,400,'history cannot be activated');
 assert.equal((await post({action:'unlink',projectId:'PRJ1'})).body.removed,true);
 assert.equal((await get('project=bad')).status,400);assert.equal((await get('')).status,400);assert.equal((await post({action:'nope'})).status,400);
 // ---- Screens ----
 const manager=fs.readFileSync('app/website/website-manager.tsx','utf8'),editor=fs.readFileSync('app/studio/record-editor.tsx','utf8'),ui=fs.readFileSync('app/website/trip-departures.tsx','utf8');
 assert.match(manager,/draft\.kind === "trip" && !draft\.isNew && draft\.id\.startsWith\("trip:"\) && <TripOperations slug=\{draft\.id\.slice\(5\)\}/,'the trip editor shows operations for the saved trip');
 assert.match(editor,/isTour&&parentTab==='Details'&&<ProjectDeparture projectId=\{target\.record!\.id\}/,'Join Tour Projects show their departure');
 assert.match(ui,/fetch\("\/api\/studio"[\s\S]*"Project Type": "Join Tour"[\s\S]*requestId: crypto\.randomUUID\(\)/,'Add date creates the Project through the shared Studio save');
 assert.match(ui,/existing = data\.departures\.find\(\(item\) => item\.date === draft\.date\)/,'an existing date is opened, not created again');
 assert.doesNotMatch(ui,/window\.confirm|alert\(/,'no browser dialogs');
 assert.ok(ui.indexOf('action: "checkDeparture"')>0&&ui.indexOf('action: "checkDeparture"')<ui.indexOf('await createDepartureProject('),'Add date checks for an existing Project before creating one');
 assert.match(ui,/filter\(\(item\) => item\.type === "join"\)/,'the Project popup offers confirmed join tours only');
 console.log('PASS trip links route: sign-in and page access, website editors set types only, join tour editors change departures only, same-origin, one Project per date from either page, seats from bookings, conflicts as 409, screens in the trip editor and Join Tour popup.');
})().catch(e=>{console.error(e);process.exit(1);});
