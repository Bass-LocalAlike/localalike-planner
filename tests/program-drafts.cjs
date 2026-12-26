// Draft programs from a website trip (Chulabhorn masters, 26 Dec 2026): copied from the trip's own content, rates held
// (none invented), never published, quoted or listed on the website until rates are confirmed. Synthetic data only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sql=new DatabaseSync(':memory:');
sql.exec(fs.readFileSync('db/tour-programs.sql','utf8'));
const stmt=(q,args=[])=>({bind(...v){return stmt(q,v)},async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}});
const db={prepare:q=>stmt(q)};
const mocks={'server-only':{},'cloudflare:workers':{env:{DB:db}}};
const cache=new Map();function load(file){if(file.endsWith('.json'))return require(path.resolve(file));file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});const resolve=p=>fs.existsSync(p+'.ts')?p+'.ts':p;new Function('require','module','exports',js)(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(resolve(n.slice(2))):n.startsWith('.')?load(resolve(path.resolve(path.dirname(file),n))):require(n),mod,mod.exports);return mod.exports;}
(async()=>{
 const drafts=load('lib/programs/program-drafts.ts'),lib=load('lib/website/programs.ts');
 const trip={slug:'test-community-3d2n',title:'Test Community 3 Days 2 Nights',kind:'Join Tour',region:'',place:'',description:'Day 1 ...\nDay 2 ...\nDay 3 ...',images:['https://img.example.test/a.jpg','https://img.example.test/b.jpg'],
  options:[{label:'5-7 December 2026',price:5335},{label:'23-25 January 2027',price:5335},{label:'20-22 February 2027',price:5335}],priceFrom:5335,currency:'THB',bookingUrl:'',booking:'online',perPerson:true,published:true,order:1,optionName:'Date'};
 const before=JSON.stringify(trip);

 // ---- Drafted from the trip's own content; rates held ----
 const p=drafts.draftProgramFromTrip(trip,[],'group-'+'a'.repeat(32));
 assert.equal(p.title,trip.title);assert.equal(p.description,trip.description,'the itinerary is copied as it is');
 assert.deepEqual(p.variants,[],'no rates or costs are invented');
 assert.deepEqual([p.start,p.end],['2026-12-05','2027-02-20'],'dates come from the trip options (start days)');
 assert.deepEqual(p.images,['https://img.example.test/a.jpg']);assert.equal(p.source,'trip:'+trip.slug);
 assert.equal([p.place,p.region].join('|'),'|','an empty place stays empty: nothing is guessed');
 assert.equal(JSON.stringify(trip),before,'the website trip is not changed');
 assert.equal(lib.rated(p),false);
 assert.throws(()=>drafts.draftProgramFromTrip(trip,[{source:'trip:'+trip.slug}],'group-x'),/already exists/,'one program per trip');
 assert.throws(()=>drafts.draftProgramFromTrip({...trip,options:[{label:'Activities Only',price:1650}]},[],'group-x'),/no dated options/);

 // ---- Never listed publicly or quoted without rates, even if marked published ----
 const rated={slug:'group-01',title:'Rated',place:'X',region:'Y',description:'d',images:[],variants:[{label:'Meet up',bands:['2-3'],prices:[2000]}],start:'2026-11-01',end:'2027-10-31'};
 sql.prepare('INSERT INTO tour_programs(slug,record,published) VALUES(?,?,1)').run(rated.slug,JSON.stringify(rated));
 sql.prepare('INSERT INTO tour_programs(slug,record,published) VALUES(?,?,0)').run(p.slug,JSON.stringify(p));
 sql.prepare('INSERT INTO tour_programs(slug,record,published) VALUES(?,?,1)').run('group-unrated-marked',JSON.stringify({...p,slug:'group-unrated-marked'}));
 assert.deepEqual((await lib.programs()).map(x=>x.slug),['group-01'],'the public list has rated, published programs only');
 assert.equal((await lib.programs(true)).length,3,'staff see every program, drafts included');
 const sample={...p,classification:"standard",bookingMethod:"instant",published:true,variants:[{label:"Guide",bands:["1","2-3"],prices:[4900,3350]}]};
 assert.deepEqual(lib.retail(sample).group.variants[0].prices,[5880,4020]);
 sample.variants[0].retailSatang=[600000,400025];
 const offer=lib.retail(sample);
 assert.equal(offer.priceFrom,4000.25);
 assert.equal(lib.groupQuote(offer,"0",2,"2027-01-23","2026-12-01").amount,800050);
 assert.equal(load("lib/website/model.ts").quoteBooking(offer,0,2,"2027-01-23","2026-12-01",[]).amount,800050);
 assert(!JSON.stringify(offer).includes("retailSatang"));
 const shown=lib.retail(p);assert.equal(shown.priceFrom,0,'no price is shown for held rates');
 assert.equal(lib.groupQuote(shown,'0',4,'2027-01-23'),undefined,'nothing can be quoted');

 // Sales manages existing records directly.
 const page=fs.readFileSync('app/programs/page.tsx','utf8');
 assert.doesNotMatch(page,/draftFromTrip|Website trip to copy/);
 assert.match(page,/if \(!rated\(record\) && a\.publish && f\.has\("published"\)\) throw Error\("Add confirmed rates before publishing/,'publishing without rates is refused');
 assert.match(page,/Number\(\s*rated\(record\) && \(a\.publish/,'an unrated program is always saved unpublished');
 assert.match(page,/disabled=\{!rated\(t\)\}/,'the Published box is off for held rates');
 // Every public reader goes through programs() without staff, so the rated filter covers them all.
 for(const f of ['app/api/programs/route.ts','app/partner-rates/route.ts','lib/website/store.ts']) assert.match(fs.readFileSync(f,'utf8'),/programs\(\)/,f);
 assert.match(fs.readFileSync('app/api/site/requests/route.ts','utf8'),/\(await programs\(\)\)\.map\(retail\)/,'website requests quote rated programs only');
 console.log('PASS program drafts: copied from the trip without changing it, rates held and none invented, one per trip, never listed, quoted or published without rates.');
})().catch(e=>{console.error(e);process.exit(1);});
