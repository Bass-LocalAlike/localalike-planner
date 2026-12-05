const fs=require('node:fs'),ts=require('typescript'),Module=require('node:module'),path=require('node:path'),assert=require('node:assert/strict');
const load=(file,mocks)=>{const filename=path.resolve(file),mod=new Module(filename);mod.filename=filename;mod.paths=module.paths;mod.require=n=>Object.hasOwn(mocks,n)?mocks[n]:require(n);mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);return mod.exports;};
(async()=>{
 const saved=process.env.EXTERNAL_COLLABORATION_ENABLED;delete process.env.EXTERNAL_COLLABORATION_ENABLED;let databaseCalls=0,enabled=false;
 const server=load('lib/sharing/server.ts',{'server-only':{},'cloudflare:workers':{env:{}},'@/lib/access':{getRole:async()=>null,pageAccess:async()=>({view:false})},'@/lib/platform/upload-policy':{readBoundedStream:async()=>new Uint8Array()},'next/headers':{cookies:async()=>({get:()=>undefined})},'@/lib/marketing/database':{marketingDatabase:()=>({unsafe:async()=>{databaseCalls++;return [{enabled}];}})},'@/lib/secure-value':{encryptValue:async()=>'',decryptValue:async()=>''},'./adapters':{sourceAdapters:()=>new Map(),mayIssueSharing:async()=>false,mayManageCollaborators:async()=>false},'./engine.mjs':require('../lib/sharing/engine.mjs')});
 await assert.rejects(()=>server.sharingEngine(),e=>e.status===503);assert.equal(databaseCalls,0);
 process.env.EXTERNAL_COLLABORATION_ENABLED='true';await assert.rejects(()=>server.sharingEngine(),e=>e.status===503);assert.equal(databaseCalls,1);delete process.env.EXTERNAL_COLLABORATION_ENABLED;
 const request=(origin='https://fixture.invalid',body='{}')=>new Request('https://fixture.invalid/api/external-collaboration',{method:'POST',headers:{origin,'Content-Type':'application/json'},body});
 await assert.rejects(()=>server.boundedSharingBody(request('https://attacker.invalid')),e=>e.status===403);
 await assert.rejects(()=>server.boundedSharingBody(request('https://fixture.invalid','x'.repeat(65000))),e=>e.status===413);
 await assert.rejects(()=>server.boundedSharingBody(request('https://fixture.invalid','invalid')),e=>e.status===400);
 const external=load('app/api/external-collaboration/route.ts',{'next/headers':{cookies:async()=>({})},'@/lib/sharing/server':server,'@/lib/sharing/engine.mjs':require('../lib/sharing/engine.mjs')});
 const response=await external.POST(request('https://fixture.invalid',JSON.stringify({action:'read',token:'0'.repeat(64),email:'pretend@example.test'})));assert.equal(response.status,503);assert.match(response.headers.get('Cache-Control'),/no-store/);assert.equal(databaseCalls,1);
 let internal=null,issueAllowed=false;
 const internalRoute=load('app/api/sharing/route.ts',{'@/app/chatgpt-auth':{getChatGPTUser:async()=>internal},'@/lib/sharing/adapters':{mayIssueSharing:async()=>issueAllowed},'@/lib/sharing/legacy':{legacyLinks:async()=>[],manageLegacy:async()=>({})},'@/lib/sharing/server':server,'@/lib/sharing/engine.mjs':require('../lib/sharing/engine.mjs')});
 assert.equal((await internalRoute.POST(request())).status,403);internal={email:'fixture@example.test'};assert.equal((await internalRoute.POST(request())).status,403);issueAllowed=true;assert.equal((await internalRoute.POST(request())).status,503);
 if(saved===undefined)delete process.env.EXTERNAL_COLLABORATION_ENABLED;else process.env.EXTERNAL_COLLABORATION_ENABLED=saved;
 console.log('PASS HTTP boundary: internal authority, both activation gates, no disabled source reads, origin/body limits and private error headers.');
})().catch(e=>{console.error(e);process.exitCode=1;});
