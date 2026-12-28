// Links & QR: personal ownership, editing that keeps the short address, the public redirect, and QR codes that are read back with a decoder.
// Real SQLite, synthetic people and addresses only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),sharp=require('sharp'),jsQR=require('jsqr');
const {DatabaseSync}=require('node:sqlite');const sql=new DatabaseSync(':memory:');sql.exec(fs.readFileSync('drizzle/0002_illegal_goblin_queen.sql','utf8').split('--> statement-breakpoint').join(''));
let failClicks=false;
function statement(query){let values=[];return {bind(...v){values=v;return this},async first(){return sql.prepare(query).get(...values)||null},async all(){return {results:sql.prepare(query).all(...values)}},async run(){return this.runSync()},runSync(){if(failClicks&&/INSERT INTO tracked_link_clicks/.test(query))throw new Error('storage unavailable');const r=sql.prepare(query).run(...values);return {success:true,results:[],meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}}}};}
const db={prepare:statement,async batch(statements){sql.exec('BEGIN');try{const result=statements.map(s=>s.runSync());sql.exec('COMMIT');return result;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const A='amy@example.test',B='ben@example.test',OWNER='bass@localalike.com',OUTSIDE='outside@example.test';
const staff={overview:'read','marketing.content_studio':'read'},pages={[A]:staff,[B]:{'sales.pipeline':'edit'},[OWNER]:{overview:'edit'},[OUTSIDE]:{overview:'none',__directProjects:['P1']}};
let actor=A;
const table=(sheet,headers,rows)=>({sheet,schema:{headers,fields:[]},rows:rows.map((v,i)=>({id:v[0],row:i+2,values:v}))});
const data={tables:{Planner:table('Planner',['ID','Topic / Campaign','Prior/Status','Project','Platform','FB Post','IG Post'],[['TEST-M1','Unfinished','No-Asset','Campaign','Facebook']]),Project:table('Project',['ID','Project Name','Status','Project Type'],[['TEST-P1','Active project','Active','Project']])}};
const mocks={'server-only':{},'cloudflare:workers':{env:{DB:db}},'@/app/chatgpt-auth':{getChatGPTUser:async()=>actor?{email:actor,id:'u'}:null},
 '@/lib/access':{getPermissions:async email=>pages[email.toLowerCase()]||null,isAdmin:async email=>email.toLowerCase()===OWNER,getRole:async email=>email.toLowerCase()===OWNER?'owner':pages[email.toLowerCase()]?'custom':null,pageAccess:async(email,key)=>({view:!!pages[email.toLowerCase()]?.[key],edit:pages[email.toLowerCase()]?.[key]==='edit'})}};
const cache=new Map();
function load(file){file=path.resolve(file);if(file===path.resolve('lib/access.ts'))return mocks['@/lib/access'];if(file===path.resolve('lib/studio/server.ts'))return {callStudio:async body=>({tables:Object.fromEntries(Object.entries(data.tables).filter(([name])=>body.sheets.includes(name)))})};if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n),mod,mod.exports);return mod.exports;}
const plain=value=>JSON.parse(JSON.stringify(value));

(async()=>{
 const M=load('lib/links/model.ts'),Q=load('lib/links/qr.ts');

 // ---- QR: every allowed combination is drawn and read back, on screen size and print size ----
 const logo='data:image/png;base64,'+fs.readFileSync('public/brand/link-qr-logo.png').toString('base64');
 const decode=async(svg,size,under)=>{const {data:pixels,info}=await sharp(Buffer.from(svg)).resize(size,size).flatten({background:under}).ensureAlpha().raw().toBuffer({resolveWithObject:true});return jsQR(new Uint8ClampedArray(pixels),info.width,info.height,{inversionAttempts:'attemptBoth'})?.data;};
 let drawn=0;
 for(const url of ['https://go.localalike.com/prj035survey','https://go.localalike.com/'+'a'.repeat(80)])for(const ink of ['black','white','brand'])for(const paper of ['white','dark','transparent'])for(const withLogo of [true,false])for(const shape of ['rounded','square']){
  const options={ink,paper,logo:withLogo,shape};
  if(!Q.qrAllowed(ink,paper)){assert.notDeepEqual(plain(Q.validQr(options)),options,'an unreadable pair is corrected');assert.ok(Q.qrAllowed(Q.validQr(options).ink,Q.validQr(options).paper));continue;}
  const drawing=Q.drawQr(url,options),svg=Q.qrSvg(drawing,withLogo?logo:null);
  assert.equal(drawing.total,drawing.modules+Q.QR_QUIET*2,'quiet zone kept');assert.equal(!!drawing.plate,withLogo);assert.equal(svg.includes('<image'),withLogo);
  assert.equal(svg.includes('<rect width="'+drawing.total+'"'),paper!=='transparent','a transparent code has no background rectangle');
  for(const size of [1200,256])assert.equal(await decode(svg,size,Q.assumedPaper(options)),url,`${ink} on ${paper}, logo ${withLogo}, ${shape}, ${size}px`);
  drawn++;
 }
 assert.equal(drawn,2*6*2*2,'black/white, white/dark, brand/white and the three transparent inks');
 assert.deepEqual([['black','dark'],['white','white'],['brand','dark']].map(([ink,paper])=>Q.qrAllowed(ink,paper)),[false,false,false]);
 // A transparent PNG really has no background.
 const clear=await sharp(Buffer.from(Q.qrSvg(Q.drawQr('https://go.localalike.com/x1',{ink:'black',paper:'transparent',logo:false,shape:'square'})))).ensureAlpha().raw().toBuffer();assert.equal(clear[3],0);
 // The logo plate stays small enough for the strongest error correction to rebuild what it covers.
 const plate=Q.drawQr('https://go.localalike.com/prj035survey',Q.QR_DEFAULT).plate,modules=Q.drawQr('https://go.localalike.com/prj035survey',Q.QR_DEFAULT).modules;assert.ok((plate.w+1)*(plate.h+1)/(modules*modules)<.06);
 assert.equal(Q.qrFileName('prj035survey',{ink:'white',paper:'transparent',logo:false,shape:'rounded'},'png','2400'),'prj035survey-white-transparent-plain-2400.png');
 // Nothing on the server draws a QR any more, and no outside service is asked for one.
 for(const gone of ['app/api/tracked-links','lib/link-qr.ts'])assert.ok(!fs.existsSync(gone),gone+' removed');
 const browser=fs.readFileSync('app/tools/links/qr-client.ts','utf8')+fs.readFileSync('app/tools/links/share-dialog.tsx','utf8');
 assert.ok(!/https?:\/\/(?!go\.localalike\.com)[a-z0-9]/i.test(browser.replace(/http:\/\/www\.w3\.org\S*/g,'')),'the QR is made without calling any other site');
 assert.ok(!/Reopen to retry/.test(browser)&&/Try again/.test(browser)&&/logoMissing/.test(browser));

 // ---- rules ----
 assert.equal(M.finalDestination('https://example.test/trip?ref=a&utm_source=old',{utmSource:'facebook',utmCampaign:'สงกรานต์ 2027'}),'https://example.test/trip?ref=a&utm_source=facebook&utm_campaign=%E0%B8%AA%E0%B8%87%E0%B8%81%E0%B8%A3%E0%B8%B2%E0%B8%99%E0%B8%95%E0%B9%8C+2027');
 assert.equal(M.finalDestination('https://example.test/trip?x=1',{}),'https://example.test/trip?x=1','a plain short link adds nothing');
 for(const bad of ['javascript:alert(1)','data:text/html,x','ftp://example.test/a','file:///etc/passwd','https://user:pw@example.test/','https://go.localalike.com/loop','not a url','http://localhost'])assert.throws(()=>M.cleanDestination(bad),M.LinkInputError,bad);
 for(const reserved of ['api','tools','studio','go','roles','people','ab'])assert.ok(M.aliasProblem(M.normalizeAlias(reserved)),reserved+' cannot be an alias');
 assert.equal(M.aliasProblem('prj035survey'),'');assert.equal(M.suggestAlias('Local is Calling — Survey 2027!'),'local-is-calling-survey-2027');assert.equal(M.suggestAlias('แบบสำรวจ'),'');assert.match(M.shortCode('seed'),/^l-[a-z0-9]{6,7}$/);
 assert.equal(M.mayUseLinks(staff),true);assert.equal(M.mayUseLinks(pages[OUTSIDE]),false);assert.equal(M.mayUseLinks(null),false);
 assert.deepEqual(['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148','Mozilla/5.0 (iPad; CPU OS 17_0)','Mozilla/5.0 (Windows NT 10.0; Win64; x64)','facebookexternalhit/1.1',''].map(M.deviceOf),['mobile','tablet','desktop','bot','unknown']);
 assert.deepEqual(plain(M.rangeOf({range:'7'},new Date('2027-01-10T20:00:00Z'))),{range:'7',from:'2027-01-05',to:'2027-01-11'},'days follow Bangkok time');
 assert.deepEqual(plain(M.rangeOf({range:'custom',from:'2027-01-05',to:'2027-01-01'},new Date('2027-01-10T00:00:00Z'))).range,'30','a backwards custom range falls back');

 // ---- ownership ----
 const route=load('app/api/links/route.ts'),one=load('app/api/links/[id]/route.ts'),go=load('app/go/[slug]/route.ts');
 const url='https://office.example.test/api/links';
 const send=(method,body,headers={})=>route[method](new Request(url,{method,headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)}));
 const list=async()=>(await (await route.GET(new Request(url))).json());
 const detail=(id,query='')=>one.GET(new Request(url+'/'+id+query),{params:Promise.resolve({id:String(id)})});
 const visit=(slug,headers={})=>go.GET(new Request('https://go.example.test/'+slug,{headers}),{params:Promise.resolve({slug})});
 let n=0;const make=(body={})=>send('POST',{name:'Fixture link',destinationUrl:'https://example.test/trip?ref=a',requestId:'fixture-request-'+(++n),...body});

 // Links made before ownership existed: one with a creator on record, one without.
 sql.exec("INSERT INTO tracked_links (slug,destination_url,utm_source,utm_medium,utm_campaign,utm_content,active,created_by,created_at,updated_at) VALUES ('legacy-amy','https://example.test/old','direct','qr','general','legacy-amy',1,'Amy@Example.test','2026-10-05T00:00:00.000Z','2026-10-05T00:00:00.000Z'),('legacy-unknown','https://example.test/unknown','direct','qr','general','x',1,'import-script','2026-10-06T00:00:00.000Z','2026-10-06T00:00:00.000Z')");
 sql.exec("INSERT INTO tracked_link_clicks (link_id,visitor_hash,referrer,clicked_at) SELECT id,'v1','https://www.facebook.com/post','2026-11-01T03:00:00.000Z' FROM tracked_links WHERE slug='legacy-amy'");

 actor=A;let mine=await list();
 assert.deepEqual(mine.links.map(l=>l.slug),['legacy-amy'],'a historical link goes to the creator on record, whatever the letter case');assert.equal(mine.links[0].totalClicks,1);assert.equal(mine.links[0].utmSource,'direct','stored tracking values are kept');
 assert.equal(mine.unresolved,0,'only the Owner account is told about unowned links');
 assert.deepEqual(mine.categories.map(c=>c.name),[...M.DEFAULT_CATEGORIES]);
 const survey=mine.categories.find(c=>c.name==='Survey');

 let made=await make({name:'Link A',alias:'Link A!',categoryId:survey.id,tags:['print','print','โปสเตอร์'],owner:B,createdBy:B,ownerId:B});
 assert.equal(made.status,201);const a=(await made.json()).createdLink;
 assert.equal(a.slug,'link-a');assert.equal(a.shortUrl,'https://go.localalike.com/link-a');assert.deepEqual(a.tags,['print','โปสเตอร์']);assert.equal(a.finalUrl,'https://example.test/trip?ref=a','no UTM is added unless the person sets one');
 assert.equal(sql.prepare("SELECT owner FROM link_library WHERE link_id=?").get(a.id).owner,A,'an owner named in the request is ignored');
 assert.equal(sql.prepare("SELECT created_by FROM tracked_links WHERE id=?").get(a.id).created_by,A);

 actor=B;made=await make({name:'Link B',utmSource:'line',utmMedium:'chat'});const b=(await made.json()).createdLink;
 assert.equal(b.slug,'link-b','a readable address is suggested from the name');assert.equal(b.finalUrl,'https://example.test/trip?ref=a&utm_source=line&utm_medium=chat');
 assert.deepEqual((await list()).links.map(l=>l.name),['Link B'],'B sees only B');assert.ok((await list()).categories.every(c=>c.id!==survey.id),'categories are personal');
 actor=A;assert.deepEqual((await list()).links.map(l=>l.name).sort(),['Link A','legacy-amy'],'A sees only A');

 // B cannot read, analyse, edit, organise or share A's link; the answer never confirms that it exists.
 actor=B;
 assert.equal((await detail(a.id)).status,404);assert.equal((await detail(a.id,'?view=history')).status,404);assert.equal((await detail(999999)).status,404);
 assert.equal((await send('PATCH',{id:a.id,revision:a.revision,name:'Taken over',confirm:true})).status,404);
 assert.equal((await send('PATCH',{id:a.id,revision:a.revision,destinationUrl:'https://evil.example.test/',confirm:true})).status,404);
 assert.equal((await send('PATCH',{action:'bulk',ids:[a.id],archived:true})).status,200,'a bulk action skips links that are not yours');
 assert.equal((await send('PATCH',{action:'bulk',ids:[a.id,b.id],categoryId:survey.id})).status,400,'another person’s category cannot be used');
 assert.equal((await send('PATCH',{id:b.id,revision:b.revision,categoryId:survey.id})).status,400);
 assert.equal((await send('PATCH',{action:'assign',id:a.id,email:B})).status,403,'only the Owner account reconciles');
 assert.equal((await route.GET(new Request(url+'?mode=unresolved'))).status,403);
 const after=sql.prepare("SELECT l.destination_url AS d,b.archived_at AS archived,b.owner,dt.title FROM tracked_links l JOIN link_library b ON b.link_id=l.id JOIN tracked_link_details dt ON dt.link_id=l.id WHERE l.id=?").get(a.id);
 assert.deepEqual(plain(after),{d:'https://example.test/trip?ref=a',archived:null,owner:A,title:'Link A'},'nothing of A changed');
 assert.match(fs.readFileSync('lib/sharing/adapters.ts','utf8'),/adapters\.set\('tracking\.link',\{[^\n]*authorize:async\(actor,id\)=>[^\n]*await ownerOf\(Number\(id\)\)===actor\.trim\(\)\.toLowerCase\(\)[^\n]*\n[^\n]*\n\s*if\(!\/\^\\d\+\$\/\.test\(id\)\|\|await ownerOf\(Number\(id\)\)!==actor/,'a link can be attached to a share only by its owner');

 // Not signed in, an outside account, and another site are all refused. The Owner account sees its own links only.
 actor=null;assert.equal((await route.GET(new Request(url))).status,401);assert.equal((await make()).status,401);assert.equal((await detail(a.id)).status,401);
 actor=OUTSIDE;assert.equal((await route.GET(new Request(url))).status,403);assert.equal((await make()).status,403);
 actor=A;assert.equal((await send('POST',{name:'x',destinationUrl:'https://example.test/',requestId:'cross-site-1'},{origin:'https://evil.example.test'})).status,403);
 actor=OWNER;const ownerView=await list();assert.deepEqual(ownerView.links,[],'the Owner account has no view of other people’s links');assert.equal(ownerView.unresolved,1);
 const unowned=(await (await route.GET(new Request(url+'?mode=unresolved'))).json()).links;assert.deepEqual(unowned.map(l=>l.slug),['legacy-unknown']);
 assert.equal((await send('PATCH',{action:'assign',id:a.id,email:OWNER})).status,409,'a link that has an owner cannot be reassigned');
 assert.equal((await send('PATCH',{action:'assign',id:unowned[0].id,email:'not-an-email'})).status,400);

 // ---- the public short link needs no sign-in and is not affected by any of the above ----
 actor=null;
 let hop=await visit('link-b',{'user-agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148','cf-ipcountry':'TH','referer':'https://l.facebook.com/x'});
 assert.equal(hop.status,302);assert.equal(hop.headers.get('location'),'https://example.test/trip?ref=a&utm_source=line&utm_medium=chat');
 assert.deepEqual(plain(sql.prepare('SELECT f.device,f.country FROM link_click_facts f WHERE f.link_id=?').get(b.id)),{device:'mobile',country:'TH'},'only a device class and a country code are kept');
 assert.equal((await visit('legacy-unknown')).status,302,'an unowned link still redirects');
 failClicks=true;hop=await visit('link-a');failClicks=false;assert.equal(hop.status,302,'a failure to count never stops the visitor');assert.equal(hop.headers.get('location'),'https://example.test/trip?ref=a');
 assert.equal((await visit('no-such-link')).status,404);

 // ---- editing keeps the short address, the clicks and a history ----
 actor=A;for(let i=0;i<3;i++)await visit('link-a',{'user-agent':'Mozilla/5.0 (Windows NT 10.0)'});
 let current=(await list()).links.find(l=>l.id===a.id);assert.equal(current.totalClicks,3);
 const campaign=(await list()).categories.find(c=>c.name==='Campaign');
 let saved=await send('PATCH',{id:a.id,revision:current.revision,name:'Local is Calling',categoryId:campaign.id,utmSource:'poster',utmCampaign:'calling 2027',description:'Printed poster'});
 assert.equal(saved.status,200);current=(await saved.json()).saved;
 assert.equal(current.name,'Local is Calling');assert.equal(current.categoryId,campaign.id);assert.equal(current.slug,'link-a');assert.equal(current.finalUrl,'https://example.test/trip?ref=a&utm_source=poster&utm_campaign=calling+2027');assert.equal(current.totalClicks,3);
 // A change of destination is never silent.
 const stale=current.revision-1;
 let move=await send('PATCH',{id:a.id,revision:current.revision,destinationUrl:'https://example.test/new-form'});
 assert.equal(move.status,428);const ask=await move.json();assert.equal(ask.needsConfirm,true);assert.deepEqual(ask.changes.map(c=>c.key),['destinationUrl']);
 assert.equal(sql.prepare('SELECT destination_url AS d FROM tracked_links WHERE id=?').get(a.id).d,'https://example.test/trip?ref=a','nothing moved before confirming');
 move=await send('PATCH',{id:a.id,revision:current.revision,destinationUrl:'https://example.test/new-form',confirm:true});assert.equal(move.status,200);current=(await move.json()).saved;
 actor=null;hop=await visit('link-a');assert.equal(hop.headers.get('location'),'https://example.test/new-form?utm_source=poster&utm_campaign=calling+2027','the printed code now leads to the new destination');actor=A;
 assert.equal((await list()).links.find(l=>l.id===a.id).totalClicks,4,'click history survives the edit');
 const trail=(await (await detail(a.id,'?view=history')).json()).history;
 assert.equal(trail.length,2);assert.equal(trail[0].before.destinationUrl,'https://example.test/trip?ref=a');assert.equal(trail[0].after.destinationUrl,'https://example.test/new-form');assert.equal(trail[0].actor,A);assert.match(trail[1].summary,/UTM source/);
 // Two people's tabs, or one person twice: the older copy cannot overwrite the newer one.
 const late=await send('PATCH',{id:a.id,revision:stale,name:'Old tab'});assert.equal(late.status,409);assert.equal((await late.json()).latest.name,'Local is Calling');
 assert.equal((await send('PATCH',{id:a.id,name:'No revision'})).status,409);
 assert.equal((await send('PATCH',{id:a.id,revision:current.revision,destinationUrl:'javascript:alert(1)',confirm:true})).status,400);
 // The address cannot be changed by an edit, and is never handed to anyone else.
 await send('PATCH',{id:a.id,revision:current.revision,slug:'stolen',alias:'stolen'});assert.equal(sql.prepare('SELECT slug FROM tracked_links WHERE id=?').get(a.id).slug,'link-a');
 current=(await list()).links.find(l=>l.id===a.id);
 actor=B;assert.equal((await make({alias:'link-a'})).status,409);assert.equal((await make({alias:'tools'})).status,400);assert.equal((await make({alias:'ab'})).status,400);
 assert.equal((await (await route.GET(new Request(url+'?mode=alias&value=LINK-A'))).json()).available,false);assert.equal((await (await route.GET(new Request(url+'?mode=alias&value=fresh-one'))).json()).available,true);
 // The same request twice gives the same link, not two.
 const twice={name:'Once',destinationUrl:'https://example.test/once',requestId:'replay-request-1'};const first=await send('POST',twice),again=await send('POST',twice);
 assert.equal(first.status,201);assert.equal(again.status,200);assert.equal((await again.json()).createdLink.id,(await first.json()).createdLink.id);assert.equal((await send('POST',{...twice,name:'Different'})).status,409);
 assert.equal((await (await make({name:'Link B'})).json()).createdLink.slug,'link-b-2','a second link with the same name gets its own address');
 assert.match((await (await make({name:'แบบสำรวจความพึงพอใจ'})).json()).createdLink.slug,/^l-[a-z0-9]+$/,'a Thai name gets a short code and keeps its title');

 // Archive hides the record and keeps the public link; switching the public link off is separate and confirmed.
 actor=A;
 saved=await send('PATCH',{id:a.id,revision:current.revision,archived:true});assert.equal(saved.status,200);current=(await saved.json()).saved;assert.equal(current.archived,true);assert.equal(current.active,true);
 actor=null;assert.equal((await visit('link-a')).status,302,'an archived link still works');actor=A;
 saved=await send('PATCH',{id:a.id,revision:current.revision,archived:false});current=(await saved.json()).saved;assert.equal(current.archived,false);
 assert.equal((await send('PATCH',{id:a.id,revision:current.revision,active:false})).status,428);
 saved=await send('PATCH',{id:a.id,revision:current.revision,active:false,confirm:true});current=(await saved.json()).saved;assert.equal(current.active,false);
 actor=null;assert.equal((await visit('link-a')).status,404);actor=A;
 saved=await send('PATCH',{id:a.id,revision:current.revision,active:true,confirm:true});current=(await saved.json()).saved;
 // Removing a category never removes a link.
 assert.equal((await send('PATCH',{action:'removeCategory',id:campaign.id})).status,200);current=(await list()).links.find(l=>l.id===a.id);assert.equal(current.categoryId,'');assert.equal((await list()).links.length,2);
 assert.equal((await send('PATCH',{action:'category',category:{name:'Posters',color:'#dc2626'}})).status,200);assert.equal((await send('PATCH',{action:'category',category:{name:'posters'}})).status,409);
 const posters=(await list()).categories.find(c=>c.name==='Posters');
 assert.equal((await send('PATCH',{action:'bulk',ids:[a.id,b.id,mine.links[0].id],categoryId:posters.id})).status,200);
 assert.deepEqual((await list()).links.map(l=>l.categoryId),[posters.id,posters.id]);assert.equal(sql.prepare('SELECT category_id AS c FROM link_library WHERE link_id=?').get(b.id).c,null,'B’s link was not touched');
 assert.equal((await send('PATCH',{action:'bulk',ids:[a.id],favorite:true})).status,200);assert.equal((await list()).links.find(l=>l.id===a.id).favorite,true);

 // ---- analytics: the owner's numbers, nothing invented ----
 const report=await (await detail(a.id,'?range=30')).json();
 assert.equal(report.clicks,5);assert.equal(report.daily.reduce((sum,day)=>sum+day.clicks,0),5);assert.equal(report.daily.length,30);assert.ok(report.devices.some(row=>row.name==='desktop'));
 const old=await (await detail(mine.links[0].id,'?range=custom&from=2026-10-25&to=2026-11-05')).json();
 assert.equal(old.clicks,1);assert.deepEqual(plain(old.sources),[{name:'facebook.com',clicks:1}]);assert.equal(old.devices,null,'clicks made before device and country were recorded are reported as unavailable');assert.equal(old.countries,null);
 assert.equal((await (await detail(a.id,'?range=today')).json()).range.range,'today');

 // A record can still be attached when the link is made, within what the person may open.
 const linked=await (await make({name:'For the post',associationType:'content',associationId:'TEST-M1'})).json();assert.equal(linked.createdLink.linkedTo,'Unfinished');
 assert.equal(sql.prepare('SELECT record_id AS r FROM tracked_link_associations WHERE link_id=?').get(linked.createdLink.id).r,'TEST-M1');
 actor=B;assert.equal((await make({associationType:'content',associationId:'TEST-M1'})).status,400,'B has no access to content, so cannot attach it');

 // ---- wiring that must not regress ----
 const read=file=>fs.readFileSync(file,'utf8'),store=read('lib/links/store.ts');
 assert.ok(!/DROP |DELETE FROM tracked_|ALTER TABLE/i.test(store),'storage is additive and no link or click is ever deleted');
 assert.ok(!/body\.owner|input\.owner|body\.createdBy/.test(store+read('app/api/links/route.ts')),'the owner never comes from the request');
 assert.ok(!/export async function DELETE/.test(read('app/api/links/route.ts')));
 const section=read('app/[section]/page.tsx');assert.ok(section.includes('section==="link-tracker"||section==="tools")redirect("/tools/links")'),'old address keeps working');
 const menu=load('app/navigation/company-menu.ts');assert.equal(menu.MENU_ITEMS.find(item=>item.page==='Link Tracker').groupId,'tools');assert.equal(menu.sidebarSectionFor('Link Tracker').label,'Tools');assert.ok(!menu.MARKETING_MENU_CATEGORIES.some(category=>category.pages.includes('Link Tracker')));
 const visible=load('app/people/page-visible.ts');assert.ok(visible.pageVisible({'sales.pipeline':'read'},'Link Tracker'),'the tool no longer depends on Marketing access');assert.ok(!visible.pageVisible({},'Link Tracker'),'an account with no page rights does not see it');assert.ok(/pageVisible\(permissions,page\)/.test(read('app/page.tsx')),'the live sidebar uses the shared rule');
 assert.ok(!/ShareButton|tracking\.link/.test(read('app/tools/links/share-dialog.tsx')),'the popup shares the public link, not the management record');
 assert.ok(/try\{[\s\S]*INSERT INTO tracked_link_clicks[\s\S]*\}catch/.test(read('app/go/[slug]/route.ts')));
 console.log('PASS links & QR: '+drawn+' QR variants decoded at 1200 and 256px, contrast guard, personal ownership across accounts, spoofing and cross-site refusal, permanent addresses, confirmed destination changes with history, stale-save refusal, archive vs public off, personal categories, analytics without invented data, public redirect without sign-in');
})().catch(error=>{console.error(error);process.exit(1);});
