// Trip types on the shared Project model (Stage 1): link tables between Projects, website trips, dates and
// requests. One departure per trip and date, seats counted from bookings, staff-only go decisions, conflict
// checks, unlinking leaves Projects and bookings alone. Synthetic data only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sql=new DatabaseSync(':memory:');
sql.exec("CREATE TABLE website_orders(id TEXT PRIMARY KEY, trip_slug TEXT, travel_date TEXT, quantity INTEGER, payment TEXT, handling TEXT)");
const stmt=(q,args=[])=>({bind(...v){return stmt(q,v)},async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}});
// D1 runs a batch as one transaction; so does this stand-in.
const db={prepare:q=>stmt(q),async batch(list){sql.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const mocks={'server-only':{},'cloudflare:workers':{env:{DB:db}}};
const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});const resolve=p=>fs.existsSync(p+'.ts')?p+'.ts':p;new Function('require','module','exports',js)(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(resolve(n.slice(2))):n.startsWith('.')?load(resolve(path.resolve(path.dirname(file),n))):require(n),mod,mod.exports);return mod.exports;}
const order=(id,slug,date,quantity,payment,handling='new')=>sql.prepare('INSERT INTO website_orders VALUES (?,?,?,?,?,?)').run(id,slug,date,quantity,payment,handling);
(async()=>{
 const model=load('lib/projects/trip-links-model.ts'),store=load('lib/projects/trip-links-store.ts');
 const SLUG='test-join-tour',ME='staff@example.test';

 // ---- Rules ----
 assert.throws(()=>model.cleanDeparture({projectId:'X1',tripSlug:SLUG,date:'2027-02-01'}),/Project ID/);
 assert.throws(()=>model.cleanDeparture({projectId:'PRJ1',tripSlug:'Bad Slug',date:'2027-02-01'}),/website trip/);
 assert.throws(()=>model.cleanDeparture({projectId:'PRJ1',tripSlug:SLUG,date:'2027-02-30'}),/travel date/);
 assert.throws(()=>model.cleanDeparture({projectId:'PRJ1',tripSlug:SLUG,date:'2027-02-01',seatsMin:9,seatsMax:4}),/Minimum seats/);
 assert.throws(()=>model.cleanDeparture({projectId:'PRJ1',tripSlug:SLUG,date:'2027-02-01',seatsMax:1.5}),/whole number/);
 assert.throws(()=>model.cleanDeparture({projectId:'PRJ1',tripSlug:SLUG,date:'2027-02-01',deadline:'2027-02-02'}),/after the travel date/);
 assert.equal(model.cleanDeparture({projectId:'PRJ1',tripSlug:SLUG,date:'2027-02-01'}).deadline,'2027-02-01','deadline defaults to the travel date');
 assert.deepEqual(model.seatsFor([{payment:'paid',handling:'new',quantity:2},{payment:'review',handling:'confirmed',quantity:1},{payment:'pending',handling:'new',quantity:3},{payment:'paid',handling:'cancelled',quantity:5},{payment:'expired',handling:'new',quantity:4},{payment:'failed',handling:'new',quantity:1},{payment:'contract',handling:'new',quantity:2},{payment:'contract',handling:'cancelled',quantity:9}]),{paid:3,held:3,contract:2},'paid, held and contract seats counted from bookings; cancelled, expired and failed never count');
 assert.equal(model.seatsLeft(10,{paid:3,held:3}),4);assert.equal(model.seatsLeft(4,{paid:3,held:3}),0);assert.equal(model.seatsLeft(10,{paid:3,held:3,contract:2}),2,'a contract booking takes its seats');assert.equal(model.seatsLeft(null,{paid:3,held:0}),null);
 const d={seatsMin:4,deadline:'2027-01-25',goStatus:'open'};
 assert.equal(model.goSuggestion(d,4,'2027-01-20'),'minimum_reached');
 assert.equal(model.goSuggestion(d,2,'2027-01-20'),'waiting');
 assert.equal(model.goSuggestion(d,2,'2027-01-26'),'below_minimum_after_deadline');
 assert.equal(model.goSuggestion({...d,goStatus:'go'},0,'2027-01-26'),'decided','a staff decision is never overridden');
 assert.equal(model.goSuggestion({...d,seatsMin:null},9,'2027-01-20'),'minimum_missing','a missing minimum is never shown as reached');
 assert.equal(model.goSuggestion({...d,stage:'draft'},9,'2027-01-20'),'draft');
 assert.equal(model.goSuggestion({...d,stage:'active'},4,'2027-01-20'),'minimum_reached');
 // Type and date: a confirmed join tour, on one of its dated options (start day of a range).
 const days=model.tripOptionDays([{label:'9-11 January 2027'},{label:'13 - 15 February 2027'},{label:'Activities Only'},{label:'9-11 January 2027'}]);
 assert.deepEqual(days,['2027-01-09','2027-02-13'],'start days, no duplicates, undated options ignored');
 assert.doesNotThrow(()=>model.checkDepartureTarget({type:'join',optionDays:days,date:'2027-01-09'}));
 assert.throws(()=>model.checkDepartureTarget({type:null,optionDays:days,date:'2027-01-09'}),/confirmed as Join tour/,'an unclassified trip gets no departure');
 assert.throws(()=>model.checkDepartureTarget({type:'standard',optionDays:days,date:'2027-01-09'}),/confirmed as Join tour/);
 assert.throws(()=>model.checkDepartureTarget({type:'join',optionDays:days,date:'2027-01-10'}),/not one of the trip's dated options \(2027-01-09, 2027-02-13\)/,'a range end day is not a departure day');
 assert.throws(()=>model.checkDepartureTarget({type:'join',optionDays:[],date:'2027-01-09'}),/no dated options/);
 assert.equal(model.initialStage('2027-01-09','2026-12-26'),'draft');assert.equal(model.initialStage('2026-12-25','2026-12-26'),'historical');assert.equal(model.initialStage('2026-12-26','2026-12-26'),'historical');
 const draftDep={date:'2027-01-23',deadline:'2027-01-23',seatsMax:null,seatsMin:null,stage:'draft'};
 assert.deepEqual(model.activationProblems(draftDep,'2026-12-26'),['Set the maximum seats.','Set the minimum to go ahead.']);
 assert.deepEqual(model.activationProblems({...draftDep,seatsMax:12,seatsMin:4,deadline:'2027-01-16'},'2026-12-26'),[],'complete and in the future: can be made active');
 assert.deepEqual(model.activationProblems({...draftDep,seatsMax:12,seatsMin:4,deadline:'2027-01-16'},'2027-01-17'),['The booking deadline has passed.']);
 assert.deepEqual(model.activationProblems({...draftDep,seatsMax:12,seatsMin:4},'2027-01-23'),['The travel date has passed.']);
 assert.deepEqual(model.departureWarnings(draftDep),['No maximum seats set.','No minimum to go ahead set.','The booking deadline is the travel date.']);
 assert.deepEqual(model.departureWarnings({...draftDep,stage:'historical'}),[],'history carries no to-do warnings');
 assert.equal(model.suggestTripType({booking:'enquiry'}),'private');
 assert.equal(model.suggestTripType({booking:'online',perPerson:true}),'join');
 assert.equal(model.suggestTripType({booking:'online',minimum:4}),'join');
 assert.equal(model.suggestTripType({booking:'online',perPerson:false}),'standard');

 // ---- A departure from either page: one date, one Project ----
 let r=await store.addDeparture({projectId:'PRJ901',tripSlug:SLUG,date:'2027-02-01',seatsMax:10,seatsMin:4,deadline:'2027-01-25'},ME);
 assert.equal(r.created,true);assert.equal(r.departure.goStatus,'open');assert.equal(r.departure.revision,1);
 r=await store.addDeparture({projectId:'PRJ902',tripSlug:SLUG,date:'2027-02-01',seatsMax:12},ME);
 assert.equal(r.created,false,'the same trip and date returns the existing departure');assert.equal(r.departure.projectId,'PRJ901');
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM project_trip_links").get().n,1,'nothing written for the duplicate');
 await assert.rejects(()=>store.addDeparture({projectId:'PRJ901',tripSlug:SLUG,date:'2027-03-01'},ME),/already linked/,'a Project is one departure');
 assert.throws(()=>sql.prepare("INSERT INTO project_trip_links VALUES ('PRJ903','join',?,'2027-02-01','',1,'x','x')").run(SLUG),/UNIQUE/,'the database itself refuses a second departure on one date');
 assert.equal((await store.addDeparture({projectId:'PRJ904',tripSlug:SLUG,date:'2027-03-01'},ME)).created,true,'another date is another Project');

 // ---- Seats from bookings ----
 order('o1',SLUG,'2027-02-01',2,'paid');order('o2',SLUG,'2027-02-01',1,'pending');order('o3',SLUG,'2027-02-01',3,'paid','cancelled');order('o4',SLUG,'2027-02-01',2,'expired');order('o5',SLUG,'2027-03-01',1,'review');order('o6','other-trip','2027-02-01',9,'paid');
 let list=await store.departuresForTrip(SLUG);
 assert.deepEqual(list.map(x=>[x.date,x.paid,x.held,x.left]),[['2027-02-01',2,1,7],['2027-03-01',1,0,null]],'soonest first; other trips and dates never mix in');

 // ---- Changes: staff decide go / no-go, conflicts are refused ----
 await assert.rejects(()=>store.updateDeparture('PRJ901',{seatsMax:8},5,ME),/Someone else changed/);
 assert.equal((await store.departureAt(SLUG,'2027-02-01')).stage,'draft','a new future departure is a draft, never active');
 await assert.rejects(()=>store.updateDeparture('PRJ901',{goStatus:'go'},1,ME),/Only an active departure can go ahead/,'a draft cannot be marked as going ahead');
 let dep=await store.updateDeparture('PRJ901',{seatsMax:8,stage:'active'},1,ME,undefined,'2027-01-20');
 dep=await store.updateDeparture('PRJ901',{goStatus:'go'},2,ME,undefined,'2027-01-20');
 assert.equal(dep.seatsMax,8);assert.equal(dep.seatsMin,4,'unchanged fields stay');assert.equal(dep.goStatus,'go');assert.equal(dep.stage,'active');assert.equal(dep.revision,3);
 await assert.rejects(()=>store.updateDeparture('PRJ901',{goStatus:'cancelled'},3,ME),/Unknown departure status/);
 await assert.rejects(()=>store.updateDeparture('PRJ901',{seatsMin:20},3,ME),/Minimum seats/);
 await assert.rejects(()=>store.updateDeparture('PRJ901',{seatsMax:null},3,ME,undefined,'2027-01-20'),/Set the maximum seats/,'an active departure keeps its seat numbers');
 await assert.rejects(()=>store.updateDeparture('PRJ901',{stage:'historical'},3,ME),/draft or active/,'history is never set by hand');
 assert.equal((await store.departureAt(SLUG,'2027-02-01')).revision,3,'a refused change writes nothing');
 // PRJ904 has no seats: it cannot be made active.
 await assert.rejects(()=>store.updateDeparture('PRJ904',{stage:'active'},1,ME,undefined,'2027-01-20'),/Set the maximum seats\. Set the minimum to go ahead\./);
 assert.equal((await store.departureAt(SLUG,'2027-03-01')).stage,'draft');

 // ---- History: a past date is kept as a record, never active, never changed ----
 r=await store.addDeparture({projectId:'PRJ906',tripSlug:SLUG,date:'2026-12-11',seatsMax:10,seatsMin:2},ME,undefined,'2026-12-26');
 assert.equal(r.departure.stage,'historical','a past date is saved as history');
 assert.equal(model.goSuggestion(r.departure,0,'2026-12-26'),'historical','history never suggests that the trip ran');
 await assert.rejects(()=>store.updateDeparture('PRJ906',{stage:'active'},1,ME),/kept as history/);
 await assert.rejects(()=>store.updateDeparture('PRJ906',{goStatus:'go'},1,ME),/kept as history/);
 await assert.rejects(()=>store.updateDeparture('PRJ906',{seatsMax:12},1,ME),/kept as history/);
 assert.equal((await store.addDeparture({projectId:'PRJ907',tripSlug:SLUG,date:'2026-12-26'},ME,undefined,'2026-12-26')).departure.stage,'historical','today counts as past');
 // A departure saved before stages existed (no stage row) keeps working as active.
 sql.prepare("INSERT INTO project_trip_links VALUES ('PRJ908','join',?,'2027-04-01','',1,'x','x')").run(SLUG);sql.prepare("INSERT INTO project_departures VALUES ('PRJ908',10,2,'2027-03-25','open')").run();
 assert.equal((await store.departureAt(SLUG,'2027-04-01')).stage,'active');
 await assert.rejects(()=>store.updateDeparture('PRJ999',{seatsMax:8},1,ME),/not a join-tour departure/);

 // ---- Private tour: proposal Project linked to a request ----
 let p=await store.linkProposal('PRJ950','req-123',ME);assert.equal(p.type,'private');assert.equal(p.requestId,'req-123');
 assert.equal((await store.linkProposal('PRJ950','req-123',ME)).revision,1,'linking again is a no-op');
 await assert.rejects(()=>store.linkProposal('PRJ950','req-999',ME),/already linked/);
 await assert.rejects(()=>store.linkProposal('PRJ901','req-1',ME),/already linked/);

 // ---- Trip types: staff-confirmed review list ----
 await store.setTripType(SLUG,'join',ME);await store.setTripType('a-standard-trip','standard',ME);await store.setTripType(SLUG,'join',ME);
 assert.deepEqual(await store.tripTypes(),{[SLUG]:'join','a-standard-trip':'standard'});
 await assert.rejects(()=>store.setTripType(SLUG,'Join Tour',ME),/standard, join or private/);

 // ---- Unlinking removes only the link and its details ----
 assert.equal(await store.unlinkProject('PRJ901'),true);
 assert.equal(await store.linkFor('PRJ901'),null);assert.equal(sql.prepare("SELECT COUNT(*) n FROM project_departures WHERE project_id='PRJ901'").get().n,0);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM website_orders").get().n,6,'bookings untouched');
 assert.equal((await store.addDeparture({projectId:'PRJ905',tripSlug:SLUG,date:'2027-02-01'},ME)).created,true,'the date is free again');
 assert.equal(await store.unlinkProject('PRJ999'),false);

 // ---- Boundaries: additive tables only ----
 const src=fs.readFileSync('lib/projects/trip-links-store.ts','utf8');
 assert.doesNotMatch(src,/callStudio|v4\.writeRecord|website_orders\s+SET|INSERT INTO website_orders|DELETE FROM website_orders|website_content/,'never writes the Sheet, bookings or website content');
 console.log('PASS trip project links: departure rules, one Project per trip and date (also in the database), seats from paid/held bookings only, staff-only go decisions, revision conflicts, proposal links, confirmed trip types, unlink leaves Projects and bookings, additive tables only.');
})().catch(e=>{console.error(e);process.exit(1);});
