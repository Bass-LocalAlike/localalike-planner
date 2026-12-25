// Stage 3: "Add to Sales" creates the Project for Standard trip bookings and Private tour requests, behind
// switches that are off by default and accept only a Project type from the Sheet's own dropdown. Join tour
// bookings only point at their departure. Failures never block the Sales booking. Synthetic data only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sql=new DatabaseSync(':memory:');
const stmt=(q,args=[])=>({bind(...v){return stmt(q,v)},async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}});
const db={prepare:q=>stmt(q),async batch(list){sql.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const levels={'admin@example.test':{'workspace.projects':{view:true,edit:true}},'sales@example.test':{}};
const mocks={'server-only':{},'cloudflare:workers':{env:{DB:db}},'@/lib/access':{pageAccess:async(e,k)=>levels[e]?.[k]||{view:false,edit:false}}};
const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});const resolve=p=>fs.existsSync(p+'.ts')?p+'.ts':p;new Function('require','module','exports',js)(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(resolve(n.slice(2))):n.startsWith('.')?load(resolve(path.resolve(path.dirname(file),n))):require(n),mod,mod.exports);return mod.exports;}
// A Studio stand-in: the Project Type dropdown, and created Projects.
const writes=[];let failNext=false,next=700;
const studio=async b=>{if(b.action==='v3.schema')return {fields:[{name:'Project Type',options:['Project','Join Tour','Tour Booking']}]};if(b.action==='v4.writeRecord'){if(failNext){failNext=false;return {ok:false,error:'Sheet busy'};}writes.push(b);return {ok:true,id:'PRJ'+(next++)};}throw Error('Unexpected '+b.action);};
const ME='admin@example.test';
(async()=>{
 const auto=load('lib/projects/trip-auto.ts'),store=load('lib/projects/trip-links-store.ts');
 // ---- Switches: off by default; only a Sheet dropdown value; never Join Tour ----
 let s=await auto.autoSettings();assert.equal(s.standard.enabled,false);assert.equal(s.private.enabled,false);
 await assert.rejects(()=>auto.saveAutoSetting('standard',{enabled:true},ME,studio),/Choose the Project type/);
 await assert.rejects(()=>auto.saveAutoSetting('standard',{enabled:true,projectType:'Standard Trip'},ME,studio),/not in the Project Sheet/);
 await assert.rejects(()=>auto.saveAutoSetting('standard',{enabled:true,projectType:'Join Tour'},ME,studio),/kept for join-tour/);
 await assert.rejects(()=>auto.saveAutoSetting('join',{enabled:true,projectType:'Project'},ME,studio),/Only Standard trips and Private tours/);
 assert.deepEqual(await auto.projectTypeChoices(studio),['Project','Join Tour','Tour Booking']);
 assert.equal(await auto.mayCreateProjects('admin@example.test'),true);assert.equal(await auto.mayCreateProjects('sales@example.test'),false);

 // ---- Orders ----
 const order={id:'ord-1',tripSlug:'test-city',tripTitle:'Test City Walk',travelDate:'2027-03-02',quantity:2,customerName:'=Test Customer'};
 let r=await auto.projectForOrder(order,ME,studio);assert.match(r.skipped,/type is not confirmed/,'no confirmed type: nothing happens');
 await store.setTripType('test-city','standard',ME);await store.setTripType('test-join','join',ME);
 r=await auto.projectForOrder(order,ME,studio);assert.match(r.skipped,/switched off/);assert.equal(writes.length,0,'switch off: no Project');
 s=await auto.saveAutoSetting('standard',{enabled:true,projectType:'Tour Booking'},ME,studio);assert.equal(s.enabled,true);assert.equal(s.projectType,'Tour Booking');
 r=await auto.projectForOrder(order,ME,studio);assert.equal(r.created,true);assert.equal(r.kind,'standard');
 const w=writes.at(-1);assert.equal(w.sheet,'Project');assert.equal(w.changes['Project Type'],'Tour Booking');assert.equal(w.requestId,'trip-order-ord-1');assert.equal(w.changes['Start Date'],'2027-03-02');
 assert.doesNotMatch(w.changes['Project Name'],/^=/,'no formula injection');assert.match(w.changes['Project Name'],/Test City Walk · Test Customer · 2 Mar 2027/);
 r=await auto.projectForOrder(order,ME,studio);assert.equal(r.created,false);assert.equal(r.projectId,'PRJ700');assert.equal(writes.length,1,'adding to Sales again never makes a second Project');
 // Someone else linked the same order a moment earlier: theirs stands, ours is named.
 sql.prepare("INSERT INTO project_trip_links VALUES ('PRJ650','standard','test-city','2027-03-03','ord-2',1,'x','x')").run();
 const before=writes.length;
 // (simulate the race: the existence check misses, the insert is ignored)
 r=await auto.projectForOrder({...order,id:'ord-2'},ME,studio);assert.equal(r.projectId,'PRJ650','already linked: returned, nothing created');assert.equal(writes.length,before);
 failNext=true;r=await auto.projectForOrder({...order,id:'ord-3'},ME,studio);assert.match(r.warning,/Added to Sales, but the Project was not created: Sheet busy/,'a Studio failure is reported, not thrown');
 assert.throws(()=>sql.prepare("INSERT INTO project_trip_links VALUES ('PRJ651','standard','test-city','2027-03-03','ord-2',1,'x','x')").run(),/UNIQUE/,'one Project per order, enforced by the database');
 // Join tour: counted in the departure, never a new Project.
 r=await auto.projectForOrder({...order,id:'ord-4',tripSlug:'test-join'},ME,studio);assert.match(r.skipped,/No departure Project/);
 await store.addDeparture({projectId:'PRJ900',tripSlug:'test-join',date:'2027-03-02'},ME);
 const count=writes.length;r=await auto.projectForOrder({...order,id:'ord-4',tripSlug:'test-join'},ME,studio);assert.deepEqual(r,{projectId:'PRJ900',created:false,kind:'join'});assert.equal(writes.length,count);
 // Switch off again: no more Projects.
 await auto.saveAutoSetting('standard',{enabled:false,projectType:'Tour Booking'},ME,studio);
 assert.match((await auto.projectForOrder({...order,id:'ord-5'},ME,studio)).skipped,/switched off/);

 // ---- Private requests ----
 const request={id:'req-1',title:'Private Chiang Mai trip',name:'Test Customer',day:'2027-04-01',guests:4};
 assert.match((await auto.projectForRequest(request,ME,studio)).skipped,/switched off/);
 await auto.saveAutoSetting('private',{enabled:true,projectType:'Project'},ME,studio);
 r=await auto.projectForRequest(request,ME,studio);assert.equal(r.created,true);assert.equal(r.kind,'private');assert.equal(writes.at(-1).requestId,'trip-request-req-1');
 assert.equal(sql.prepare("SELECT request_id FROM project_proposals WHERE project_id=?").get(r.projectId).request_id,'req-1');
 assert.equal((await auto.projectForRequest(request,ME,studio)).created,false,'once per request');

 // ---- Wiring ----
 const orders=fs.readFileSync('app/api/website/orders/route.ts','utf8'),requests=fs.readFileSync('app/api/website/requests/route.ts','utf8'),links=fs.readFileSync('app/api/trip-links/route.ts','utf8');
 assert.match(orders,/const booking=await acceptOrder\(user\.email,body\.id\)[\s\S]*mayCreateProjects\(user\.email\)[\s\S]*projectForOrder\(/,'the order Project follows the Sales booking, for people who may create Projects');
 assert.match(requests,/!\["private", "corporate"\]\.includes\(l\.kind\) \? null : !\(await mayCreateProjects\(user\.email\)\)[\s\S]*projectForRequest\(/,'only private and business requests get a proposal Project');
 assert.doesNotMatch(fs.readFileSync('lib/website/orders.ts','utf8'),/trip-auto|projectFor/,'payments never create Projects');
 assert.doesNotMatch(fs.readFileSync('app/api/site/requests/route.ts','utf8'),/trip-auto|projectFor/,'public forms never create Projects');
 assert.match(links,/case "setAutoSetting": \{\s*if \(!\(await pageAccess\(actor, "workspace\.projects"\)\)\.edit\) return refuse/,'switches need organisation project edit access');
 console.log('PASS trip auto projects: switches off by default, Sheet dropdown types only (never Join Tour), Standard bookings and Private requests get one Project each from Add to Sales, join bookings point at their departure, duplicates refused, failures reported without blocking Sales, payments and public forms never create Projects.');
})().catch(e=>{console.error(e);process.exit(1);});
