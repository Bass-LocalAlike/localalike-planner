// Stage 5: live seats on the public trip page, per trip, off by default. With the switch off, or for a date
// with no departure, nothing changes. With it on, the page shows seats left, full and closed dates can't be
// chosen, and checkout refuses a full or closed departure before any payment. Synthetic data only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sql=new DatabaseSync(':memory:');
sql.exec("CREATE TABLE website_orders(id TEXT PRIMARY KEY, trip_slug TEXT, travel_date TEXT, quantity INTEGER, payment TEXT, handling TEXT)");
const stmt=(q,args=[])=>({bind(...v){return stmt(q,v)},async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}});
const db={prepare:q=>stmt(q),async batch(list){sql.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const mocks={'server-only':{},'cloudflare:workers':{env:{DB:db}}};
const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});const resolve=p=>fs.existsSync(p+'.ts')?p+'.ts':p;new Function('require','module','exports',js)(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(resolve(n.slice(2))):n.startsWith('.')?load(resolve(path.resolve(path.dirname(file),n))):require(n),mod,mod.exports);return mod.exports;}
const TRIP='doi-tung-starry-night',OTHER='bangkok-chinatown-and-yaowarat-street-food-tuk-tuk-tour',TODAY='2026-12-24',ME='staff@example.test';
const order=(id,date,qty,payment)=>sql.prepare('INSERT INTO website_orders VALUES (?,?,?,?,?,?)').run(id,TRIP,date,qty,payment,'new');
(async()=>{
 const live=load('lib/projects/trip-live-seats.ts'),store=load('lib/projects/trip-links-store.ts');
 await store.addDeparture({projectId:'PRJ-A',tripSlug:TRIP,date:'2027-01-25',seatsMax:4,seatsMin:2},ME);
 await store.addDeparture({projectId:'PRJ-B',tripSlug:TRIP,date:'2027-02-14',seatsMax:2},ME);
 await store.addDeparture({projectId:'PRJ-C',tripSlug:TRIP,date:'2027-03-01',seatsMax:10},ME);
 await store.addDeparture({projectId:'PRJ-D',tripSlug:TRIP,date:'2027-01-05',seatsMax:10,deadline:'2026-12-20'},ME);
 await store.addDeparture({projectId:'PRJ-E',tripSlug:TRIP,date:'2027-02-20',seatsMax:10,seatsMin:2},ME);
 // New departures are drafts. A, B and C are made active (each needs both seat numbers); D (deadline passed) and E stay drafts.
 await store.updateDeparture('PRJ-A',{stage:'active'},1,ME,undefined,TODAY);
 await store.updateDeparture('PRJ-B',{seatsMin:1,stage:'active'},1,ME,undefined,TODAY);
 await store.updateDeparture('PRJ-C',{seatsMin:1,stage:'active'},1,ME,undefined,TODAY);
 await assert.rejects(()=>store.updateDeparture('PRJ-D',{seatsMin:1,stage:'active'},1,ME,undefined,TODAY),/booking deadline has passed/);
 {const d=await store.departureAt(TRIP,'2027-03-01');await store.updateDeparture('PRJ-C',{goStatus:'no_go'},d.revision,ME,undefined,TODAY);}
 order('o1','2027-01-25',2,'paid');order('o2','2027-01-25',1,'pending');order('o3','2027-02-14',2,'review');order('o4','2027-01-25',5,'failed');
 // ---- Off by default: nothing changes ----
 assert.equal(await live.liveSeatsOn(TRIP),false);
 assert.equal(await live.publicDepartures(TRIP,TODAY),null,'switch off: the page shows options as always');
 assert.equal(await live.seatCheck(TRIP,'2027-02-14',1,TODAY),'ok','switch off: checkout unchanged even for a full departure');
 // ---- On ----
 await live.setLiveSeats(TRIP,true,ME);assert.equal(await live.liveSeatsOn(TRIP),true);assert.equal(await live.liveSeatsOn(OTHER),false,'per trip');
 const deps=await live.publicDepartures(TRIP,TODAY),at=d=>deps.find(x=>x.date===d);
 assert.deepEqual(at('2027-01-25'),{date:'2027-01-25',left:1,open:true},'paid and held seats count; failed never does');
 assert.deepEqual(at('2027-02-14'),{date:'2027-02-14',left:0,open:false},'full');
 assert.equal(at('2027-03-01').open,false,'a no-go departure is closed');
 assert.equal(at('2027-01-05').open,false,'past the booking deadline is closed');
 assert.equal(await live.seatCheck(TRIP,'2027-01-25',1,TODAY),'ok');
 assert.equal(await live.seatCheck(TRIP,'2027-01-25',2,TODAY),'full','more travellers than seats left');
 assert.equal(await live.seatCheck(TRIP,'2027-02-14',1,TODAY),'full');
 assert.equal(await live.seatCheck(TRIP,'2027-03-01',1,TODAY),'closed');
 assert.equal(await live.seatCheck(TRIP,'2027-01-05',1,TODAY),'closed');
 assert.equal(at('2027-02-20').open,false,'a draft departure is not on sale');
 assert.equal(await live.seatCheck(TRIP,'2027-02-20',1,TODAY),'closed','checkout refuses a draft departure while seats are on');
 assert.equal(await live.seatLimit(TRIP,'2027-02-20'),null,'a draft sets no seat limit');
 assert.equal(await live.seatLimit(TRIP,'2027-01-25'),4,'an active departure does');
 assert.equal(await live.seatCheck(TRIP,'2027-04-01',9,TODAY),'ok','a date with no departure is never refused');
 assert.equal(await live.seatCheck(TRIP,'not-a-date',1,TODAY),'ok');
 // Closed trips for "open to book now": TRIP has 25 Jan open, so it is not closed; OTHER with seats on and no departure is.
 await live.setLiveSeats(OTHER,true,ME);
 assert.deepEqual(await live.closedLiveSeatTrips(TODAY),[OTHER],'a trip with an open date is never listed as closed');
 assert.deepEqual((await live.closedLiveSeatTrips('2027-01-26')).sort(),[OTHER,TRIP].sort(),'after 25 Jan TRIP has only full, no-go and draft dates: both closed');
 await live.setLiveSeats(OTHER,false,ME);assert.deepEqual(await live.closedLiveSeatTrips(TODAY),[],'switch off: never listed');
 await live.setLiveSeats(TRIP,false,ME);assert.equal(await live.publicDepartures(TRIP,TODAY),null,'turning it off restores the page');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM website_orders').get().n,4,'bookings untouched');
 // ---- The page: seat notes on dated options; closed ones can't be picked ----
 const render=fs.readFileSync('lib/website/render.ts','utf8');
 assert.match(render,/function seatNote\(ctx: RenderContext/);assert.match(render,/seat\.closed \? " disabled"/);assert.equal(at("2027-02-20").draft,true);
 // ---- Wiring ----
 const route=fs.readFileSync('app/site/[[...path]]/route.ts','utf8'),checkout=fs.readFileSync('lib/website/checkout.ts','utf8'),api=fs.readFileSync('app/api/trip-links/route.ts','utf8');
 assert.match(route,/const departures = [^\n]*publicDepartures\(parts\[2\], today\)\.catch\(\(\) => null\)/,'a storage problem shows the page as before');
 assert.match(route,/const closedTrips = departures && !departures\.some\(\(d\) => d\.open\) \? await closedLiveSeatTrips\(today\)\.catch\(\(\) => null\) : null/,'closed trips are read only when nothing is open, and a problem suggests nothing');
 assert.match(checkout,/seatCheck\(trip\.slug, quote\.travelDate, quote\.quantity, today\)\.catch\(\(\) => "ok"\)\) !== "ok"\) return back\("gone"\)/,'refused before the order or payment is made');
 assert.ok(checkout.indexOf('seatCheck(')<checkout.indexOf('createOrder('),'the seat check comes before the order');
 assert.match(api,/case "setLiveSeats": \{\s*\/\/[^\n]*\n\s*if \(!who\.editType\) return refuse/,'Sales edit access only');
 console.log('PASS trip live seats: off by default and per trip, seats left from paid and held bookings, full, no-go and past-deadline dates closed, checkout refuses them before any order, dates without a departure unchanged.');
})().catch(e=>{console.error(e);process.exit(1);});
