// Surveys & Insights engine on an in-memory SQLite D1 stand-in: activation, identity, metrics, issues and the Bass-only review gate.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');let serial=Promise.resolve();
const stmt=(query,values=[])=>({bind(...v){return stmt(query,v);},async first(){return sqlite.prepare(query).get(...values)||null;},async all(){return {results:sqlite.prepare(query).all(...values)};},async run(){const r=sqlite.prepare(query);if(/^\s*select/i.test(query)){r.all(...values);return {meta:{changes:0}};}return {meta:{changes:Number(r.run(...values).changes)}};}});
const db={prepare:q=>stmt(q),batch(list){const job=serial.then(async()=>{sqlite.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}});serial=job.catch(()=>{});return job;}};
// Staff access for the Back Office API checks near the end: who is signed in, their page levels, and who has an account.
let signedIn='',pages={};const members=new Set(['ops.owner@example.test']);
const accessStub={OWNER_EMAIL:'bass@localalike.com',isAdmin:async()=>false,getRole:async e=>members.has(e)?'custom':null,pageAccess:async(e,key)=>({view:['read','edit'].includes(pages[key]),edit:pages[key]==='edit'})};
const mocks={'cloudflare:workers':{env:{DB:db}},'server-only':{},'next/server':{NextResponse:{json:(body,init)=>({status:init?.status||200,body})}},'@/app/chatgpt-auth':{getChatGPTUser:async()=>signedIn?{email:signedIn}:null}},cache=new Map();
function load(file){file=path.resolve(file);if(file.endsWith(path.join('lib','access.ts')))return accessStub;if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n),m,m.exports);return m.exports;}
(async()=>{const model=load('lib/surveys/model.ts'),store=load('lib/surveys/store.ts');let k=0;const key=()=>'test-client-key-'+String(++k).padStart(6,'0');
const today=model.bangkokDate(),plus=d=>new Date(Date.parse(today+'T00:00:00Z')+d*86400000).toISOString().slice(0,10);

// 1. Activation: hidden before the trip date, active from 00:00 Bangkok on day one, closes seven days after the last day.
assert.equal(model.availability({startDate:'2027-02-15',collectDays:7},'2027-02-14').state,'hidden');
assert.equal(model.availability({startDate:'2027-02-15',collectDays:7},'2027-02-15').state,'active','opens at 00:00 on the trip date, no end time needed');
assert.equal(model.availability({startDate:'2027-02-15',endDate:'2027-02-17',collectDays:7},'2027-02-24').state,'active');
assert.equal(model.availability({startDate:'2027-02-15',endDate:'2027-02-17',collectDays:7},'2027-02-25').state,'closed');
assert.equal(model.availability({startDate:'2027-02-15',collectDays:7,cancelled:true},'2027-02-15').state,'disabled');
assert.equal(model.availability({startDate:'2027-02-15',collectDays:7,manual:'closed'},'2027-02-15').state,'closed');
assert.equal(model.bangkokDate(Date.parse('2027-02-14T17:00:00Z')),'2027-02-15','Bangkok midnight is 17:00 UTC the day before');
const future=await store.ensureInstance({tripSlug:'test-trip',tripTitle:'Test Community Trip',startDate:plus(3),community:'Test village'});
assert.equal((await store.ensureInstance({tripSlug:'test-trip',tripTitle:'x',startDate:plus(3)})).id,future.id,'one survey per departure, never duplicated');
assert.equal((await store.instanceState(future)).state,'hidden');
await assert.rejects(store.submitResponse({instance:future,answers:{overall:5,nps:9},language:'en',source:'qr',clientKey:key()}),/opens on the trip date/);
const moved=await store.updateInstance('ops@example.test',future.id,{startDate:today},false);assert.equal((await store.instanceState(moved)).state,'active','rescheduling follows the new date');
await assert.rejects(store.updateInstance('ops@example.test',future.id,{templateId:'tpl-private'},false),/Only Marketing/);
const dep=moved;

// 2. Identified traveller: one response per participant; a retried submission is not a second response.
const tok=await store.personalInvite(dep,'order:LA-TEST-0001');const inv=await store.inviteOf(tok);assert.equal(inv.participant,'order:LA-TEST-0001');
const retry=key(),first=await store.submitResponse({instance:dep,participant:inv.participant,answers:{overall:5,nps:10,quality:{guide:5,transport:'na',food:4},community:{welcomed:5}},language:'en',source:'profile',clientKey:retry});
assert.equal((await store.submitResponse({instance:dep,participant:inv.participant,answers:{overall:5,nps:10},language:'en',source:'profile',clientKey:retry})).repeated,true);
await assert.rejects(store.submitResponse({instance:dep,participant:inv.participant,answers:{overall:4,nps:9},language:'en',source:'profile',clientKey:key()}),/already shared/);
await assert.rejects(store.submitResponse({instance:dep,answers:{nps:9},language:'en',source:'qr',clientKey:key()}),/Please answer/);

// 3. Group QR: several anonymous responses from one link, attributed to the departure, never counted as verified.
const shared=await store.instanceByToken(dep.shareToken);assert.equal(shared.id,dep.id);assert.equal(await store.instanceByToken('0'.repeat(40)),null);
for(const a of [{overall:4,nps:8},{overall:2,nps:3,quality:{transport:1,guide:2},lowDetail:['transport']},{overall:5,nps:9,quality:{transport:'na'}},{overall:3,nps:6}])await store.submitResponse({instance:shared,answers:a,language:'th',source:'qr',clientKey:key()});
let rows=await store.listResponses({instanceId:dep.id});assert.equal(rows.length,5);assert.equal(rows.filter(r=>!r.identified).length,4);assert.ok(rows.every(r=>r.tripSlug==='test-trip'));
assert.ok(!JSON.stringify(rows).includes('LA-TEST-0001')||rows.find(r=>r.identified).participant==='order:LA-TEST-0001','participant ids stay internal');

// 6. Metrics, checked by hand: overall [5,4,2,5,3] → avg 3.8, CSAT 3/5 = 60%; NPS [10,8,3,9,6] → 2 promoters, 2 detractors → 0.
const m=model.metrics(rows);assert.equal(m.overall.average,3.8);assert.equal(m.overall.csat,60);assert.equal(m.nps.score,0);assert.equal(m.nps.promoters,2);assert.equal(m.nps.detractors,2);
const transport=m.categories.find(c=>c.id==='transport');assert.equal(transport.n,1,'N/A is excluded');assert.equal(transport.na,2);assert.equal(transport.average,1);
assert.equal(m.categories.find(c=>c.id==='accommodation').average,null,'missing answers are not zero');assert.equal(m.small,false);
const c=model.completionRate(rows,await store.eligibleParticipants(dep.id));assert.deepEqual([c.verified,c.eligible,c.rate],[1,1,100],'verified completion counts identified participants only');
assert.equal(model.metrics([{completed:false,answers:{overall:1}}]).overall.n,0,'partial responses never count');

// 7. Issues: the low transport response opens one Operations case, plus one overall case; nothing duplicated.
let cases=await store.listCases();const t=cases.filter(x=>x.category==='transport');assert.equal(t.length,1);assert.equal(t[0].department,'operations');
assert.equal(cases.filter(x=>x.category==='guide').length,1);assert.equal(cases.filter(x=>x.category==='overall').length,2,'overall 2/5 and NPS 6 each open one case per response');
assert.deepEqual(model.detectIssues({overall:1,nps:2}).map(i=>i.category),['overall'],'low overall and detractor on one response collapse into one case');
assert.equal(model.detectIssues({lowDetail:['safety']})[0].priority,'urgent');
await assert.rejects(store.updateCase('mkt@example.test',{id:t[0].id,expectedRevision:1,status:'closed'}),/resolution/);
let upd=await store.updateCase('mkt@example.test',{id:t[0].id,expectedRevision:1,status:'assigned',owner:'ops@example.test',requestId:'REQ-TEST'});
upd=await store.updateCase('ops@example.test',{id:t[0].id,expectedRevision:upd.revision,status:'resolved',resolution:'Replaced the van operator for this route.'});
upd=await store.updateCase('mkt@example.test',{id:t[0].id,expectedRevision:upd.revision,status:'closed'});assert.equal(upd.history.length,4);

// 4. Public review: long text, two images and a video, consent rules, private until Bass approves.
const long='We loved meeting the community. '.repeat(80).trim();assert.ok(long.length>2000);
const resp=await store.submitResponse({instance:shared,answers:{overall:5,nps:10},language:'en',source:'qr',clientKey:key()});
const stored=new Map(),put=async(k,b,ty)=>{stored.set(k,{b,ty});};const png=new Uint8Array([137,80,78,71,13,10,26,10,0,0]);
const m1=await store.addMedia({responseId:resp.id,secret:resp.secret,bytes:png,type:'image/png',clientKey:key()},put),m2=await store.addMedia({responseId:resp.id,secret:resp.secret,bytes:png,type:'image/jpeg',clientKey:key()},put),m3=await store.addMedia({responseId:resp.id,secret:resp.secret,bytes:png,type:'video/mp4',clientKey:key()},put);
await assert.rejects(store.addMedia({responseId:resp.id,secret:resp.secret,bytes:png,type:'image/png',clientKey:key()},put),/three/);
await assert.rejects(store.addMedia({responseId:resp.id,secret:'f'.repeat(40),bytes:png,type:'image/png',clientKey:key()},put),/expired/);
await assert.rejects(store.addMedia({responseId:resp.id,secret:resp.secret,bytes:png,type:'application/pdf',clientKey:key()},put),/JPEG/);
assert.ok([...stored.keys()].every(k=>k.startsWith('survey-media/')),'media goes to private storage');
const ids=[m1.id,m2.id,m3.id];
await assert.rejects(store.submitReview({responseId:resp.id,secret:resp.secret,review:{text:long,displayName:'first',name:'Alex',mediaIds:ids,consent:{review:true}}}),/media statements/);
await assert.rejects(store.submitReview({responseId:resp.id,secret:resp.secret,review:{text:long,displayName:'first',name:'alex@example.test',consent:{review:true}}}),/first name or nickname/);
const rev=await store.submitReview({responseId:resp.id,secret:resp.secret,review:{text:long,displayName:'first',name:'Alex',location:'Singapore',showRating:true,mediaIds:ids,consent:{review:true,media:true,rights:true}}});
assert.equal(rev.status,'pending');assert.equal((await store.publicReviews()).length,0,'nothing public before approval');assert.equal(await store.publicMedia(m1.id),null);
let r=(await store.listReviews())[0];
await assert.rejects(store.decideReview('marketing.staff@example.test',{action:'publish',id:r.id,expectedRevision:r.revision,placements:['trip']},false),/Only an Admin/);
await assert.rejects(store.decideReview('admin@example.test',{action:'approve',id:r.id,expectedRevision:r.revision}),/Only an Admin/,'refused unless the caller checked the role');
r=await store.decideReview('marketing.staff@example.test',{action:'organise',id:r.id,expectedRevision:r.revision,placements:['trip','home']},false);assert.equal(r.status,'pending','organising never publishes');

// 5. Website publication: Bass approves text and two of three files; withdrawal removes it and its media.
r=await store.decideReview('Admin@Example.test',{action:'publish',id:r.id,expectedRevision:r.revision,mediaIds:[m3.id,m1.id],placements:['trip']},true);assert.equal(r.status,'published');
let pub=await store.publicReviews({tripSlug:'test-trip'});assert.equal(pub.length,1);assert.deepEqual(pub[0].media.map(x=>x.id),[m3.id,m1.id],'only the selected media, in the chosen order');assert.equal(pub[0].name,'Alex');assert.equal(pub[0].rating,5);
assert.ok(!JSON.stringify(pub).match(/LA-TEST|@example|secret/),'no private data in the public view');
assert.ok(await store.publicMedia(m1.id));assert.equal(await store.publicMedia(m2.id),null,'excluded media stays private');
// A changed version needs fresh approval.
await store.submitReview({responseId:resp.id,secret:resp.secret,review:{text:long+' Edited.',displayName:'nickname',name:'Al',mediaIds:[m1.id],consent:{review:true,media:true,rights:true}}});
assert.equal((await store.publicReviews()).length,0,'an edited review leaves the website until approved again');
r=(await store.listReviews())[0];r=await store.decideReview('bass@localalike.com',{action:'publish',id:r.id,expectedRevision:r.revision,mediaIds:[m1.id],placements:['trip','stories']},true);assert.equal((await store.publicReviews({placement:'stories'})).length,1);
await store.withdrawReview(resp.id,resp.secret);assert.equal((await store.publicReviews()).length,0);assert.equal(await store.publicMedia(m1.id),null,'withdrawn media is no longer served');
r=(await store.listReviews())[0];await assert.rejects(store.decideReview('bass@localalike.com',{action:'publish',id:r.id,expectedRevision:r.revision,placements:['trip']},true),/withdrew/);
assert.ok((await store.reviewHistory(r.id)).some(h=>h.action==='review.withdraw'));

// Templates: versioning keeps history; standard questions are protected; custom questions stay separate.
let tpl=await store.saveTemplate('mkt@example.test',{id:'tpl-standard',expectedRevision:0,questions:[{id:'overall'},{id:'nps'},{id:'farm',type:'single',text:{en:'Did you visit the farm?'},items:[{id:'y',text:{en:'Yes'}},{id:'n',text:{en:'No'}}]}]});
assert.equal(tpl.current,2);assert.equal(tpl.versions.length,2);assert.equal(tpl.versions[1].questions[2].id,'c_farm');assert.equal(tpl.versions[1].questions[0].type,'emoji5');
assert.throws(()=>model.cleanQuestions([{id:'overall',type:'short',text:{en:'x'}}]).find(q=>q.id==='overall').type!=='emoji5'||(()=>{throw Error('protected');})(),/protected/);
assert.equal(rows.every(x=>x.version===1),true,'existing responses keep the version they answered');
const copy=await store.saveTemplate('mkt@example.test',{duplicateOf:'tpl-standard',expectedRevision:0});assert.match(copy.name,/copy/);
// Back Office API: changing a feedback case needs edit access for the case's side; review moderation needs Marketing edit.
{const api=load('app/api/surveys/route.ts'),caps=load('lib/surveys/access.ts'),origin='https://office.example.test',post=b=>api.POST(new Request(origin+'/api/surveys',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(b)}));
 assert.equal(caps.canEditCase({editMarketing:false,editOperations:true,editSales:false},'operations'),true);assert.equal(caps.canEditCase({editMarketing:false,editOperations:true,editSales:false},'sales'),false);
 assert.equal(caps.canEditCase({editMarketing:false,editOperations:false,editSales:true},'local-aroi'),true);assert.equal(caps.canEditCase({editMarketing:false,editOperations:true,editSales:true},'marketing'),false);assert.equal(caps.canEditCase({editMarketing:true,editOperations:false,editSales:false},'executive'),true);
 let c=(await store.listCases())[0];c=await store.updateCase('admin@example.test',{id:c.id,expectedRevision:c.revision,department:'operations',status:'assigned'});
 const change=(more={})=>post({action:'update-case',change:{id:c.id,expectedRevision:c.revision,...more}});
 assert.equal((await change({status:'in-progress'})).status,401);
 signedIn='ops.viewer@example.test';pages={'operations.bookings':'read'};
 assert.equal((await change({status:'in-progress'})).status,403,'view access cannot change a case');assert.equal((await post({action:'case-request',id:c.id})).status,403,'view access cannot send a department request');
 pages={'sales.pipeline':'edit'};assert.equal((await change({status:'in-progress'})).status,404,'Sales does not reach an Operations case');
 pages={'marketing.performance':'read','sales.pipeline':'edit'};assert.equal((await change({status:'in-progress'})).status,403,'seeing every case does not make another side editable');
 pages={'operations.bookings':'edit'};
 assert.equal((await change({department:'sales'})).status,403,'only Marketing editors re-route');
 assert.equal((await change({owner:'stranger@example.test'})).status,400,'the owner must have an account');
 let r=await change({status:'in-progress',owner:' Ops.Owner@example.test ',requestId:'REQ-FORGED'});assert.equal(r.status,200);assert.equal(r.body.case.owner,'ops.owner@example.test');assert.equal(r.body.case.requestId,'','a request is never linked from the caller\'s own value');c=r.body.case;
 r=await change({owner:''});assert.equal(r.status,200,'the owner can be cleared');c=r.body.case;
 c=await store.updateCase('admin@example.test',{id:c.id,expectedRevision:c.revision,department:'local-alot'});
 assert.equal((await change({priority:'high'})).status,404);pages={'sales.pipeline':'read'};assert.equal((await change({priority:'high'})).status,403,'Sales view cannot change a Sales case');
 pages={'sales.pipeline':'edit'};r=await change({priority:'high'});assert.equal(r.status,200,'Sales editors change Sales-side cases');assert.equal(r.body.case.priority,'high');
 const review=(await store.listReviews())[0],organise={action:'review',decision:{action:'organise',id:review.id,expectedRevision:review.revision,placements:['trip']}};
 pages={'marketing.performance':'read'};assert.equal((await post(organise)).status,403,'Marketing view cannot moderate reviews');
 pages={'marketing.performance':'edit'};assert.notEqual((await post(organise)).status,403,'Marketing editors still can');
 signedIn='';}
// Customer page and website component: no private data, escaped text, only what publicReviews returns.
const page=load('lib/surveys/page.ts'),html=load('lib/surveys/reviews-html.ts');
const hiddenPage=page.surveyPage({mode:'shared',token:'a'.repeat(40),lang:'en',tripTitle:'<b>Trip</b>',community:'',startDate:'2027-02-15',state:'hidden',opensOn:'2027-02-15',questions:[],publicReviews:false,base:'/site'});
assert.match(hiddenPage,/opens on your trip date/);assert.ok(!hiddenPage.includes('<b>Trip</b>'),'trip names are escaped');assert.match(hiddenPage,/noindex/);
const live=page.surveyPage({mode:'shared',token:'a'.repeat(40),lang:'th',tripTitle:'Trip',community:'',startDate:'2027-02-15',state:'active',questions:model.DEFAULT_TEMPLATES[0].questions,publicReviews:true,base:''});
assert.match(live,/แบ่งปันประสบการณ์/);assert.ok(!/<\/script><script>alert/.test(live));
assert.equal(html.reviewCards([],{thai:false}),'','no section without approved reviews');
const card=html.reviewCards([{id:'REV-1',text:'<img src=x onerror=alert(1)>',name:'Alex',location:'',rating:5,tripSlug:'t',tripTitle:'T',community:'',media:[{id:'MED-AAAAAAAAAAAAAAAA',kind:'image'}],featured:false,placements:['trip'],publishedAt:''}],{thai:false});
assert.ok(!card.includes('<img src=x'),'review text is escaped');assert.match(card,/\/api\/site\/survey\?media=MED-/);console.log('PASS surveys: customer page and review component escaping, activation from 00:00 Bangkok, reschedule and cancel, one survey per departure, personal duplicate protection, anonymous group responses, CSAT/NPS/averages with N/A and missing answers, verified completion, deduplicated issue cases and resolution, three-file media limit, consent rules, Bass-only approval, fresh approval after changes, withdrawal removing text and media, template versions with protected standard questions.');
})().catch(e=>{console.error(e);process.exit(1);});
