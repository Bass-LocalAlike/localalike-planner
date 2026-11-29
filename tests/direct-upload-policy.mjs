import assert from 'node:assert/strict';
import {uploadInput,uploadSignature,readBoundedStream} from '../lib/platform/upload-policy.ts';
for(const [kind,size] of [['ugc',5*1024*1024],['itinerary',20*1024*1024]]){
 assert.equal(uploadInput({kind,size,recordId:'ID-1',contentType:'application/pdf',name:'test.pdf'}).size,size);
 assert.throws(()=>uploadInput({kind,size:size+1,recordId:'ID',contentType:'application/pdf',name:'file.pdf'}));
}
assert.throws(()=>uploadInput({kind:'ugc',size:1,recordId:'ID',contentType:'text/html',name:'unsafe.html'}));
assert.equal(uploadSignature(new TextEncoder().encode('%PDF-1.7'),'application/pdf'),true);
assert.equal(uploadSignature(new TextEncoder().encode('<script>'),'image/png'),false);
const stream=(parts)=>new ReadableStream({start(c){for(const p of parts)c.enqueue(Uint8Array.from(p));c.close();}});
assert.deepEqual([...await readBoundedStream(stream([[1,2],[3]]),3)],[1,2,3]);
await assert.rejects(()=>readBoundedStream(stream([[1,2,3,4]]),3));
await assert.rejects(()=>readBoundedStream(stream([[1]]),3));
console.log('PASS original 5/20 MB limits, allowed MIME, file signatures, streamed oversize and truncation rejection');
