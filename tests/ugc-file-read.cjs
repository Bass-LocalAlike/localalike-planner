const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
let signedIn=true,permitted=true,collaborationAllowed=true,checked=false,opened=0;
const bytes=new TextEncoder().encode('%PDF-evidence');
const mocks={
 'next/server':{NextResponse:Response},
 '@/app/chatgpt-auth':{getChatGPTUser:async()=>signedIn?{email:'member@example.com'}:null},
 '@/lib/access':{pageAccess:async()=>({view:permitted})},
 '@/lib/ugc/server':{noStore:{'Cache-Control':'private, no-store'},callUGC:async input=>{assert.equal(input.collaborationId,'C1');if(!collaborationAllowed)throw Error('revoked');checked=true;}},
 '@/lib/platform/legacy-files':{legacyFileRedirect:()=>null},
 '@/lib/ugc/evidence':{evidenceHead:async()=>({customMetadata:{collaborationId:'C1'}}),evidenceObject:async()=>{assert.equal(checked,true,'Collaboration access must precede opening the stream');opened++;return {customMetadata:{collaborationId:'C1'},body:new ReadableStream({start(c){c.enqueue(bytes);c.close();}}),httpMetadata:{contentType:'application/pdf'}};}},
};
const loaded={exports:{}};
new Function('require','module','exports',ts.transpile(fs.readFileSync('app/api/ugc/evidence/[key]/route.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(name=>{if(!(name in mocks))throw Error(name);return mocks[name];},loaded,loaded.exports);
const read=()=>loaded.exports.GET(new Request('https://planner.example/api/ugc/evidence/fixture'),{params:Promise.resolve({key:'a'.repeat(64)+'_11111111-1111-1111-1111-111111111111'})});
(async()=>{
 signedIn=false;assert.equal((await read()).status,403);assert.equal(opened,0);
 signedIn=true;permitted=false;assert.equal((await read()).status,403);assert.equal(opened,0);
 permitted=true;collaborationAllowed=false;assert.equal((await read()).status,404);assert.equal(opened,0);
 collaborationAllowed=true;const response=await read();assert.equal(response.status,200);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);
 console.log('PASS UGC collaboration authorization precedes opening evidence; anonymous and revoked readers never open private storage');
})().catch(e=>{console.error(e);process.exitCode=1;});
