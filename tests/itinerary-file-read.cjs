const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
let signedIn=true,view=true,record=true,metadataId='I1',opened=0,checked=false,cancelled=false;
const bytes=new TextEncoder().encode('%PDF-retained');
const mocks={'@/lib/shown-error':{shown:(e,f)=>(e&&e.message)||f||''},
 'cloudflare:workers':{env:{BUCKET:{async get(){assert.equal(checked,true,'Storage must open only after record authorization');opened++;return {body:new ReadableStream({start(c){c.enqueue(bytes);c.close();},cancel(){cancelled=true;}}),customMetadata:{itineraryId:metadataId},httpMetadata:{contentType:'application/pdf'}};}}}},
 '@/app/chatgpt-auth':{getChatGPTUser:async()=>signedIn?{email:'member@example.com'}:null},
 '@/lib/access':{getRole:async()=> 'project_staff',pageAccess:async()=>({view,edit:false})},
 '@/lib/sales-master/server':{callMaster:async input=>{assert.ok(input.sheets.includes('ITINERARY BOARD'));await Promise.resolve();checked=record;return {tables:{'ITINERARY BOARD':{rows:record?[{id:'I1'}]:[]}}};}},
 '@/lib/platform/legacy-files':{legacyFileRedirect:()=>null},'next/server':{NextResponse:Response},
};
const moduleUnderTest={exports:{}};
new Function('require','module','exports',ts.transpile(fs.readFileSync('app/api/sales-master/files/route.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(name=>{if(!(name in mocks))throw Error(name);return mocks[name];},moduleUnderTest,moduleUnderTest.exports);
const read=()=>moduleUnderTest.exports.GET(new Request('https://planner.example/api/sales-master/files?key=sales-itinerary%2FI1%2Fabcdef'));
(async()=>{
 signedIn=false;assert.equal((await read()).status,403);assert.equal(opened,0);
 signedIn=true;view=false;assert.equal((await read()).status,403);assert.equal(opened,0);
 view=true;record=false;assert.equal((await read()).status,403);assert.equal(opened,0);
 record=true;const response=await read();assert.equal(response.status,200);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 metadataId='other';assert.equal((await read()).status,403);assert.equal(cancelled,true);
 console.log('PASS private itinerary access completes before opening storage; anonymous, revoked and mismatched records deny; retained bytes stream intact');
})().catch(e=>{console.error(e);process.exitCode=1;});
