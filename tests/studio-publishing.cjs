const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),sharp=require('sharp');
const {DatabaseSync}=require('node:sqlite'),sql=new DatabaseSync(':memory:');sql.exec(fs.readFileSync('cloudflare/portable-files-schema.sql','utf8'));sql.exec('CREATE TABLE meta_settings(key TEXT PRIMARY KEY,encrypted_value TEXT)');sql.prepare("INSERT INTO meta_settings VALUES('app_secret','encrypted-fixture')").run();
function statement(query){let values=[];return {bind(...v){values=v;return this},async first(){return sql.prepare(query).get(...values)||null},async all(){return {success:true,results:sql.prepare(query).all(...values),meta:{changes:0}}},async run(){const r=sql.prepare(query).run(...values);return {success:true,results:[],meta:{changes:Number(r.changes)}}},runSync(){const r=sql.prepare(query).run(...values);return {success:true,results:[],meta:{changes:Number(r.changes)}}}};}
const db={prepare:statement,async batch(statements){sql.exec('BEGIN');try{const results=statements.map(s=>s.runSync());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e}}};
let actor='bass@localalike.com',role='owner',view=true,edit=true,postEdit=true,scopes=['pages_manage_posts','pages_read_engagement','instagram_basic','instagram_content_publish'],granular=[],failPublish='',count=1000;
const headers=['Content Title','Caption','Platform','Prior/Status','Publish Date','FB Post','IG Post'];const record={id:'M130',row:2,values:['Fixture','Saved caption','LA: Facebook, LA: Instagram','Urgent','2026-12-03','','']};
const table={sheet:'Planner',schema:{headers,fields:headers.map((name,i)=>({name,column:i+1,editable:true}))},rows:[record]},page={id:'572501476612707',name:'Local Alike',access_token:'fixture-page-token',tasks:['CREATE_CONTENT'],instagram_business_account:{id:'9000000000001',username:'localalike'}};
const objects=new Map(),publicPosts=new Map(),calls=[],sentLinks=[];const stream=bytes=>new ReadableStream({start(c){c.enqueue(bytes);c.close();}});
const videoKey='studio-assets/M130/test.mp4';
const kept=new Map();
const env={DB:db,BUCKET:{async put(key,bytes,o){objects.set(key,new Uint8Array(bytes));kept.set(key,o)},async head(key){const bytes=objects.get(key),o=kept.get(key);return bytes?{size:bytes.length,customMetadata:o?o.customMetadata:{contentId:'M130'},httpMetadata:o?o.httpMetadata:{contentType:key===videoKey?'video/mp4':'image/png'}}:null},async get(key){const metadata=await this.head(key);return metadata?{...metadata,body:stream(objects.get(key))}:null}}};
let debugCount=0;
async function graph(target,token,params){
 if(target==='debug_token')debugCount++;
 if(target==='debug_token'&&params.input_token==='limited')throw Error('Meta request failed (4).');
 if(target==='debug_token'&&params.input_token==='analytics')return {data:{is_valid:true,app_id:'1426024552882115',profile_id:page.id,scopes:['pages_read_engagement']}};
 if(target==='debug_token')return {data:{is_valid:true,app_id:'1426024552882115',profile_id:page.id,scopes,granular_scopes:granular}};
 if(target.endsWith('/published_posts')||target.endsWith('/media'))return {data:[...publicPosts.values()]};
 if(params.fields==='status_code')return {status_code:'FINISHED'};
 const post=publicPosts.get(target);if(post)return post;throw Error('Unknown Graph read '+target);
}
let productionState='Done';
const mocks={'server-only':{},'cloudflare:workers':{env},'@/app/chatgpt-auth':{getChatGPTUser:async()=>actor?{email:actor}:null},'@/lib/access':{pageAccess:async(email,key)=>({view,edit:key==='marketing.post_today'?postEdit:edit}),getRole:async()=>role,canManageRoles:r=>r==='owner'||r==='admin'},'@/lib/secure-value':{decryptValue:async()=> 'fixture-secret'},'@/lib/meta/connections':{GRAPH:'https://graph.facebook.com/v26.0',graph,connectedPages:async()=>[page]},'@/lib/studio/server':{callStudio:async body=>{if(body.action==='v4.writeRecord'||body.action==='v4.completeWorkflow'){for(const [field,before]of Object.entries(body.expectedValues))assert.equal(record.values[headers.indexOf(field)],before);for(const [field,value]of Object.entries(body.changes))record.values[headers.indexOf(field)]=value;sentLinks.push(body);return {ok:true};}return {completedStatuses:[],tables:{Planner:table,Tracker:productionState===undefined?undefined:{sheet:'Tracker',schema:{headers:['Related Record Type','Content Reference / Planner Row','Status'],fields:['Related Record Type','Content Reference / Planner Row','Status'].map((name,i)=>({name,column:i+1}))},rows:productionState===null?[]:[{id:'fixture',row:2,values:['Content',record.id,productionState]}]}}};}}};
const cache=new Map();function load(file){file=path.resolve(file);if(file===path.resolve('lib/studio/server.ts'))return mocks['@/lib/studio/server'];if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});new Function('require','module','exports',js)(name=>{if(name in mocks)return mocks[name];if(name.startsWith('@/'))return load(name.slice(2)+'.ts');if(name.startsWith('.')){const dest=path.resolve(path.dirname(file),name.endsWith('.mjs')?name:name+'.ts');if(dest===path.resolve('lib/meta/connections.ts'))return mocks['@/lib/meta/connections'];return load(dest);}return require(name)},mod,mod.exports);return mod.exports;}
const originalFetch=global.fetch;global.fetch=async(url,input)=>{const u=new URL(url);assert.equal(input.redirect,'manual');assert.equal(u.origin,'https://graph.facebook.com');assert.equal(input.method,'POST');const params=Object.fromEntries(new URLSearchParams(input.body));calls.push({path:u.pathname,params});
 if(u.pathname.endsWith('/feed')||u.pathname.endsWith('/media_publish')){
  if(failPublish==='network')throw Error('simulated lost response');if(failPublish==='rejected')return Response.json({error:{code:10}},{status:400});
  const id=String(++count),instagram=u.pathname.endsWith('/media_publish'),caption=instagram?'IG caption':params.message,url=instagram?'https://www.instagram.com/p/fixture'+id+'/':'https://www.facebook.com/'+page.id+'/posts/'+id;
  publicPosts.set(id,{id,is_published:true,permalink_url:instagram?undefined:url,permalink:instagram?url:undefined,caption,message:caption,created_time:new Date().toISOString(),timestamp:new Date().toISOString()});return Response.json({id});
 }
 return Response.json({id:String(++count)});
};
(async()=>{
 const {requireProduction}=load('lib/studio/auto-readiness.ts');
 productionState=undefined;
 await assert.rejects(()=>requireProduction(record.id,actor),/Could not verify/);
 productionState=null;
 await requireProduction(record.id,actor);
 productionState='In progress';
 await assert.rejects(()=>requireProduction(record.id,actor),/Complete all production tasks/);
 productionState='Done';
 await requireProduction(record.id,actor);
 const {contentPlan}=load('lib/studio/content-plan.ts');
 const {recordPresentation}=load('lib/studio/record-presentation.ts');
 const dataset=await mocks['@/lib/studio/server'].callStudio({});
 const sample={channel:'Instagram',format:'Photo',pageId:'page',caption:'Caption',assets:['pic'],approvedRevision:2};
 const label=(v,rev=2)=>recordPresentation(dataset,{source:'Planner',status:'Ready to Post',record:{...record,plan:contentPlan([v],[],rev)}}).label;
 assert.equal(label(sample),'Ready to Post');
 for(const v of [{caption:' '},{assets:[]},{approvedRevision:undefined}])assert.notEqual(label({...sample,...v}),'Ready to Post');
 assert.notEqual(label(sample,3),'Ready to Post');
 const manualFixture={channel:'Facebook',assets:[],caption:''};
 assert.equal(label(manualFixture),'Ready to Post');
 dataset.tables.Tracker.rows[0].values[2]='Open';
 for(const v of [manualFixture,sample])assert.notEqual(label(v),'Ready to Post');

 process.env.PLANNER_RUNTIME='vercel';process.env.AUTH_URL='https://planner.localalike.com';process.env.AUTH_SECRET='fixture-not-a-real-secret-'.repeat(3);
 const service=load('lib/studio/publishing/service.ts'),database=load('lib/studio/publishing/database.ts'),creative=load('lib/studio/creative-store.ts'),cm=load('lib/studio/creative-model.ts'),engine=load('lib/studio/publishing/engine.ts'),media=load('lib/studio/publishing/media.ts'),model=load('lib/studio/publishing/model.ts'),route=load('app/api/studio/publishing/route.ts'),mediaRoute=load('app/api/studio/publishing/media/route.ts');
 const {plannedDestinations,directDestination,autoPublishSettings}=load('lib/studio/destinations.ts');
 const caption='ไทย\nEnglish';
 const copy='ข้อความ\nArtwork copy';
 const legacy=plannedDestinations('LA: Facebook, LA: Instagram, LA: Facebook, Partner: Community: Blog',caption,copy);
 assert.deepEqual(legacy.map(item=>[item.account,item.channel]),[['LA','Facebook'],['LA','Instagram'],['Partner','Community: Blog']]);
 assert.ok(legacy.every(item=>!directDestination(item)&&item.pageId===''&&item.language===''&&item.caption===caption&&item.copy===copy&&item.mediaUrl===''));
 assert.deepEqual(plannedDestinations('',caption,copy),[]);
 const switched={...legacy[0],...autoPublishSettings(legacy[0],'Local Alike',page.id)};
 assert.ok(directDestination(switched));
 assert.equal(switched.format,'Photo');
 assert.equal(switched.caption,caption);
 assert.equal(switched.copy,copy);
 assert.equal(switched.language,'');
 assert.equal(autoPublishSettings({...switched,assets:['a','b']},switched.account,switched.pageId).format,'Carousel');
 assert.equal(directDestination({...switched,pageId:''}),false);

 const bytes=await sharp({create:{width:1000,height:1000,channels:4,background:{r:10,g:20,b:30,alpha:.5}}}).png().toBuffer();objects.set('studio-assets/M130/original',bytes);
 const version={id:crypto.randomUUID(),original:'studio-assets/M130/original',preview:'preview',thumbnail:'thumb',name:'fixture.png',width:1000,height:1000,size:bytes.length,by:actor,at:new Date().toISOString(),digest:Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex')};
 let review=await creative.saveCreative('M130',{action:'attach',revision:0},actor,true,version);review=await creative.saveCreative('M130',{action:'approve',revision:1},actor,true);
 const scopedUpload={...version,id:crypto.randomUUID()};
 const scoped=cm.applyCreativeCommand(cm.emptyCreative(),{action:'attach',revision:0,destinationId:'legacy-0'},actor,true,scopedUpload);
 assert.equal(scoped.assets[0].destinationId,'legacy-0');
 assert.throws(()=>cm.applyCreativeCommand(scoped,{action:'attach',revision:1,destinationId:'legacy-1',asset:scopedUpload.id},actor,true,{...version,id:crypto.randomUUID()}),/different destination/);
 const updatedScope=cm.applyCreativeCommand(scoped,{action:'attach',revision:1,destinationId:'legacy-0',asset:scopedUpload.id},actor,true,{...version,id:crypto.randomUUID()});
 assert.equal(updatedScope.assets[0].versions.length,2);
 const drafts=[{pageId:page.id,platform:'facebook',caption:'FB caption',assets:[version.id]},{pageId:page.id,platform:'instagram',caption:'IG caption',assets:[version.id]}];
 role='marketing_outsource';await assert.rejects(()=>service.preparePublishing('M130',2,drafts),/Publishing requires/);role='owner';postEdit=false;await assert.rejects(()=>service.preparePublishing('M130',2,drafts),/Publishing requires/);postEdit=true;
 const resolver=load('lib/studio/publishing/meta.ts'),connections=mocks['@/lib/meta/connections'],originalPages=connections.connectedPages;
 connections.connectedPages=async()=>[{...page,access_token:'limited'},page];
 debugCount=0;
 await assert.rejects(()=>resolver.publishingPage(page.id,'facebook',true),/temporarily limited/);
 assert.equal(debugCount,1);
 const hints=new Map();
 global.caches={default:{match:async k=>hints.get(k)?.clone(),put:async(k,v)=>hints.set(k,v)}};
 await resolver.publishingAccounts();await resolver.publishingAccounts();
 assert.equal(debugCount,2);
 await assert.rejects(()=>resolver.publishingPage(page.id,'instagram',true),/temporarily limited/);
 assert.equal(debugCount,3);
 delete global.caches;
 const analytics={...page,access_token:'analytics'};
 connections.connectedPages=async()=>[analytics,page];
 const accounts=await resolver.publishingAccounts();
 assert(accounts[0].facebook&&accounts[0].instagram&&accounts[0].issue.includes('earlier grant'));
 assert(!JSON.stringify(accounts).includes(page.access_token));
 for(const platform of ['facebook','instagram'])assert.equal(await resolver.publishingPage(page.id,platform,true),page);
 connections.connectedPages=async()=>[analytics,{...page,connectedBy:'other'}];
 await assert.rejects(()=>resolver.publishingPage(page.id,'facebook',true),/permission/);
 connections.connectedPages=async()=>[analytics,{...page,instagram_business_account:{id:'other'}}];
 await assert.rejects(()=>resolver.publishingPage(page.id,'instagram',true),/permission/);
 connections.connectedPages=originalPages;
 scopes=['pages_read_engagement'];await assert.rejects(()=>service.preparePublishing('M130',2,drafts),/permission/);scopes=['pages_manage_posts','pages_read_engagement','instagram_basic','instagram_content_publish'];
 granular=[{scope:'pages_manage_posts',target_ids:['other-page']}];await assert.rejects(()=>service.preparePublishing('M130',2,drafts),/permission/);granular=[];
 await assert.rejects(()=>service.preparePublishing('M130',1,drafts),/Approve/);
 const bad={...drafts[1],caption:'x'.repeat(2201)};assert.throws(()=>model.validateDraft(bad,review.state),/2,200/);
 assert.throws(()=>model.validateDraft({...drafts[0],assets:['foreign']},review.state),/changed/);
 const jobs=await service.preparePublishing('M130',2,drafts);assert.equal(jobs.length,2);assert.equal(calls.length,0,'review never publishes');
 await assert.rejects(()=>service.preparePublishing('M130',2,drafts),/already exists/);
 await assert.rejects(()=>creative.saveCreative('M130',{action:'comment',revision:2,asset:version.id,version:version.id,x:.5,y:.5,text:'change'},actor,true),/active publishing/);
 await assert.rejects(()=>service.assertNoPendingPublishing('M130'),/each publishing/);
 await assert.rejects(()=>service.assertPublishingEditable('M130'),/Cancel/);
 const fb=jobs.find(j=>j.payload.platform==='facebook'),ig=jobs.find(j=>j.payload.platform==='instagram');
 record.values[1]='Edited after approval';await assert.rejects(()=>service.advancePublishingJob('M130',fb.id,'advance'),/changed/);assert.equal(calls.length,0);record.values[1]='Saved caption';
 const held=await database.claimPublishingJob(fb.id);await assert.rejects(()=>database.claimPublishingJob(fb.id),/already running/);await database.updatePublishingJob(held.job,held.lease,true);
 let current=fb;for(let i=0;i<12&&current.status!=='published';i++)current=await service.advancePublishingJob('M130',fb.id,'advance');assert.equal(current.status,'published');assert(current.checkpoint.permalink);assert.equal(calls.filter(c=>c.path.endsWith('/feed')).length,1);
 await service.advancePublishingJob('M130',fb.id,'advance');assert.equal(calls.filter(c=>c.path.endsWith('/feed')).length,1,'published destination is never resent');
 await service.advancePublishingJob('M130',fb.id,'saveLink');assert.equal(sentLinks.length,1);assert.equal(record.values[5],current.checkpoint.permalink);assert.equal(record.values[3],'Urgent','whole content not marked Posted');
 current=ig;for(let i=0;i<15&&current.status!=='published';i++)current=await service.advancePublishingJob('M130',ig.id,'advance');assert.equal(current.status,'published');assert.equal(calls.filter(c=>c.path.endsWith('/media_publish')).length,1);await service.assertNoPendingPublishing('M130');
 const cancelled=sql.prepare("INSERT INTO studio_publishing (id,content_id,page_id,platform,status,payload_json,checkpoint_json,created_at,updated_at) VALUES (?,'M130',?,'facebook','cancelled',?,'{\"media\":[]}',?,?)");for(let i=0;i<110;i++)cancelled.run(crypto.randomUUID(),page.id,JSON.stringify(fb.payload),new Date().toISOString(),new Date().toISOString());const heldId=crypto.randomUUID();sql.prepare("INSERT INTO studio_publishing (id,content_id,page_id,platform,status,payload_json,checkpoint_json,created_at,updated_at) VALUES (?,'M130','history-test','facebook','uncertain',?,'{\"media\":[]}','2000-01-01','2000-01-01')").run(heldId,JSON.stringify(fb.payload));await assert.rejects(()=>service.assertNoPendingPublishing('M130'),/each publishing/);await assert.rejects(()=>service.assertPublishingEditable('M130'),/Cancel/);sql.prepare("UPDATE studio_publishing SET status='cancelled' WHERE id=?").run(heldId);
 const jpeg=await media.publishingJpeg('M130',version);assert.equal((await sharp(jpeg).metadata()).format,'jpeg');assert.equal((await sharp(jpeg).metadata()).hasAlpha,false);
 await assert.rejects(()=>media.publishingJpeg('M130',{...version,digest:'forged'}),/integrity/);
 const signed=new URL(await media.publishingMediaUrl(ig.id,0)),expires=Number(signed.searchParams.get('expires')),sig=signed.searchParams.get('sig');assert(await media.verifyPublishingMedia(ig.id,0,expires,sig));assert(!await media.verifyPublishingMedia(ig.id,1,expires,sig));assert(!await media.verifyPublishingMedia(ig.id,0,1,sig));
 assert.equal((await mediaRoute.GET(new Request(signed))).status,404,'signed media access ends after publication');
 const privateUrl='https://planner.localalike.com/api/studio/publishing/media?job='+ig.id+'&index=0';actor=null;assert.equal((await mediaRoute.GET(new Request(privateUrl))).status,401);actor='bass@localalike.com';assert.equal((await mediaRoute.GET(new Request(privateUrl))).status,200);
 // Isolated engine receipts exercise ambiguous public writes and lost-ack recovery.
 const fresh=()=>({...structuredClone(fb),status:'publishing',checkpoint:{media:['11']}});
 let test=fresh(),sent=0,durable;const port={save:async()=>{durable=structuredClone(test)},post:async()=>{sent++;throw Error('network timeout')},read:async()=>({}),mediaUrl:async()=>''};await engine.advancePublishing(test,port);assert.equal(test.status,'uncertain');await engine.advancePublishing(test,port);assert.equal(sent,1,'ambiguous publish never repeats');
 test=fresh();test.checkpoint.inflight=true;sent=0;await engine.advancePublishing(test,port);assert.equal(test.status,'uncertain');assert.equal(sent,0,'expired public-write lease reconciles instead of reposting');
 test=fresh();let saves=0;const lost={...port,save:async()=>{saves++;if(saves===2)throw Error('lost DB acknowledgement');durable=structuredClone(test)},post:async()=>{sent++;return '901'}};await assert.rejects(()=>engine.advancePublishing(test,lost),/lost DB/);assert(durable.checkpoint.inflight);test=durable;await engine.advancePublishing(test,{...port,save:async()=>{}});assert.equal(test.status,'uncertain');
 test={...fresh(),status:'preparing',checkpoint:{media:[],inflight:true}};await engine.advancePublishing(test,port);assert.equal(test.status,'failed','unpublished preparation can be safely retried');
 const origin='https://planner.localalike.com';assert.equal((await route.POST(new Request(origin+'/api/studio/publishing',{method:'POST',headers:{origin:'https://evil.example'},body:'{}'}))).status,403);
 assert.equal((await route.POST(new Request(origin+'/api/studio/publishing',{method:'POST',headers:{origin,'content-length':'70000'},body:'{}'}))).status,413);
 const carousel={...structuredClone(ig),status:'ready',checkpoint:{media:[]},payload:{...ig.payload,graphics:[version,{...version,id:crypto.randomUUID()}]}};test=carousel;const sequence=[];let next=200;const carouselPort={save:async()=>{},mediaUrl:async i=>'https://example.test/'+i+'.jpg',post:async(path,params)=>{sequence.push({path,params});return String(++next)},read:async(path,params)=>params.fields==='status_code'?{status_code:'FINISHED'}:{id:String(next),permalink:'https://www.instagram.com/p/carousel/'}};for(let i=0;i<20&&test.status!=='published';i++)await engine.advancePublishing(test,carouselPort);assert.equal(test.status,'published');assert.equal(sequence.filter(s=>s.params.is_carousel_item==='true').length,2);assert(sequence.some(s=>s.params.media_type==='CAROUSEL'&&s.params.children==='201,202'));assert.equal(sequence.filter(s=>s.path.endsWith('/media_publish')).length,1);
 const destinationStore=load('lib/studio/destination-store.ts');
 const seed=await destinationStore.destinationOverview('M130');
 const withLink={...seed.versions[0],liveUrl:'https://example.test/example-post'};
 const saved=await destinationStore.saveDestinations('M130',seed.revision,[withLink,...seed.versions.slice(1)]);
 assert.equal(saved.versions[0].manualPosted,false);
 const marked=await destinationStore.saveDestinations('M130',saved.revision,saved.versions,undefined,withLink.id);
 assert.equal(marked.versions[0].manualPosted,true);
 await assert.rejects(()=>destinationStore.saveDestinations('M130',marked.revision,marked.versions,undefined,'missing'),/Invalid destination/);
 const scheduleRoute=load('app/api/internal/studio-publish/route.ts');
 const scheduledId=crypto.randomUUID(),schedulerSecret='synthetic-scheduler-secret-'.repeat(3);
 const req=(headers={})=>new Request(origin+'/api/internal/studio-publish',{method:'POST',headers,body:scheduledId});
 assert.equal((await scheduleRoute.POST(req())).status,503);
 process.env.PLANNER_PUBLISH_SCHEDULER_ENABLED='true';process.env.PLANNER_META_SCHEDULER_SECRET=schedulerSecret;
 assert.equal((await scheduleRoute.POST(req())).status,401);
 const {signScheduler}=load('lib/platform/scheduler-security.ts');
 const signedSchedule=await signScheduler(scheduledId,schedulerSecret);
 const schedulerHeaders={'X-Planner-Timestamp':signedSchedule.timestamp,'X-Planner-Signature':signedSchedule.signature};
 sql.prepare("INSERT INTO studio_publishing (id,content_id,page_id,platform,status,payload_json,checkpoint_json,created_at,updated_at) VALUES (?,'M130','schedule-test','facebook','ready',?,'{\"media\":[]}','2000-01-01','2000-01-01')").run(scheduledId,JSON.stringify({...fb.payload,scheduledAt:Date.now()+3600000}));
 assert.equal((await scheduleRoute.POST(req(schedulerHeaders))).status,409,'future draft never runs');
 assert.equal((await scheduleRoute.POST(req({...schedulerHeaders,Origin:origin}))).status,401,'web origins cannot use scheduler');
 const connected={...marked.versions[0],id:'scheduled-test',channel:'Facebook',pageId:page.id,format:'Photo',caption:fb.payload.caption,assets:[version.id],liveUrl:''};
 const approvedDestination=await destinationStore.saveDestinations('M130',marked.revision,[...marked.versions,connected],connected.id);
 assert.equal(approvedDestination.versions.at(-1).approvedRevision,2);
 record.values[5]='';
 const duePayload={...fb.payload,destinationId:connected.id,scheduledAt:Date.now()-1000};
 sql.prepare('UPDATE studio_publishing SET payload_json=? WHERE id=?').run(JSON.stringify(duePayload),scheduledId);
 productionState=null; // Schedule without creating a production task.
 const future=Date.now()+7200000;
 const move=()=>service.preparePublishing('M130',2,[{...drafts.find(d=>d.platform==='facebook')}],{
  destinationId:connected.id,scheduledAt:future,replace:{id:scheduledId,revision:0}
 });
 const moved=await move();
 assert.equal(moved.find(j=>j.id===scheduledId).payload.scheduledAt,future);
 const originalPage=page.id;
 page.id='123456789';
 const redirect=()=>destinationStore.saveDestinations('M130',approvedDestination.revision,[...marked.versions,{...connected,pageId:page.id}]);
 postEdit=false;
 await assert.rejects(redirect,/Publishing requires/);
 postEdit=true;
 sql.prepare('UPDATE studio_publishing SET lease_until=? WHERE id=?').run(Date.now()+30000,scheduledId);
 await assert.rejects(redirect,/schedule changed/);
 sql.prepare('UPDATE studio_publishing SET lease_until=0 WHERE id=?').run(scheduledId);
 const routed=await redirect();
 const changedJob=await database.getPublishingJob(scheduledId);
 assert.equal(changedJob.payload.scheduledAt,future);
 assert.equal(changedJob.payload.targetId,page.id);
 assert.equal(changedJob.status,'ready');
 await service.checkSchedule(changedJob);
 productionState='In progress'; // A newly linked task must hold the scheduled post.
 await assert.rejects(()=>service.checkSchedule(changedJob),/Complete all production tasks/);
 productionState='Done';
 await service.checkSchedule(changedJob);
 productionState=null;
 const manual=await destinationStore.saveDestinations('M130',routed.revision,[...marked.versions,{...connected,pageId:''}]);
 assert.equal(manual.versions.at(-1).plannedAt,future);
 assert.equal((await database.getPublishingJob(scheduledId)).status,'cancelled');
 page.id=originalPage;
 sql.prepare("UPDATE studio_publishing SET page_id='schedule-test',status='ready',revision=1,payload_json=? WHERE id=?").run(JSON.stringify(moved.find(j=>j.id===scheduledId).payload),scheduledId);
 sql.prepare("UPDATE studio_destinations SET revision=?,versions=? WHERE content_id='M130'").run(approvedDestination.revision,JSON.stringify(approvedDestination.versions));
 const health='health:'+'studio-publish'.padEnd(29,'.'),healthSig=await signScheduler(health,schedulerSecret);
 const ping=signature=>scheduleRoute.POST(new Request(origin+'/api/internal/studio-publish',{method:'POST',body:health,headers:{'X-Planner-Timestamp':healthSig.timestamp,'X-Planner-Signature':signature}}));
 assert.equal((await ping('bad')).status,401);
 assert.equal((await ping(healthSig.signature)).status,204);
 const probe='check:'+scheduledId, signature=await signScheduler(probe,schedulerSecret);
 const preflight=()=>scheduleRoute.POST(new Request(origin+'/api/internal/studio-publish',{method:'POST',body:probe,headers:{'X-Planner-Timestamp':signature.timestamp,'X-Planner-Signature':signature.signature}}));
 const beforeProbe=calls.length;
 sql.exec(fs.readFileSync('cloudflare/studio-schedule-checks.sql','utf8'));
 const {runStudioPublishSchedule}=load('cloudflare/studio-publish-scheduler.ts');
 const workerEnv={DB:db,PLANNER_PUBLISH_SCHEDULER_ENABLED:'true',PLANNER_META_SCHEDULER_SECRET:schedulerSecret};
 await runStudioPublishSchedule(workerEnv,(url,init)=>{
  assert.equal(init.redirect,'manual','Workers reject error redirect mode and must not follow redirects');
  return scheduleRoute.POST(new Request(url,init));
 });
 // The first passes make the publishing JPEGs ('warming', 202), one image per request; the last one validates.
 for(let i=0;i<6&&sql.prepare("SELECT code FROM studio_schedule_checks WHERE phase='check' AND job=?").get(scheduledId).code===202;i++){
  sql.prepare("UPDATE studio_schedule_checks SET checked=checked-55000 WHERE job=?").run(scheduledId);
  await runStudioPublishSchedule(workerEnv,(url,init)=>scheduleRoute.POST(new Request(url,init)));
 }
 assert.equal(sql.prepare("SELECT code FROM studio_schedule_checks WHERE phase='check' AND job=?").get(scheduledId).code,200);
 await runStudioPublishSchedule(workerEnv,()=>assert.fail('probe repeated too soon'));
 assert.equal((await preflight()).status,200);
 assert.equal(calls.length,beforeProbe);
 assert.equal((await database.getPublishingJob(scheduledId)).revision,1);
 await assert.rejects(move,/Review changed/);
 assert.equal((await scheduleRoute.POST(req(schedulerHeaders))).status,409,'previous trigger cannot run after rescheduling');
 sql.prepare('UPDATE studio_publishing SET payload_json=? WHERE id=?').run(JSON.stringify(duePayload),scheduledId);
 const {publishingNotices}=load('lib/studio/publishing/notices.ts');
 assert.equal((await publishingNotices(table,actor,Date.now()+360000)).length,1);
 assert.equal((await publishingNotices(table,'other@example.test',Date.now()+360000)).length,0);
 assert.equal((await publishingNotices(table,actor,Date.now())).length,0);
 const postsBefore=calls.filter(c=>c.path.endsWith('/feed')).length;
 actor=null;role='marketing_outsource';
 assert.equal((await scheduleRoute.POST(req(schedulerHeaders))).status,403,'revoked approver cannot publish unattended');
 role='owner';
 const result=await scheduleRoute.POST(req(schedulerHeaders));
 assert.equal(result.status,200);
 assert.equal((await result.json()).status,'published');
 assert.equal((await publishingNotices(table,'bass@localalike.com',Date.now()+360000)).length,0);
 assert.equal((await scheduleRoute.POST(req(schedulerHeaders))).status,200);
 assert.equal(calls.filter(c=>c.path.endsWith('/feed')).length,postsBefore+1,'signed scheduled steps publish exactly once');
 actor='bass@localalike.com';

 const receipt=await database.getPublishingJob(scheduledId);
 assert.equal(receipt.checkpoint.linkSaved,true);
 assert.equal(record.values[5],receipt.checkpoint.permalink);
 assert.equal(record.values[3],'Urgent','waiting for remaining manual destination');
 const {allDelivered}=load('lib/studio/publishing/completion.ts');
 const instagram={...connected,id:'other',channel:'Instagram'};
 const igReceipt={...receipt,payload:{...receipt.payload,platform:'instagram',destinationId:instagram.id},checkpoint:{permalink:'https://www.instagram.com/p/test/'}};
 assert.equal(allDelivered([connected,instagram],[receipt,igReceipt]),true);
 for(const status of ['failed','checking','uncertain','ready','cancelled'])
  assert.equal(allDelivered([connected,instagram],[receipt,{...igReceipt,status}]),false);
 const mixed=approvedDestination.versions.map((v,i)=>i===1?{...v,liveUrl:'https://example.test/second'}:v);
 await destinationStore.saveDestinations('M130',approvedDestination.revision,mixed,undefined,mixed[1].id);
 assert.equal(record.values[3],'Posted');
 assert.equal(sentLinks.at(-1).action,'v4.completeWorkflow');
 assert.equal(sentLinks.at(-1).taskCompletionAllowed,true);
 await service.advancePublishingJob('M130',scheduledId,'saveLink');
 assert.equal(sentLinks.filter(b=>b.action==='v4.completeWorkflow').length,1);
 // Automatic delivery last, including retry after a verified receipt.
 record.values[3]='Urgent';
 const automatic=[connected,instagram];
 sql.prepare("UPDATE studio_destinations SET versions=?,revision=revision+1 WHERE content_id='M130'").run(JSON.stringify(automatic));
 sql.prepare("INSERT INTO studio_publishing (id,content_id,page_id,platform,status,payload_json,checkpoint_json,created_at,updated_at) VALUES (?,'M130','ig-extra','instagram','published',?,?,'2026-01-01','2026-01-01')").run(crypto.randomUUID(),JSON.stringify(igReceipt.payload),JSON.stringify(igReceipt.checkpoint));
 actor=null;
 await service.advancePublishingJob('M130',scheduledId,'saveLink',undefined,true);
 assert.equal(record.values[3],'Posted');
 assert.equal(calls.filter(c=>c.path.endsWith('/feed')).length,postsBefore+1);
 actor='bass@localalike.com';
 const {advancePublishing}=load('lib/studio/publishing/engine.ts');
 const {validateDraft}=load('lib/studio/publishing/model.ts');
 const mp4=Buffer.from([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]);
 objects.set(videoKey,mp4);
 const video={...version,mediaType:'video',original:videoKey,size:mp4.length,digest:Buffer.from(await crypto.subtle.digest('SHA-256',mp4)).toString('hex')};
 const videoJobId=crypto.randomUUID();
 sql.prepare("INSERT INTO studio_publishing (id,content_id,page_id,platform,status,payload_json,checkpoint_json,created_at,updated_at) VALUES (?,'M130','video-test','facebook','preparing',?,'{}','2000-01-01','2000-01-01')")
  .run(videoJobId,JSON.stringify({...fb.payload,video:true,graphics:[video]}));
 const videoUrl=await media.publishingMediaUrl(videoJobId,0);
 actor=null;
 const head=await mediaRoute.HEAD(new Request(videoUrl,{method:'HEAD'}));
 assert.equal(head.headers.get('Content-Type'),'video/mp4');
 assert.equal(head.headers.get('Content-Length'),String(mp4.length));
 const partial=await mediaRoute.GET(new Request(videoUrl,{headers:{Range:'bytes=4-7'}}));
 assert.equal(partial.status,206);
 assert.equal(await partial.text(),'ftyp');
 assert.equal((await mediaRoute.GET(new Request(videoUrl.replace(/sig=.*/,'sig=invalid')))).status,404);
 actor='bass@localalike.com';
 const videoDraft={pageId:page.id,platform:'facebook',assets:[video.id],caption:'Test clip'};
 const videoState={assets:[{id:video.id,versions:[video]}]};
 assert.throws(()=>validateDraft(videoDraft,videoState),/image files/);
 assert.equal(validateDraft(videoDraft,videoState,true)[0],video);
 const manualVideo={...legacy[0],format:'Video',assets:[video.id]};
 assert.equal(directDestination({...manualVideo,pageId:page.id}),false,'legacy videos require explicit opt-in');
 assert.equal(directDestination({...manualVideo,...autoPublishSettings(manualVideo,'Local Alike',page.id)}),true);

 for(const platform of ['facebook','instagram']){
  const job={...fb,status:'ready',payload:{...fb.payload,platform,video:true,graphics:[video],caption:'Test clip'},checkpoint:{media:[]}};
  const requests=[];
  const port={save:async()=>{},mediaUrl:async()=> 'https://example.test/signed.mp4',post:async(path,params)=>{requests.push({path,params});return '123';},
   read:async(path,params)=>params.fields==='status_code'?{status_code:'FINISHED'}:platform==='facebook'
    ?{id:'123',status:{video_status:'ready'},permalink_url:'/page/videos/123/'}
    :{id:'123',permalink:'https://www.instagram.com/reel/abcd/'}};
  for(let step=0;step<8&&job.status!=='published';step++)await advancePublishing(job,port);
  assert.equal(job.status,'published');
  assert.equal(requests.length,platform==='facebook'?1:2);
  if(platform==='facebook')assert.deepEqual(requests[0],{path:page.id+'/videos',params:{file_url:'https://example.test/signed.mp4',description:'Test clip',published:'true'}});
  else{
   assert.equal(requests[0].params.media_type,'REELS');
   assert.equal(requests[0].params.video_url,'https://example.test/signed.mp4');
   assert.equal(requests[1].params.creation_id,'123');
  }
  await advancePublishing(job,port);
  assert.equal(requests.length,platform==='facebook'?1:2);
 }
 const uncertainVideo={...fb,status:'publishing',payload:{...fb.payload,video:true},checkpoint:{media:[],inflight:true}};
 await advancePublishing(uncertainVideo,{save:async()=>{},post:async()=>assert.fail('Do not retry a possibly public video')});
 assert.equal(uncertainVideo.status,'uncertain');

 console.log('PASS real SQLite publishing drafts, permissions/granular scopes, frozen approvals, FB/IG receipts, leases, lost-ack duplicate prevention, image conversion/signatures, private access and carousel ordering. Synthetic Meta only; no public post sent.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{global.fetch=originalFetch});
