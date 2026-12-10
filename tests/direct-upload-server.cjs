const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync('cloudflare/portable-files-schema.sql','utf8'));
function statement(sql){let values=[];const obj={bind(...v){values=v;return obj},async first(){return sqlite.prepare(sql).get(...values)||null},async run(){const r=sqlite.prepare(sql).run(...values);return {meta:{changes:Number(r.changes)}}},runSync(){return sqlite.prepare(sql).run(...values)}};return obj;}
const db={prepare:statement,async batch(ss){sqlite.exec('BEGIN');try{const r=ss.map(s=>s.runSync());sqlite.exec('COMMIT');return r;}catch(e){sqlite.exec('ROLLBACK');throw e}}};
let reportingStatus='Pending',verification='Pending Review',actor='owner@localalike.com';
const bytes=new TextEncoder().encode('%PDF-hello'),objects=new Map();
const mocks={'@/lib/kpi/proof-access':{kpiProofAccess:async id=>{if(id!=='KPC-TEST')throw Error('KPI access denied');return {scope:'PRJ-TEST',actor};}},'@/lib/studio/publishing/database':{publishingDb:async()=>db},'@/lib/studio/creative-access':{studioAssetAccess:async()=>{throw Error('No Studio access')}},'server-only':{},'cloudflare:workers':{env:{DB:db}},'@/app/chatgpt-auth':{getChatGPTUser:async()=>({email:actor})},'@/lib/access':{getRole:async()=> 'admin',pageAccess:async()=>({edit:true})},'@/lib/sales-master/server':{callMaster:async()=>({tables:{'ITINERARY BOARD':{rows:[{id:'I1'}]}}})},'@/lib/ugc/evidence':{reportFor:async token=>{if(token!=='token')throw Error('bad token');return {collaborationId:'C1',reportingStatus,deliverables:[{'Deliverable ID':'D1','Verification Status':verification}]}},evidencePrefix:async v=>v==='C1'?'c'.repeat(64):'a'.repeat(64)},'@vercel/blob':{head:async k=>({pathname:k,size:objects.get(k).length,contentType:'application/pdf',url:'https://test.private.blob.vercel-storage.com/'+k}),get:async k=>({statusCode:200,stream:new ReadableStream({start(c){c.enqueue(objects.get(k));c.close();}})})}};
function load(f){const module={exports:{}};const js=ts.transpile(fs.readFileSync(f,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});new Function('require','module','exports',js)(name=>{if(name in mocks)return mocks[name];if(name.startsWith('.'))return load(path.resolve(path.dirname(f),name+'.ts'));throw Error('Unexpected import '+name)},module,module.exports);return module.exports;}
process.env.PLANNER_RUNTIME='vercel';process.env.BLOB_READ_WRITE_TOKEN='test';const api=load(path.resolve('lib/platform/direct-upload.ts'));
(async()=>{
 const input={kind:'ugc',recordId:'D1',token:'token',size:bytes.length,contentType:'application/pdf',name:'e.pdf'};
 await assert.rejects(()=>api.reserveUpload({...input,token:'bad'}));
 const reservation=await api.reserveUpload(input);objects.set(reservation.key,bytes);
 verification='Verified';await assert.rejects(()=>api.completeUpload(reservation.id,'token'));verification='Pending Review';
 const saved=await api.completeUpload(reservation.id,'token');assert.ok(saved.url.startsWith('/api/ugc/evidence/'));
 assert.deepEqual(await api.completeUpload(reservation.id,'token'),saved);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM portable_files').get().n,1);
 for(let i=0;i<29;i++)await api.reserveUpload(input);
 await assert.rejects(()=>api.reserveUpload(input),/limit reached/);
 // Saved files plus active reservations count once each, never twice.
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM portable_uploads WHERE completed=0').get().n,29);
 const it=await api.reserveUpload({kind:'itinerary',recordId:'I1',size:bytes.length,contentType:'application/pdf',name:'i.pdf'});objects.set(it.key,bytes);
 actor='other@localalike.com';await assert.rejects(()=>api.completeUpload(it.id),/access denied/);actor='owner@localalike.com';
 sqlite.prepare('UPDATE portable_uploads SET expires_at=0 WHERE id=?').run(it.id);await assert.rejects(()=>api.completeUpload(it.id),/expired/);
 const proof=await api.reserveUpload({kind:'kpi',recordId:'KPC-TEST',size:bytes.length,contentType:'application/pdf',name:'proof.pdf'});objects.set(proof.key,bytes);const proofDone=await api.completeUpload(proof.id);assert.ok(proofDone.url.startsWith('/api/kpi/proofs?record=KPC-TEST&key='));assert.equal((await api.completeUpload(proof.id)).url,proofDone.url);const metadata=JSON.parse(sqlite.prepare('SELECT metadata_json FROM portable_files WHERE key=?').get(proof.key).metadata_json);assert.equal(metadata.kpiRecordId,'KPC-TEST');assert.equal(metadata.projectId,'PRJ-TEST');await assert.rejects(()=>api.reserveUpload({kind:'kpi',recordId:'DENIED',size:bytes.length,contentType:'application/pdf',name:'proof.pdf'}),/denied/);
 console.log('PASS real SQLite reservation quotas, finalization idempotence, revoked creator lock, actor isolation and expiry');
})().catch(e=>{console.error(e);process.exitCode=1});
