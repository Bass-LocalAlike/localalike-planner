// Synthetic Surveys & Insights data for the local preview. Figures come from the real survey engine (lib/surveys)
// on an in-memory SQLite stand-in. Every trip, traveller and review here is invented ("Ban Tua Yang" = "example village").
// The review photos are the website's own community photos, used only so the preview shows media layouts.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
let DatabaseSync;try{({DatabaseSync}=require('node:sqlite'));}catch{DatabaseSync=null;}
const root=process.cwd(),state={ready:false,error:'',r:new Map(),media:new Map()};
const PHOTOS=['072382a1-7407-43f7-bb11-716dc1ab16f2.webp','0a8b293f-50d5-4925-ad02-1d9780e00596.webp','0de39772-29a7-42f6-a29f-c36fcb3d48cb.webp','138c15b4-173e-49be-931a-fed6c50a0240.webp'];
const can={view:true,marketing:true,editMarketing:true,operations:true,editOperations:true,sales:true,owner:true,departments:null};
async function build(){
 const sqlite=new DatabaseSync(':memory:');let serial=Promise.resolve();
 const stmt=(query,values=[])=>({bind(...v){return stmt(query,v);},async first(){return sqlite.prepare(query).get(...values)||null;},async all(){return {results:sqlite.prepare(query).all(...values)};},async run(){const r=sqlite.prepare(query);if(/^\s*select/i.test(query)){r.all(...values);return {meta:{changes:0}};}return {meta:{changes:Number(r.run(...values).changes)}};}});
 const db={prepare:q=>stmt(q),batch(list){const job=serial.then(async()=>{sqlite.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}});serial=job.catch(()=>{});return job;}};
 const mocks={'cloudflare:workers':{env:{DB:db}},'server-only':{}},cache=new Map();
 function load(file){file=path.resolve(root,file);if(file.endsWith(path.join('lib','access.ts')))return {isAdmin:async email=>email==='bass@localalike.com'};if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n),m,m.exports);return m.exports;}
 const model=load('lib/surveys/model.ts'),store=load('lib/surveys/store.ts');
 const today=model.bangkokDate(),plus=d=>new Date(Date.parse(today+'T00:00:00Z')+d*86400000).toISOString().slice(0,10);let k=0;const key=()=>'preview-client-key-'+String(++k).padStart(5,'0');
 const deps=[
  await store.ensureInstance({tripSlug:'example-forest-village',tripTitle:'Example Forest Village Day Trip',startDate:plus(-2),community:'Ban Tua Yang'}),
  await store.ensureInstance({tripSlug:'example-river-weaving',tripTitle:'Example River & Weaving Weekend',startDate:plus(-5),endDate:plus(-4),community:'Ban Tua Yang'}),
  await store.ensureInstance({tripSlug:'example-coffee-hills',tripTitle:'Example Coffee Hills Experience',startDate:plus(-20),community:'Ban Tua Yang'}),
  await store.ensureInstance({tripSlug:'example-forest-village',tripTitle:'Example Forest Village Day Trip',startDate:plus(6),community:'Ban Tua Yang'}),
  await store.ensureInstance({tripSlug:'example-corporate-csr',tripTitle:'Example Company CSR Day',startDate:plus(-1),community:'Ban Tua Yang',kind:'corporate-csr'}),
 ];
 await store.updateInstance('preview.ops@example.test',deps[2].id,{manual:'open'},true);
 const pick=a=>a[Math.floor(Math.random()*a.length)];let seed=7;Math.random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 const ids=[];
 for(const [d,n] of [[deps[0],9],[deps[1],7],[deps[2],6],[deps[4],5]]){
  for(let i=0;i<n;i++){const overall=pick([5,5,5,4,4,4,3,2]),nps=overall>=5?pick([9,10,10]):overall===4?pick([7,8,9]):pick([3,5,6]);
   const quality={guide:pick([5,5,4]),hospitality:pick([5,5,4]),activities:pick([5,4,4]),food:pick([5,4,3]),transport:i%4===1&&overall<=3?2:pick([4,4,3,'na']),value:pick([5,4,3])};
   const answers={overall,nps,quality,community:{welcomed:pick([5,5,4]),learning:pick([5,4]),benefit:pick([4,5,3]),respect:pick([5,4])},favorite:pick(['Cooking lunch with our host family.','The quiet walk through the forest.','Meeting the weavers and trying the loom.']),improve:overall<=3?'The van was late and the ride felt long.':'',...(overall<=3?{lowDetail:['transport']}:{}),interests:['food','handicrafts'],contact:overall<=2?'yes':'no'};
   const participant=i<3?'order:LA-EXAMPLE-'+d.id.slice(-10)+'-'+i:undefined;if(participant)await store.personalInvite(d,participant);
   try{const r=await store.submitResponse({instance:d,participant,answers,contact:{name:'Example Traveller',email:'traveller@example.test',preferred:'email'},language:i%3===0?'th':'en',source:participant?'personal':'group',clientKey:key()});ids.push(r);}catch(e){console.error('[preview] survey response',e.message);}
  }
 }
 // Reviews: one published, one approved for later, two pending (one with photos and a video placeholder), one withdrawn.
 const texts=['We spent the morning cooking with our host family and the afternoon walking through the forest with a local guide. Everyone was patient with our questions and we learned so much about how the village protects its watershed. The lunch was the best meal of our trip. '.repeat(2).trim(),'A gentle, well organised day. Our guide translated everything and made sure the kids were included.','Trying the loom was harder than it looked! The weavers were generous with their time and the river walk at sunset was beautiful.','Lovely people, simple and honest experience.','Nice day.'];
 const revs=[];
 for(let i=0;i<5;i++){const r=ids[i*3];const media=[];if(i===2||i===0){for(let j=0;j<(i===2?3:2);j++){const m=await store.addMedia({responseId:r.id,secret:r.secret,bytes:new Uint8Array([255,216,255,0]),type:'image/jpeg',clientKey:key()},async()=>{});state.media.set(m.id,PHOTOS[(i+j)%PHOTOS.length]);media.push(m.id);}}
  const rv=await store.submitReview({responseId:r.id,secret:r.secret,review:{text:texts[i],displayName:i===3?'anonymous':'first',name:['Mali','Tom','Aiko','','Ben'][i],location:['Bangkok','London','Osaka','','Sydney'][i],showRating:true,mediaIds:media,consent:{review:true,media:true,rights:true}}});revs.push({...rv,r});}
 let list=await store.listReviews();const get=id=>list.find(x=>x.id===id);
 await store.decideReview('bass@localalike.com',{action:'publish',id:revs[0].id,expectedRevision:get(revs[0].id).revision,placements:['trip','stories'],mediaIds:get(revs[0].id).media.map(m=>m.id)});list=await store.listReviews();
 await store.decideReview('bass@localalike.com',{action:'approve',id:revs[1].id,expectedRevision:get(revs[1].id).revision,placements:['home']});
 await store.withdrawReview(revs[4].r.id,revs[4].r.secret);
 // Cases: one moves along to show history.
 let cases=await store.listCases();if(cases[0]){await store.updateCase('preview.ops@example.test',{id:cases[0].id,expectedRevision:cases[0].revision,status:'in-progress',owner:'preview.ops@example.test',due:plus(2),note:'Called the van operator about the delay.'});}
 const R=state.r,tpls=await store.listTemplates(),meta={categories:model.CATEGORIES,issues:model.ISSUE_CATEGORIES,interests:model.INTERESTS,standard:Object.values(model.STANDARD),placements:model.PLACEMENTS,reviewStates:model.REVIEW_STATES};
 R.set('overview',{...(await store.overview({})),can});
 const rows=await store.listResponses();
 for(const by of ['trip','departure','community','template','language','source']){const g=new Map();for(const x of rows){const k=by==='community'?x.community:by==='template'?x.templateId+' v'+x.version:by==='language'?x.language:by==='source'?x.source:by==='departure'?x.tripTitle+' · '+x.startDate:x.tripTitle;g.set(k,[...(g.get(k)||[]),x]);}
  R.set('performance:'+by,{metrics:model.metrics(rows),groups:[...g.entries()].map(([name,l])=>({name,...model.metrics(l)})).sort((a,b)=>b.responses-a.responses),versions:[...new Set(rows.map(x=>x.templateId+':'+x.version))],mixed:new Set(rows.map(x=>x.templateId+':'+x.version)).size>1,meta});}
 R.set('responses',{responses:rows.map(x=>({...x,participant:undefined})),templates:tpls,meta});
 const instances=await store.listInstances();
 R.set('departures',{departures:await Promise.all(instances.map(async i=>{const st=await store.instanceState(i),l=rows.filter(x=>x.instanceId===i.id);return {...i,state:st.state,opensOn:st.opensOn,closesAfter:st.closesAfter,responses:l.length,identified:l.filter(x=>x.identified).length,eligible:await store.eligibleParticipants(i.id),average:model.metrics(l).overall.average};})),templates:tpls.filter(t=>t.status==='active').map(t=>({id:t.id,name:t.name,current:t.current})),can});
 R.set('cases',{cases:await store.listCases(),routing:(await store.readSettings()).routing,defaults:model.DEFAULT_ROUTING,meta,can});
 R.set('reviews',{reviews:await store.listReviews(),can,meta});
 for(const rv of await store.listReviews())R.set('review-history:'+rv.id,{history:await store.reviewHistory(rv.id)});
 R.set('templates',{templates:tpls,meta,can});
 R.set('case-contact',{contact:{name:'Example Traveller',email:'traveller@example.test',preferred:'email'}});
 state.ready=true;
}
if(DatabaseSync)build().catch(e=>{state.error=e&&e.stack||String(e);console.error('[preview] surveys fixture failed',state.error);});else state.error='node:sqlite is not available in this Node version.';
exports.handle=(pathname,params)=>{
 if(pathname!=='/api/surveys')return undefined;
 if(!state.ready)return {__status:503,body:{error:state.error?'Preview data failed: '+state.error.split('\n')[0]:'Preview data is loading. Try again.'}};
 const view=params.get('view')||'overview';
 if(view==='media'){const f=state.media.get(params.get('id')||'');return f?{__file:'site-assets/community/w480/'+f}:{__status:404,body:{error:'not found'}};}
 const k=view==='performance'?'performance:'+(params.get('by')||'trip'):view==='review-history'?'review-history:'+params.get('id'):view;
 return state.r.get(k)||{__status:404,body:{error:'Preview: no data for '+view}};
};
