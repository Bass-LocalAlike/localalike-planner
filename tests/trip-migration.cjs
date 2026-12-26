// Stage 4: bringing existing trips onto the model. Dry run first; Apply writes only the decided trip types for
// trips with no confirmed type, never overwrites a confirmed one, and a second run writes nothing. Join Tour
// Projects without a trip, paid upcoming bookings with no departure, and dates still in options are reported,
// never matched automatically. Synthetic data only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sql=new DatabaseSync(':memory:');
sql.exec("CREATE TABLE website_orders(id TEXT PRIMARY KEY, trip_slug TEXT, travel_date TEXT, quantity INTEGER, payment TEXT, handling TEXT)");
const stmt=(q,args=[])=>({bind(...v){return stmt(q,v)},async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}});
const db={prepare:q=>stmt(q),async batch(list){sql.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const mocks={'server-only':{},'cloudflare:workers':{env:{DB:db}},'@/lib/website/model':{}};
const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});const resolve=p=>fs.existsSync(p+'.ts')?p+'.ts':p;new Function('require','module','exports',js)(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(resolve(n.slice(2))):n.startsWith('.')?load(resolve(path.resolve(path.dirname(file),n))):require(n),mod,mod.exports);return mod.exports;}
const JOIN='doi-tung-starry-night',STD='bangkok-chinatown-and-yaowarat-street-food-tuk-tuk-tour',STD2='bangkok-night-walk-perfect-strangers-tuk-tuk-and-secret-bar';
const CP12='join-tour-ban-chulabhorn-phatthana-12-from-jungle-to-peace-3-days-2-nights';
const trips=[{slug:CP12,title:'Test Chulabhorn 12',options:[{label:'12-14 December 2026',price:1},{label:'9-11 January 2027',price:1},{label:'13-15 February 2027',price:1}]},{slug:JOIN,title:'Test Stargazing',options:[{label:'25 January 2027',price:1},{label:'2027-02-14 sunset',price:1},{label:'1 June 2026',price:1},{label:'Group of 4',price:1}]},{slug:STD,title:'Test Chinatown',options:[]},{slug:STD2,title:'Test Night Walk',options:[]},{slug:'a-new-trip',title:'Test New Trip',options:[]}];
const studio=async b=>{assert.equal(b.action,'v4.studio');return {tables:{Project:{schema:{headers:['Project ID','Project Name','Project Type','Departure Date']},rows:[{id:'PRJ1',values:['PRJ1','Old stargazing date','Join Tour','2027-01-25']},{id:'PRJ2',values:['PRJ2','Past join tour','Join Tour','2026-01-01']},{id:'PRJ3',values:['PRJ3','Marketing campaign','Project','']},{id:'PRJ4',values:['PRJ4','Linked departure','Join Tour','2027-03-01']}]}}};};
const TODAY='2026-12-24',ME='admin@example.test';
(async()=>{
 const mig=load('lib/projects/trip-migration.ts'),store=load('lib/projects/trip-links-store.ts');
 // ---- Decisions: the 15 inventory trips, 4 join and 11 standard ----
 const decided=Object.values(mig.DECIDED_TYPES);assert.equal(decided.length,15);assert.equal(decided.filter(t=>t==='join').length,4);assert.equal(decided.filter(t=>t==='standard').length,11);
 assert.equal(mig.optionDay('25 December 2026'),'2026-12-25');assert.equal(mig.optionDay('3 Feb 2027 morning'),'2027-02-03');assert.equal(mig.optionDay('2027-02-14 sunset'),'2027-02-14');
 assert.equal(mig.optionDay('Group of 4'),null);assert.equal(mig.optionDay('31 February 2027'),null);assert.equal(mig.optionDay('5 Smarch 2027'),null);
 // ---- State before ----
 await store.setTripType(STD2,'join',ME);// staff already confirmed something different
 await store.addDeparture({projectId:'PRJ4',tripSlug:JOIN,date:'2027-03-01'},ME);
 sql.prepare('INSERT INTO website_orders VALUES (?,?,?,?,?,?)').run('o1',JOIN,'2027-01-25',2,'paid','new');
 sql.prepare('INSERT INTO website_orders VALUES (?,?,?,?,?,?)').run('o2',JOIN,'2027-01-25',1,'review','new');
 sql.prepare('INSERT INTO website_orders VALUES (?,?,?,?,?,?)').run('o3',JOIN,'2027-03-01',1,'paid','new');// has a departure
 sql.prepare('INSERT INTO website_orders VALUES (?,?,?,?,?,?)').run('o4',JOIN,'2026-11-01',1,'paid','new');// past
 sql.prepare('INSERT INTO website_orders VALUES (?,?,?,?,?,?)').run('o5',JOIN,'2027-01-26',1,'pending','new');// unpaid
 sql.prepare('INSERT INTO website_orders VALUES (?,?,?,?,?,?)').run('o6',STD,'2027-01-26',1,'paid','new');// standard: no departure needed
 // ---- Dry run writes nothing ----
 const before=sql.prepare('SELECT COUNT(*) n FROM trip_types').get().n;
 let plan=await mig.migrationPlan(trips,studio,TODAY);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM trip_types').get().n,before,'a dry run writes nothing');
 const step=s=>plan.types.find(t=>t.slug===s);
 assert.equal(step(JOIN).action,'set');assert.equal(step(CP12).action,'set');assert.equal(step(STD).action,'set');assert.equal(step(STD2).action,'differs');assert.equal(step('a-new-trip').action,'not_decided');
 assert.deepEqual(plan.unlinkedJoinProjects.map(p=>p.projectId),['PRJ1'],'linked, past and non-join Projects are left out');
 assert.deepEqual(plan.ordersWithoutDeparture,[{tripSlug:JOIN,title:'Test Stargazing',date:'2027-01-25',orders:2,travellers:3}],'paid upcoming join bookings only, grouped by date');
 assert.deepEqual(plan.optionDates,[{tripSlug:CP12,title:'Test Chulabhorn 12',dates:['2027-01-09','2027-02-13']},{tripSlug:JOIN,title:'Test Stargazing',dates:['2027-01-25','2027-02-14']}],'a range means its start day (9 and 13, not 11 and 15); past ranges are left out');
 // ---- Apply: decided types only, confirmed ones kept, then nothing more ----
 // Selective Apply: Stargazing is left unticked and keeps no type.
 assert.equal(mig.selection(['ok-slug','ok-slug']).length,1);assert.equal(mig.selection('x'),null);assert.equal(mig.selection(['bad slug']),null);
 let r=await mig.applyMigration(trips,studio,TODAY,ME,[STD,CP12]);
 assert.deepEqual(r.written.map(w=>[w.slug,w.type]).sort(),[[CP12,'join'],[STD,'standard']].sort());
 assert.equal((await store.tripTypes())[JOIN],undefined,'an unticked decided trip keeps no type');
 assert.equal(r.plan.types.find(t=>t.slug===JOIN).action,'set','and is still offered next time');
 r=await mig.applyMigration(trips,studio,TODAY,ME,[STD,CP12]);assert.equal(r.written.length,0,'the same selection again writes nothing');
 r=await mig.applyMigration(trips,studio,TODAY,ME);
 assert.deepEqual(r.written.map(w=>[w.slug,w.type]),[[JOIN,'join']]);
 const types=await store.tripTypes();assert.equal(types[STD2],'join','a confirmed type is never overwritten');assert.equal(types['a-new-trip'],undefined,'undecided trips are not swept in');
 assert.equal(r.plan.types.filter(t=>t.action==='set').length,0);
 r=await mig.applyMigration(trips,studio,TODAY,ME);assert.equal(r.written.length,0,'a second run writes nothing');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM project_trip_links').get().n,1,'no links are made automatically');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM website_orders').get().n,6,'bookings untouched');
 // ---- Wiring ----
 const route=fs.readFileSync('app/api/trip-links/route.ts','utf8'),src=fs.readFileSync('lib/projects/trip-migration.ts','utf8');
 assert.match(route,/case "migration": \{[\s\S]*pageAccess\(actor, "workspace\.projects"\)\)\.edit\) return refuse[\s\S]*if \(body\.apply === true\) \{[\s\S]*const only = selection\(body\.only\);\s*if \(!only \|\| !only\.length\) return NextResponse\.json\(\{ error: "Tick the trips to save\." \}, \{ status: 400[\s\S]*applyMigration\(all, studio, today\(\), actor, only\)/,'apply only on request, organisation project editors only, ticked trips only');
 const ui=fs.readFileSync('app/website/trip-departures.tsx','utf8');
 assert.match(ui,/only: chosen\.map\(\(step\) => step\.slug\)/,'the screen sends the ticked trips');
 assert.match(ui,/type="checkbox" checked=\{!skipped\.has\(step\.slug\)\}/,'one tick box per trip');
 assert.doesNotMatch(src,/v4\.writeRecord|INSERT INTO website_orders|UPDATE website_orders|addDeparture|linkProposal|sendMail|notify/,'the migration never writes Projects, bookings or links, and sends nothing');
 console.log('PASS trip migration: dry run writes nothing, Apply saves only decided types for trips without one, confirmed types kept, second run writes nothing, unlinked Join Tour Projects, paid bookings without a departure and option dates are reported, never matched automatically.');
})().catch(e=>{console.error(e);process.exit(1);});
