const fs=require('node:fs'),ts=require('typescript'),Module=require('node:module'),path=require('node:path'),assert=require('node:assert/strict');
const load=(file,mocks)=>{const filename=path.resolve(file),mod=new Module(filename);mod.filename=filename;mod.paths=module.paths;mod.require=n=>Object.hasOwn(mocks,n)?mocks[n]:require(n);mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);return mod.exports;};
(async()=>{
 const saved=process.env.EXTERNAL_COLLABORATION_ENABLED;delete process.env.EXTERNAL_COLLABORATION_ENABLED;let databaseCalls=0,enabled=false;
 const server=load('lib/sharing/server.ts',{'server-only':{},'cloudflare:workers':{env:{}},'@/lib/access':{getRole:async()=>null,pageAccess:async()=>({view:false})},'@/lib/platform/upload-policy':{readBoundedStream:async()=>new Uint8Array()},'next/headers':{cookies:async()=>({get:()=>undefined})},'@/lib/marketing/database':{marketingDatabase:()=>({unsafe:async()=>{databaseCalls++;return [{enabled}];}})},'@/lib/secure-value':{encryptValue:async()=>'',decryptValue:async()=>''},'./adapters':{sourceAdapters:()=>new Map(),mayIssueSharing:async()=>false,mayManageCollaborators:async()=>false},'./engine.mjs':require('../lib/sharing/engine.mjs'),'@/lib/network-address':load('lib/network-address.ts',{}),'@/lib/audit/note':load('lib/audit/note.ts',{})});
 await assert.rejects(()=>server.sharingEngine(),e=>e.status===503);assert.equal(databaseCalls,0);
 process.env.EXTERNAL_COLLABORATION_ENABLED='true';await assert.rejects(()=>server.sharingEngine(),e=>e.status===503);assert.equal(databaseCalls,1);delete process.env.EXTERNAL_COLLABORATION_ENABLED;
 const request=(origin='https://fixture.invalid',body='{}')=>new Request('https://fixture.invalid/api/external-collaboration',{method:'POST',headers:{origin,'Content-Type':'application/json'},body});
 await assert.rejects(()=>server.boundedSharingBody(request('https://attacker.invalid')),e=>e.status===403);
 await assert.rejects(()=>server.boundedSharingBody(request('https://fixture.invalid','x'.repeat(65000))),e=>e.status===413);
 await assert.rejects(()=>server.boundedSharingBody(request('https://fixture.invalid','invalid')),e=>e.status===400);
 const external=load('app/api/external-collaboration/route.ts',{'next/headers':{cookies:async()=>({})},'@/lib/sharing/server':server,'@/lib/sharing/engine.mjs':require('../lib/sharing/engine.mjs')});
 const response=await external.POST(request('https://fixture.invalid',JSON.stringify({action:'read',token:'0'.repeat(64),email:'pretend@example.test'})));assert.equal(response.status,503);assert.match(response.headers.get('Cache-Control'),/no-store/);assert.equal(databaseCalls,1);
 // A guest action names its sharing link. A missing or wrongly shaped one is answered 400 in plain words before any other work.
 const plain='This link is incomplete or not valid. Open it again from the message you were sent.',hex='0'.repeat(64),byId='id:123e4567-e89b-42d3-a456-426614174000';
 let engines=0;const counted={...server,sharingEngine:async()=>{engines++;return server.sharingEngine();},guestSession:async()=>{engines++;return undefined;},networkKey:()=>{engines++;return 'n';}};
 const guarded=load('app/api/external-collaboration/route.ts',{'next/headers':{cookies:async()=>({})},'@/lib/sharing/server':counted,'@/lib/sharing/engine.mjs':require('../lib/sharing/engine.mjs')});
 const guest=body=>guarded.POST(request('https://fixture.invalid',JSON.stringify(body)));
 for(const action of ['verify-request','read','reviews','review-decision','review-messages','review-message','review-file','interact','thread','file'])for(const token of [undefined,null,'',' ',123,true,{},[hex],'0'.repeat(63),'0'.repeat(65),'G'.repeat(64),hex.toUpperCase().replace(/0/g,'A'),'id:','id:not-a-uuid',' '+hex,hex+'\n']){
  const refused=await guest({action,token,id:'r',item:'i',file:'f',email:'guest@example.test'});assert.equal(refused.status,400,action+' '+JSON.stringify(token));assert.equal((await refused.json()).error,plain);assert.match(refused.headers.get('Cache-Control'),/no-store/);
 }
 assert.equal(engines,0,'nothing else is done for a request without a proper link');assert.equal(databaseCalls,1);
 // A properly shaped link goes on to the service (switched off in this fixture), in either of its two forms.
 for(const token of [hex,byId]){engines=0;assert.equal((await guest({action:'read',token})).status,503);assert.equal(engines,1);}
 // Actions that carry no link are unaffected, and another site is still refused first.
 for(const action of ['list','logout','open','verify','nothing'])assert.equal((await guest({action})).status,503,action);
 assert.equal((await guarded.POST(request('https://attacker.invalid',JSON.stringify({action:'read'})))).status,403);
 // Every action that reads the link is in the list that is checked.
 {const source=fs.readFileSync('app/api/external-collaboration/route.ts','utf8'),listed=new Set(/TOKEN_ACTIONS=new Set\(\[([^\]]+)\]\)/.exec(source)[1].split(',').map(v=>v.trim().slice(1,-1)));
  const using=[...source.matchAll(/body\.action==='([a-z-]+)'\)[^\n]*/g)].filter(m=>m[0].includes('body.token')).map(m=>m[1]);assert.ok(using.length>=10);for(const action of using)assert.ok(listed.has(action),action+' reads the link but is not checked');}
 // The upload route: the same check for a guest's upload; a member's upload still needs the member.
 let member=null;
 const uploads=load('app/api/external-collaboration/upload/route.ts',{'@/lib/access':{pageAccess:async()=>({view:true})},'@/app/chatgpt-auth':{getChatGPTUser:async()=>member},'@/lib/sharing/server':counted,'@/lib/sharing/engine.mjs':require('../lib/sharing/engine.mjs')});
 const upload=(fields,origin='https://fixture.invalid')=>{const form=new FormData();for(const [k,v] of Object.entries(fields))form.set(k,v);form.set('file',new File(['%PDF-1'],'a.pdf',{type:'application/pdf'}));return uploads.POST(new Request('https://fixture.invalid/api/external-collaboration/upload',{method:'POST',headers:{origin},body:form}));};
 engines=0;
 for(const fields of [{},{token:''},{token:'x'},{token:'0'.repeat(63)},{internal:'0'},{internal:'yes',token:'id:1'}]){const refused=await upload({id:'r',requestId:'q',...fields});assert.equal(refused.status,400,JSON.stringify(fields));assert.equal((await refused.json()).error,plain);}
 assert.equal(engines,0);
 assert.equal((await upload({token:hex},'https://attacker.invalid')).status,403);
 assert.equal((await upload({token:hex,id:'r',requestId:'q'})).status,503,'a proper link goes on to the service');
 assert.equal((await upload({internal:'1',id:'r',requestId:'q'})).status,401,'a member upload without a member');member={email:'fixture@example.test'};assert.equal((await upload({internal:'1',id:'r',requestId:'q'})).status,503);
 let internal=null,issueAllowed=false;
 const internalRoute=load('app/api/sharing/route.ts',{'@/app/chatgpt-auth':{getChatGPTUser:async()=>internal},'@/lib/sharing/adapters':{mayIssueSharing:async()=>issueAllowed},'@/lib/sharing/legacy':{legacyLinks:async()=>[],manageLegacy:async()=>({})},'@/lib/sharing/server':server,'@/lib/sharing/engine.mjs':require('../lib/sharing/engine.mjs')});
 assert.equal((await internalRoute.POST(request())).status,403);internal={email:'fixture@example.test'};assert.equal((await internalRoute.POST(request())).status,403);issueAllowed=true;assert.equal((await internalRoute.POST(request())).status,503);
 const {PGlite}=require('@electric-sql/pglite'),{serializers}=require('../node_modules/postgres/src/types.js'),pg=new PGlite();
 await pg.exec("CREATE SCHEMA collaboration_runtime;CREATE TABLE collaboration_runtime.control(id text,enabled boolean);INSERT INTO collaboration_runtime.control VALUES('live',true);CREATE TABLE collaboration_runtime.grants(issuer text,published boolean,audience text,recipients jsonb,expires_at timestamptz,revoked_at timestamptz);INSERT INTO collaboration_runtime.grants VALUES('issuer@example.test',false,'recipients','[\"guest@example.test\"]',now()+interval '1 day',null)");
 const google=load('lib/sharing/google.ts',{'server-only':{},'@/lib/marketing/database':{marketingDatabase:()=>({unsafe:async(sql,args=[])=> (await pg.query(sql,args,{serializers})).rows})},'./adapters':{mayIssueSharing:async()=>true}});
 process.env.EXTERNAL_COLLABORATION_ENABLED='true';
 assert.equal(await google.invitedGoogleEmail('guest@example.test'),false,'Unpublished batches cannot authorize guest sign-in');await pg.exec('UPDATE collaboration_runtime.grants SET published=true');
 assert.equal(await google.invitedGoogleEmail('guest@example.test'),true,'Published invitation works with actual postgres.js JSON serialization');assert.equal(await google.invitedGoogleEmail('other@example.test'),false);
 await pg.exec('UPDATE collaboration_runtime.grants SET revoked_at=now()');assert.equal(await google.invitedGoogleEmail('guest@example.test'),false);await pg.close();
 if(saved===undefined)delete process.env.EXTERNAL_COLLABORATION_ENABLED;else process.env.EXTERNAL_COLLABORATION_ENABLED=saved;
 console.log('PASS HTTP boundary: internal authority, both activation gates, no disabled source reads, origin/body limits and private error headers.');
})().catch(e=>{console.error(e);process.exitCode=1;});
