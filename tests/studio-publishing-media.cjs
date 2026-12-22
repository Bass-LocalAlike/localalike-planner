// Regression for the 22 Dec 2026 M299 incident: on Cloudflare Workers the publishing image route could not load sharp,
// Meta's download got a 404 and every scheduled Facebook/Instagram image post was rejected (codes 324 / 9004).
// Synthetic Meta only: no request leaves this process and no public post is sent.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),sharp=require('sharp');
const {DatabaseSync}=require('node:sqlite');

const objects=new Map(),meta=new Map();let gets=0,puts=0;
const stream=bytes=>new ReadableStream({start(c){c.enqueue(bytes);c.close();}});
const env={BUCKET:{
 async head(key){const b=objects.get(key);return b?{size:b.length,customMetadata:meta.get(key),httpMetadata:{contentType:meta.get(key).type}}:null;},
 async get(key){gets++;const b=objects.get(key);return b?{size:b.length,body:stream(b),customMetadata:meta.get(key),httpMetadata:{contentType:meta.get(key).type}}:null;},
 async put(key,bytes,o){puts++;objects.set(key,new Uint8Array(bytes));meta.set(key,{...o.customMetadata,type:o.httpMetadata.contentType});},
}};
class CreativeError extends Error{constructor(m,status=400){super(m);this.status=status;}}
let sharpMissing=false;
const mocks={'server-only':{},'cloudflare:workers':{env},'@/lib/meta/redirect-uri':{metaRedirectUri:()=>'https://planner.localalike.com/api/meta/callback'},
 '../creative-access':{CreativeError},'@/lib/studio/creative-access':{CreativeError}};
const cache=new Map();
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
 const mod={exports:{}};cache.set(file,mod);
 const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const req=name=>{
  if(name in mocks)return mocks[name];
  if(name==='sharp'){if(sharpMissing)throw Error("Cannot find module 'sharp'");return sharp;}
  if(name.startsWith('@/'))return load(resolveTs(path.resolve(name.slice(2))));
  if(name.startsWith('.'))return load(resolveTs(path.resolve(path.dirname(file),name)));
  return require(name);
 };
 new Function('require','module','exports',out)(req,mod,mod.exports);return mod.exports;
}
const resolveTs=p=>['.ts','.tsx','/index.ts'].map(x=>p+x).find(fs.existsSync)||p;
// Dynamic import() inside media.ts is transpiled to require; keep that path going through the same loader.
const J=load('lib/studio/publishing/jpeg.ts');
const digest=async b=>Buffer.from(await crypto.subtle.digest('SHA-256',b)).toString('hex');
const pixel=async(jpeg,x,y)=>{const {data,info}=await sharp(Buffer.from(jpeg)).raw().toBuffer({resolveWithObject:true});const i=(y*info.width+x)*info.channels;return [data[i],data[i+1],data[i+2]];};

(async()=>{
 // 1. The pure converter, on every PNG layout Creative accepts, and on JPEG orientation.
 const rgba=await sharp({create:{width:1920,height:1920,channels:4,background:{r:200,g:0,b:0,alpha:0}}}).composite([{input:await sharp({create:{width:960,height:1920,channels:4,background:{r:0,g:0,b:255,alpha:1}}}).png().toBuffer(),left:960,top:0}]).png().toBuffer();
 let out=J.publishingJpegFrom(new Uint8Array(rgba)),info=await sharp(Buffer.from(out)).metadata();
 assert.equal(info.format,'jpeg');assert.equal(info.width,1080);assert.equal(info.height,1080);assert.equal(info.hasAlpha,false);
 assert.deepEqual((await pixel(out,100,540)).map(v=>v>245),[true,true,true],'transparent area becomes white, not black');
 const blue=await pixel(out,900,540);assert(blue[2]>230&&blue[0]<25,'opaque colour kept');
 const tall=await sharp({create:{width:1080,height:1350,channels:3,background:'#336699'}}).png().toBuffer();
 info=await sharp(Buffer.from(J.publishingJpegFrom(new Uint8Array(tall)))).metadata();assert.deepEqual([info.width,info.height],[1080,1350],'4:5 kept, never enlarged or cropped');
 const small=await sharp({create:{width:600,height:400,channels:3,background:'#123456'}}).png().toBuffer();
 info=await sharp(Buffer.from(J.publishingJpegFrom(new Uint8Array(small)))).metadata();assert.deepEqual([info.width,info.height],[600,400],'small image not enlarged');
 const palette=await sharp({create:{width:300,height:300,channels:3,background:'#ff8800'}}).png({palette:true}).toBuffer();
 {const p=await pixel(J.publishingJpegFrom(new Uint8Array(palette)),10,10);assert(Math.abs(p[0]-255)<8&&Math.abs(p[1]-136)<8&&p[2]<8,'palette PNG '+p);}
 const deep=await sharp({create:{width:200,height:100,channels:3,background:'#00ff00'}}).png().toColourspace('rgb16').toBuffer();
 assert((await pixel(J.publishingJpegFrom(new Uint8Array(deep)),5,5))[1]>240,'16-bit PNG');
 const grey=await sharp({create:{width:200,height:100,channels:3,background:'#808080'}}).greyscale().png().toBuffer();
 assert(Math.abs((await pixel(J.publishingJpegFrom(new Uint8Array(grey)),5,5))[0]-128)<6,'greyscale PNG');
 const rotated=await sharp({create:{width:400,height:200,channels:3,background:'#ffffff'}}).jpeg().withMetadata({orientation:6}).toBuffer();
 assert.equal(J.jpegOrientation(new Uint8Array(rotated)),6);
 info=await sharp(Buffer.from(J.publishingJpegFrom(new Uint8Array(rotated)))).metadata();assert.deepEqual([info.width,info.height],[200,400],'EXIF rotation applied like sharp.rotate()');
 const webp=await sharp({create:{width:20,height:20,channels:3,background:'#fff'}}).webp().toBuffer();
 assert.throws(()=>J.publishingJpegFrom(new Uint8Array(webp)),/WebP/);
 assert.throws(()=>J.publishingJpegFrom(new TextEncoder().encode('<html>Not found</html>')),/not a PNG or JPEG/);
 const huge=new Uint8Array(await sharp({create:{width:3200,height:3200,channels:3,background:'#fff'}}).png({compressionLevel:9}).toBuffer());
 assert.throws(()=>J.publishingJpegFrom(huge),/3000/);

 // 2. The route on Workers: sharp unavailable, the M299 case. It now serves a JPEG and keeps it for Meta's next download.
 globalThis.navigator={userAgent:'Cloudflare-Workers'};sharpMissing=true;
 const media=load('lib/studio/publishing/media.ts');
 const original='studio-assets/M299/carousel-1.png',bytes=new Uint8Array(rgba);objects.set(original,bytes);meta.set(original,{contentId:'M299',type:'image/png'});
 const graphic={id:'g1',original,digest:await digest(bytes),size:bytes.length,width:1920,height:1920};
 assert.equal(await media.publishingCopyReady('M299',graphic),false);
 const first=await media.publishingJpeg('M299',graphic);
 assert.equal((await sharp(Buffer.from(first)).metadata()).format,'jpeg','Workers path no longer depends on sharp');
 assert.equal(puts,1);assert.equal(meta.get(media.publishingCopyKey(graphic)).digest,graphic.digest,'copy is bound to the approved digest');
 assert.equal(await media.publishingCopyReady('M299',graphic),true);
 const before=gets,second=await media.publishingJpeg('M299',graphic);
 assert.deepEqual(second,first);assert.equal(gets-before,1,'second download reads only the kept copy');
 assert.equal(await media.publishingCopyReady('M299',{...graphic,digest:'0'.repeat(64)}),false,'a copy of different approved bytes is never reused');
 await assert.rejects(()=>media.publishingJpeg('M299',{...graphic,original:'studio-assets/M299/missing.png'}),/unavailable/);
 objects.set('studio-assets/M299/bad.webp',new Uint8Array(webp));meta.set('studio-assets/M299/bad.webp',{contentId:'M299',type:'image/webp'});
 const webpDigest=await digest(new Uint8Array(webp));
 await assert.rejects(()=>media.publishingJpeg('M299',{...graphic,original:'studio-assets/M299/bad.webp',digest:webpDigest}),e=>e.status===422&&/WebP/.test(e.message));
 const expired=Math.floor(Date.now()/1000)-1;
 process.env.AUTH_SECRET='x'.repeat(40);
 assert.equal(await media.verifyPublishingMedia('job',0,expired,'a'.repeat(64)),false,'expired media address refused');
 const url=new URL(await media.publishingMediaUrl('job-1',2));assert.equal(url.origin,'https://planner.localalike.com');
 assert.equal(await media.verifyPublishingMedia('job-1',2,Number(url.searchParams.get('expires')),url.searchParams.get('sig')),true);
 assert.equal(await media.verifyPublishingMedia('job-1',3,Number(url.searchParams.get('expires')),url.searchParams.get('sig')),false,'index-bound');

 // 3. Engine: bounded retries, history check before a public resend, partial failure resumes, one destination alone.
 const engine=load('lib/studio/publishing/engine.ts');
 const job=(platform,n=3,status='ready')=>({id:'j-'+platform,contentId:'M201',status,revision:0,lease:'',leaseUntil:0,createdAt:new Date().toISOString(),
  payload:{platform,pageId:'p1',targetId:platform==='facebook'?'p1':'ig1',caption:platform==='facebook'?'คำบรรยายไทย':'English caption',graphics:Array.from({length:n},(_,i)=>({id:'g'+i})),scheduledAt:Date.now()},checkpoint:{media:[]}});
 const meta400=(code)=>Object.assign(Error('Meta rejected this request (code '+code+').'),{definite:true,code});
 const run=async(j,port,steps=40)=>{for(let i=0;i<steps&&!['published','failed','uncertain'].includes(j.status);i++){if(j.checkpoint.retryAt)j.checkpoint.retryAt=Date.now()-1;await engine.advancePublishing(j,port);}return j;};
 const portFor=(opts={})=>{const posts=[],history=opts.history||[];return {posts,port:{save:async()=>{},mediaUrl:async i=>'https://planner.localalike.com/m?i='+i,
  read:async(p,params)=>{if(p.endsWith('/published_posts')||p.endsWith('/media'))return {data:history};if(params.fields==='status_code')return {status_code:'FINISHED'};return {id:p,is_published:true,permalink_url:'https://www.facebook.com/LocalAlike/posts/1',permalink:'https://www.instagram.com/p/abc/'};},
  post:async(p,params)=>{posts.push([p,params]);const fail=opts.fail?.(p,posts.length);if(fail)throw fail;return p.endsWith('/feed')?'p1_99':String(500+posts.length);}}};};
 // Multi-image Facebook: second upload hits a temporary media error once, then resumes without re-uploading the first.
 let t=portFor({fail:(p,n)=>n===2?meta400(324):null}),fb=await run(job('facebook'),t.port);
 assert.equal(fb.status,'published');assert.equal(t.posts.filter(([p])=>p.endsWith('/photos')).length,4,'3 images + 1 retried upload');
 assert.equal(t.posts.filter(([p])=>p.endsWith('/feed')).length,1);assert.equal(fb.checkpoint.media.length,3);
 assert.deepEqual(JSON.parse(t.posts.find(([p])=>p.endsWith('/feed'))[1].attached_media).map(m=>m.media_fbid),fb.checkpoint.media,'attachment order kept');
 assert(t.posts.filter(([p])=>p.endsWith('/photos')).every(([,q])=>q.published==='false'),'photos uploaded unpublished');
 // Persistent rate limit: exactly MAX_RETRIES retries with growing waits, then a failed job that alerts.
 const waits=[];t=portFor({fail:()=>meta400(4)});let limited=job('facebook',1);
 for(let i=0;i<10&&limited.status!=='failed';i++){if(limited.checkpoint.retryAt){waits.push(limited.checkpoint.retryAt-Date.now());limited.checkpoint.retryAt=Date.now()-1;}await engine.advancePublishing(limited,t.port);}
 assert.equal(limited.status,'failed');assert.equal(t.posts.length,engine.MAX_RETRIES+1);
 assert(waits.length===engine.MAX_RETRIES&&waits[0]<waits[1]&&waits[1]<waits[2]&&waits[2]<=8*60000,'bounded exponential backoff');
 // While waiting, nothing is sent.
 t=portFor({fail:()=>meta400(17)});const waiting=job('instagram',1);await engine.advancePublishing(waiting,t.port);await engine.advancePublishing(waiting,t.port);
 const sent=t.posts.length;await engine.advancePublishing(waiting,t.port);assert.equal(t.posts.length,sent,'no request before retryAt');
 // A permanent error fails at once.
 t=portFor({fail:()=>meta400(100)});assert.equal((await run(job('facebook',1),t.port)).status,'failed');assert.equal(t.posts.length,1);
 // Public post rejected with a recoverable code, but the account shows it went out: no second post.
 const ig=job('instagram',2);let calls=0;
 t=portFor({fail:(p)=>p.endsWith('/media_publish')&&++calls===1?meta400(2):null,history:[{id:'777',caption:'English caption',timestamp:new Date(Date.now()+1000).toISOString(),permalink:'https://www.instagram.com/p/abc/'}]});
 const igDone=await run(ig,t.port);assert.equal(igDone.status,'published');assert.equal(igDone.checkpoint.postId,'777');
 assert.equal(t.posts.filter(([p])=>p.endsWith('/media_publish')).length,1,'history check prevented a duplicate');
 assert.equal(t.posts.filter(([p,q])=>p.endsWith('/media')&&q.media_type==='CAROUSEL').length,1,'carousel parent created once');
 // ... and when the history shows nothing, the post is sent once more.
 calls=0;t=portFor({fail:(p)=>p.endsWith('/feed')&&++calls===1?meta400(2):null});const again=await run(job('facebook',1),t.port);
 assert.equal(again.status,'published');assert.equal(t.posts.filter(([p])=>p.endsWith('/feed')).length,2);
 // A lost response on the public step is never retried automatically.
 t=portFor({fail:(p)=>p.endsWith('/feed')?Error('network'):null});assert.equal((await run(job('facebook',1),t.port)).status,'uncertain');
 assert.equal(t.posts.filter(([p])=>p.endsWith('/feed')).length,1);
 // Single-image Instagram and video Facebook keep their paths.
 t=portFor();const single=await run(job('instagram',1),t.port);assert.equal(single.status,'published');assert.equal(t.posts[0][1].caption,'English caption');
 t=portFor();const video={...job('facebook',1),payload:{...job('facebook',1).payload,video:true}};
 t.port.read=async(p)=>({id:p,status:{video_status:'ready'},permalink_url:'/LocalAlike/videos/5'});
 assert.equal((await run(video,t.port)).status,'published');assert(t.posts.some(([p])=>p.endsWith('/videos')));
 // One destination failing does not touch the other.
 const a=job('facebook',1),b=job('instagram',1);await run(a,portFor({fail:()=>meta400(100)}).port);assert.equal((await run(b,portFor().port)).status,'published');assert.equal(a.status,'failed');

 // 4. Scheduler: 'warming' preflight is checked again within a minute, is not an alert, and a real run still comes first.
 const sql=new DatabaseSync(':memory:');
 sql.exec("CREATE TABLE studio_publishing (id TEXT PRIMARY KEY,content_id TEXT,page_id TEXT,platform TEXT,status TEXT,payload_json TEXT,checkpoint_json TEXT,revision INTEGER DEFAULT 0,lease TEXT DEFAULT '',lease_until INTEGER DEFAULT 0,created_at TEXT,updated_at TEXT);CREATE TABLE studio_schedule_checks (job TEXT NOT NULL, phase TEXT NOT NULL, due INTEGER NOT NULL, checked INTEGER NOT NULL, code INTEGER NOT NULL, PRIMARY KEY(job,phase));");
 const statement=q=>{let v=[];return {bind(...x){v=x;return this},async first(){return sql.prepare(q).get(...v)||null},async all(){return {results:sql.prepare(q).all(...v)}},async run(){sql.prepare(q).run(...v);return {}}}};
 const due=Date.now()+3*3600000;sql.prepare("INSERT INTO studio_publishing (id,content_id,page_id,platform,status,payload_json,checkpoint_json,created_at,updated_at) VALUES ('job-w','M201','p1','facebook','ready',?,'{}','','')").run(JSON.stringify({scheduledAt:due,approvedBy:'bass@localalike.com'}));
 mocks['../lib/platform/scheduler-security']={signScheduler:async()=>({timestamp:'1',signature:'s'})};
 const {runStudioPublishSchedule}=load('cloudflare/studio-publish-scheduler.ts');
 let replies=['warming','warming','validated'],asked=0;const workerEnv={DB:{prepare:statement},PLANNER_PUBLISH_SCHEDULER_ENABLED:'true',PLANNER_PUBLISH_SIGNING_KEY:'k'};
 const send=async(u,init)=>{asked++;assert.equal(init.body,'check:job-w');return Response.json({status:replies.shift()});};
 await runStudioPublishSchedule(workerEnv,send);assert.equal(sql.prepare("SELECT code FROM studio_schedule_checks").get().code,202);
 sql.exec("UPDATE studio_schedule_checks SET checked=checked-55000");await runStudioPublishSchedule(workerEnv,send);assert.equal(asked,2,'warming is checked again after a minute');
 sql.exec("UPDATE studio_schedule_checks SET checked=checked-55000");await runStudioPublishSchedule(workerEnv,send);assert.equal(sql.prepare("SELECT code FROM studio_schedule_checks").get().code,200);
 await runStudioPublishSchedule(workerEnv,()=>assert.fail('validated job rechecked too soon'));
 const notices=fs.readFileSync('lib/studio/publishing/notices.ts','utf8');assert(/c\.code NOT IN \(200,202\)/.test(notices),'warming is not shown as a failed check');
 // A failing preflight records its code and raises the Planner notice.
 sql.exec("DELETE FROM studio_schedule_checks");await assert.rejects(()=>runStudioPublishSchedule(workerEnv,async()=>new Response('This image is 5000×5000.',{status:422})));
 assert.equal(sql.prepare("SELECT code FROM studio_schedule_checks").get().code,422);

 console.log('PASS publishing media on Workers without sharp (PNG RGBA/palette/16-bit/grey, JPEG orientation, WebP and oversize refused, digest-bound kept copy), expired/index-bound media addresses, bounded backoff, history check before any public resend, partial-failure resume, carousel/single/video paths, independent destinations, warming preflight. Synthetic Meta only.');
})().catch(e=>{console.error(e);process.exit(1);});
