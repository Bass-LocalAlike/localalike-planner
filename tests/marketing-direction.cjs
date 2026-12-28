const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');let serial=Promise.resolve();
const stmt=(query,values=[])=>({bind(...v){return stmt(query,v);},async first(){return sqlite.prepare(query).get(...values)||null;},async all(){return {results:sqlite.prepare(query).all(...values)};},async run(){const r=sqlite.prepare(query);if(/^\s*select/i.test(query)){r.all(...values);return {meta:{changes:0}};}return {meta:{changes:Number(r.run(...values).changes)}};}});
const db={prepare:q=>stmt(q),batch(list){const job=serial.then(async()=>{sqlite.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}});serial=job.catch(()=>{});return job;}};
const mocks={'cloudflare:workers':{env:{DB:db}}},cache=new Map();
function load(file){file=path.resolve(file);if(file.endsWith(path.join('lib','access.ts')))return {OWNER_EMAIL:'bass@localalike.com'};if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n),m,m.exports);return m.exports;}
// Marketing Direction on an in-memory SQLite D1 stand-in: versions, approval gate, hidden KPI/budget, links, distribution, coverage, attention.
(async()=>{const model=load('lib/marketing-direction/model.ts'),store=load('lib/marketing-direction/store.ts');
const staff={edit:true,approve:false,kpi:true,budget:false},boss={edit:true,approve:true,kpi:true,budget:true},viewer={edit:false,approve:false,kpi:false,budget:false};
// Scenario A: annual direction, quarterly child, targets, approval and version history.
const kpi={name:'Paid travellers',unit:'people',target:400,actual:null,source:'not-connected',better:'up'};
const annual=await store.saveRecord('mk@example.test',staff,{kind:'direction',data:{name:'2027 Join Tour growth',objective:'Grow direct bookings',start:'2027-01-01',end:'2027-12-31',kpis:[kpi],budget:50000}});
assert.equal(annual.status,'draft');assert.equal(annual.data.budget,null,'someone without budget access cannot set a budget');
await assert.rejects(store.saveRecord('v@example.test',viewer,{kind:'direction',data:{name:'x'}}),/not available/,'read-only staff cannot create');
const q1=await store.saveRecord('mk@example.test',staff,{kind:'direction',data:{name:'Q1 summer push',parent:annual.id,start:'2027-01-01',end:'2027-03-31'}});assert.equal(q1.data.parent,annual.id);
await assert.rejects(store.saveRecord('mk@example.test',staff,{kind:'direction',id:annual.id,expectedRevision:annual.revision,status:'approved'}),/cannot move/,'draft cannot jump to approved');
const inReview=await store.saveRecord('mk@example.test',staff,{kind:'direction',id:annual.id,expectedRevision:annual.revision,status:'review'});
await assert.rejects(store.saveRecord('mk@example.test',staff,{kind:'direction',id:annual.id,expectedRevision:inReview.revision,status:'approved'}),/approval rights/,'staff cannot approve');
await assert.rejects(store.saveRecord('mk@example.test',boss,{kind:'direction',id:annual.id,expectedRevision:annual.revision,status:'approved'}),/Someone else changed/,'stale saves are refused');
const approved=await store.saveRecord('bass@localalike.com',boss,{kind:'direction',id:annual.id,expectedRevision:inReview.revision,status:'approved'});
const active=await store.saveRecord('bass@localalike.com',boss,{kind:'direction',id:annual.id,expectedRevision:approved.revision,status:'active'});
await assert.rejects(store.saveRecord('mk@example.test',staff,{kind:'direction',id:annual.id,expectedRevision:active.revision,data:{...active.data,kpis:[{...kpi,target:500}]}}),/reason/,'an approved direction needs a reason to change');
await assert.rejects(store.saveRecord('mk@example.test',staff,{kind:'direction',id:annual.id,expectedRevision:active.revision,data:{...active.data,kpis:[{...kpi,target:500}]},reason:'New season'}),/go back to review/);
const changed=await store.saveRecord('mk@example.test',staff,{kind:'direction',id:annual.id,expectedRevision:active.revision,data:{...active.data,kpis:[{...kpi,target:500}]},reason:'New season',status:'review'});
assert.equal(changed.status,'review');assert.equal(changed.data.kpis[0].target,500);
const versions=await store.history(annual.id);assert.equal(versions.length,5);assert.equal(versions.find(v=>v.status==='active').data.kpis[0].target,400,'the version used for reporting keeps the old target');assert.equal(versions[0].reason,'New season');
// Hidden KPI and budget are kept as stored when someone who cannot see them saves.
const blind=await store.saveRecord('mk@example.test',{edit:true,approve:true,kpi:false,budget:false},{kind:'direction',id:annual.id,expectedRevision:changed.revision,data:{...changed.data,kpis:[],budget:null}});
assert.equal(blind.data.kpis.length,1,'KPIs a person cannot see are never wiped by their save');
assert.deepEqual(model.shapeFor(blind,{kpi:false,budget:false}).data.kpis,[]);
await assert.rejects(store.saveRecord('mk@example.test',boss,{kind:'direction',data:{name:'x',kpis:[{name:'Leads',actual:10,source:'manual'}]}}),/evidence/,'a manual result needs evidence');

// Audiences and pillars; starter content is only ever drafts with no targets.
assert.ok(model.STARTER_PRIORITIES.every(p=>p.length===3)&&!JSON.stringify(model.STARTER_PRIORITIES).match(/\d{2,}%/),'starter priorities carry no figures');
const aud=await store.saveRecord('mk@example.test',staff,{kind:'audience',data:{name:'International independent travellers',category:'Travellers'}});
const corp=await store.saveRecord('mk@example.test',staff,{kind:'audience',data:{name:'Corporate HR',category:'Corporate'}});
const exp=await store.saveRecord('mk@example.test',staff,{kind:'pillar',data:{name:'Experience',target:60,color:'#2f8f5b',audiences:[aud.id,corp.id]}});
const com=await store.saveRecord('mk@example.test',staff,{kind:'pillar',data:{name:'Community stories',target:30,audiences:[aud.id],order:1}});
await assert.rejects(store.saveRecord('mk@example.test',staff,{kind:'pillar',data:{name:'Bad',target:120}}),/percentage/);

// Scenario E: distribution counts concepts, not platforms; unclassified shown; targets must total 100.
const content=[{id:'C1',title:'Reel',date:'2027-02-01',status:'',platforms:['Facebook','Instagram'],posted:false},{id:'C2',title:'Story',date:'2027-02-03',status:'',platforms:['Instagram'],posted:false},{id:'C3',title:'Article',date:'2027-02-05',status:'',platforms:[],posted:false},{id:'C4',title:'Old',date:'2026-05-01',status:'',platforms:['Facebook'],posted:false}];
for(const [r,c] of [[exp.id,'C1'],[exp.id,'C4'],[com.id,'C2'],[aud.id,'C1'],[aud.id,'C2'],[corp.id,'C1']])await store.setLink('mk@example.test',{edit:true},{recordId:r,type:'content',targetId:c,title:c});
await assert.rejects(store.setLink('v@example.test',{edit:false},{recordId:exp.id,type:'content',targetId:'C3'}),/not available/);
const links=await store.listLinks(),pillars=[exp,com],audiences=[aud,corp];
const d=model.distribution(pillars,links,content,'2027-01-01','2027-12-31');
assert.equal(d.total,3,'only content in the period');assert.equal(d.unclassified,1,'C3 has no pillar');
const e=d.rows.find(r=>r.pillarId===exp.id);assert.equal(e.concepts,1,'one Facebook+Instagram record is one concept');assert.equal(e.destinations,2,'and two destination publications');assert.equal(e.share,33.3);assert.equal(e.gap,-26.7);
assert.equal(d.targetWarning,'Pillar targets add up to 90%, not 100%.');
// Scenario F: coverage matrix.
const cov=model.coverage(audiences,pillars,links,content,2,'2027-01-01','2027-12-31');
const cell=(a,p)=>cov.rows.find(r=>r.id===a).cells.find(c=>c.pillarId===p);
assert.equal(cell(aud.id,exp.id).state,'low');assert.equal(cell(aud.id,com.id).state,'low');assert.equal(cell(corp.id,exp.id).count,1);assert.equal(cell(corp.id,com.id).state,'unknown','not planned for Corporate HR');
// Attention: only what records can show.
const live=[{...blind,status:'active'}];
const alerts=model.attention({directions:live,pillars,audiences,links,content,projects:null,settings:model.DEFAULT_SETTINGS,today:'2027-01-10',dist:d,cover:cov});
assert.ok(alerts.some(a=>a.key==='nocampaign:'+annual.id));assert.ok(alerts.some(a=>a.key==='noowner:'+annual.id));assert.ok(alerts.some(a=>a.key==='pillar:'+exp.id));assert.ok(alerts.some(a=>a.key==='targets'));
assert.ok(!alerts.some(a=>a.key.startsWith('kpi:')),'no actual result means no below-target alert, never a zero');

// Scenario I: completed reviews are fixed.
const rev=await store.saveRecord('mk@example.test',staff,{kind:'review',data:{title:'Marketing review — January 2027',period:'2027-01',answers:{achieved:'Launched Q1'},actions:[{text:'Brief new reel',owner:'mk',due:'2027-02-10'}]}});
const done=await store.saveRecord('mk@example.test',staff,{kind:'review',id:rev.id,expectedRevision:rev.revision,data:{...rev.data,completed:true,snapshot:'{"kpi":1}'}});
await assert.rejects(store.saveRecord('mk@example.test',staff,{kind:'review',id:rev.id,expectedRevision:done.revision,data:{...done.data,snapshot:'changed'}}),/fixed record/);
const dec=await store.saveRecord('mk@example.test',staff,{kind:'decision',data:{decision:'Shift 10% of content to community stories',reason:'Coverage gap',direction:annual.id}});assert.equal(dec.kind,'decision');
const mil=await store.saveRecord('mk@example.test',staff,{kind:'milestone',data:{title:'Songkran campaign',type:'Campaign period',start:'2027-04-01',end:'2027-04-20'}});
await assert.rejects(store.saveRecord('mk@example.test',staff,{kind:'milestone',data:{title:'x',start:'2027-04-10',end:'2027-04-01'}}),/before the start/);
const s=await store.saveRecord('mk@example.test',staff,{kind:'settings',data:{coverageMin:3,leadTimes:[{days:7,label:'Review'},{days:30,label:'Approve'}]}});assert.equal(s.id,'SET-GLOBAL');assert.equal((await store.readSettings()).leadTimes[0].days,30);
assert.equal((await store.listRecords()).length,10);
// The earlier dashboard stops taking changes for a year once that year has an annual plan; it can still be read.
mocks['@/app/chatgpt-auth']={getChatGPTUser:async()=>({email:'boss@example.test'})};mocks['@/lib/marketing-direction/access']={directionCaps:async()=>({owner:true})};
const old=load('app/api/marketing-direction/dashboard/route.ts'),at=(year,method='GET')=>old[method](new Request('https://office.example.test/api/marketing-direction/dashboard?rev=0&year='+year,method==='GET'?{}:{method,headers:{origin:'https://office.example.test','content-type':'application/json'},body:'{}'}));
assert.equal((await at(2026,'POST')).status,400);
sqlite.exec("CREATE TABLE mdw_plans (id TEXT PRIMARY KEY);INSERT INTO mdw_plans VALUES('PLAN-2026')");
const refused=await at(2026,'POST');assert.equal(refused.status,409);assert.match((await refused.json()).error,/annual plan/);assert.equal((await at(2027,'POST')).status,400);assert.equal((await at(2026)).status,200);
console.log('Marketing Direction checks passed');
})().catch(e=>{console.error(e);process.exit(1);});
const {withinPlan}=load('lib/marketing-direction/model.ts');
for(const [start,end,expected] of [['2026-01-01','2026-12-31',false],['2026-12-31','2027-01-01',true],['2027-04-01','',false],['','',true]]) {
 assert.equal(withinPlan({start,end},'2027-01-01','2027-03-31'),expected);
}

const {validBoard}=load('lib/marketing-direction/dashboard.ts');
const fixture={year:2026,title:'Test',subtitle:'',status:'Draft',metrics:[],sections:[{name:'Revenue',intro:'',blocks:[],pages:[1]}],pages:[{title:'Source',text:''}]};
assert.ok(validBoard(fixture,2026));
assert.equal(validBoard(fixture,2027),null);
assert.equal(validBoard({...fixture,pages:[]},2026),null);
assert.equal(validBoard({...fixture,source:'https://drive.google.com.example.org'},2026),null);
const {delta,yearView,topics}=load('lib/marketing-direction/dashboard.ts');
assert.deepEqual(delta(100,120),['+20','+20%']);
assert.deepEqual(delta(0,1),['+1','–']);
assert.deepEqual(delta(undefined,100),['–','–']);
assert.deepEqual(delta(100,0),['-100','-100%']);
assert.deepEqual(yearView(2028).sections.map(x=>x.name),topics);
const {withFigure}=load('lib/marketing-direction/dashboard.ts');
const original=withFigure(yearView(2026),'Bookings','target','100');
const adjusted=withFigure(original,'Bookings','actual','0');
assert.equal(adjusted.figures.Bookings.target,100);
assert.equal(adjusted.figures.Bookings.actual,0);
assert.equal(original.figures.Bookings.actual,undefined);
assert.equal(withFigure(adjusted,'Bookings','target','').figures.Bookings.target,undefined);
assert.equal(withFigure(original,'Revenue (THB)','target','1,123.45').figures['Revenue (THB)'].target,1123.45);
for(const v of ['-1','12.5','3,2','1e4'])assert.throws(()=>withFigure(original,'Bookings','target',v));
const {items,compactMedia}=load('lib/marketing-direction/dashboard.ts');
const media=yearView(2027);
media.pages=['A','B','C'].map((title,i)=>({title,text:'',priorIndex:i+1}));
media.sections[0].pages=[1,2];media.sections[1].pages=[3];
for(const s of media.sections)s.blocks=items(s);
media.sections[0].blocks[0].rows.reverse();
const reordered=compactMedia(media,0);
assert.deepEqual(reordered.sections[0].pages,[2,1]);
assert.ok(validBoard(reordered,2027));
media.sections[0].blocks[0].rows.pop();
const reduced=compactMedia(media,0);
assert.deepEqual(reduced.pages.map(p=>p.priorIndex),[2,3]);
assert.deepEqual(reduced.sections[1].blocks[0].rows,[['2']]);
assert.ok(validBoard(reduced,2027));
