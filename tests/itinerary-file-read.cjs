const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
let signedIn=true,view=true,edit=false,stored=0,storage=true,record=true,metadataId='I1',opened=0,checked=false,cancelled=false;
const bytes=new TextEncoder().encode('%PDF-retained');
const mocks={'@/lib/shown-error':{shown:(e,f)=>(e&&e.message)||f||''},
 'cloudflare:workers':{env:{get BUCKET(){return storage?bucket:undefined;}}},
};
const bucket={async put(){stored++;},async get(){assert.equal(checked,true,'Storage must open only after record authorization');opened++;return {body:new ReadableStream({start(c){c.enqueue(bytes);c.close();},cancel(){cancelled=true;}}),customMetadata:{itineraryId:metadataId},httpMetadata:{contentType:'application/pdf'}};}};
Object.assign(mocks,{
 '@/app/chatgpt-auth':{getChatGPTUser:async()=>signedIn?{email:'member@example.com'}:null},
 '@/lib/access':{getRole:async()=> 'project_staff',pageAccess:async()=>({view,edit})},
 '@/lib/website/itineraries':{itineraryExists:async id=>{await Promise.resolve();checked=record;return record&&id==='I1';}},
 '@/lib/platform/legacy-files':{legacyFileRedirect:()=>null},'next/server':{NextResponse:Response},
});
const moduleUnderTest={exports:{}};
new Function('require','module','exports',ts.transpile(fs.readFileSync('app/api/sales-master/files/route.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(name=>{if(!(name in mocks))throw Error(name);return mocks[name];},moduleUnderTest,moduleUnderTest.exports);
const read=()=>moduleUnderTest.exports.GET(new Request('https://planner.example/api/sales-master/files?key=sales-itinerary%2FI1%2Fabcdef'));
(async()=>{
 signedIn=false;assert.equal((await read()).status,403);assert.equal(opened,0);
 signedIn=true;view=false;assert.equal((await read()).status,403);assert.equal(opened,0);
 view=true;record=false;assert.equal((await read()).status,403);assert.equal(opened,0);
 record=true;const response=await read();assert.equal(response.status,200);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 metadataId='other';assert.equal((await read()).status,403);assert.equal(cancelled,true);
 // A wrongly written address or upload is the caller's mistake (400), never reported as a failure of ours (502), and only after sign-in.
 metadataId='I1';const at=key=>moduleUnderTest.exports.GET(new Request('https://planner.example/api/sales-master/files?key='+key));
 const before=opened;
 assert.equal((await at('sales-itinerary%2F%25ZZ%2Fabcdef')).status,400,'broken percent-encoding');assert.equal((await at('sales-itinerary%2F%25%2Fabcdef')).status,400);
 assert.equal((await at('elsewhere%2FI1%2Fabcdef')).status,404);assert.equal((await at('')).status,404);
 signedIn=false;for(const key of ['sales-itinerary%2F%25ZZ%2Fabcdef','elsewhere','']){assert.equal((await at(key)).status,403,'signed out is refused before the address is read');}
 signedIn=true;assert.equal(opened,before);
 const upload=(body,headers={origin:'https://planner.example'})=>moduleUnderTest.exports.POST(new Request('https://planner.example/api/sales-master/files',{method:'POST',headers,body}));
 const form=(fields,file=new File([bytes],'plan.pdf',{type:'application/pdf'}))=>{const f=new FormData();for(const [k,v] of Object.entries(fields))f.set(k,v);if(file)f.set('file',file);return f;};
 const good={itineraryId:'I1',module:'operationsItinerary'};
 assert.equal((await upload(form(good),{origin:'https://evil.example'})).status,403);
 signedIn=false;assert.equal((await upload('not a form',{origin:'https://planner.example','content-type':'application/json'})).status,403,'signed out is refused before the body is read');signedIn=true;
 const malformed=await upload('not a form',{origin:'https://planner.example','content-type':'application/json'});assert.equal(malformed.status,400);assert.equal((await malformed.json()).error,'Send the document as a file upload');
 assert.equal((await upload('--x\r\nbroken',{origin:'https://planner.example','content-type':'multipart/form-data; boundary=x'})).status,400);
 assert.equal((await upload(form({module:'operationsItinerary'}))).status,400,'no itinerary named');assert.equal((await upload(form({itineraryId:'I1'}))).status,400);
 assert.equal((await upload(form(good))).status,403,'view only cannot upload');
 edit=true;assert.equal((await upload(form({...good,module:'salesItinerary'}))).status,403);assert.equal((await upload(form({...good,itineraryId:'I2'}))).status,403);
 assert.equal((await upload(form(good,null))).status,400);assert.equal((await upload(form(good,new File([bytes],'x.exe',{type:'application/x-msdownload'})))).status,400);assert.equal(stored,0);
 const saved=await upload(form(good));assert.equal(saved.status,200);assert.match((await saved.json()).url,/\/api\/sales-master\/files\?key=sales-itinerary%2FI1%2F[a-f0-9-]{36}$/);assert.equal(stored,1);
 // A real failure of storage is still reported as one.
 storage=false;assert.equal((await upload(form(good))).status,502);storage=true;
 console.log('PASS itinerary documents: wrong address or upload answers 400 after sign-in, storage failure 502');
 console.log('PASS private itinerary access completes before opening storage; anonymous, revoked and mismatched records deny; retained bytes stream intact');
})().catch(e=>{console.error(e);process.exitCode=1;});
