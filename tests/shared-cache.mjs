// Kept reads: expiry times differ, simultaneous requests share one read, nobody hangs on a request that was cut off.
import assert from 'node:assert/strict';
import {oneRead,spread,versionedCache} from '../lib/shared-cache.mjs';
const times=new Set(Array.from({length:200},()=>spread(60000)));
assert.ok(times.size>50);for(const t of times)assert.ok(t>=48000&&t<=72000);
let reads=0;const slow=()=>new Promise(resolve=>setTimeout(()=>{reads++;resolve({n:reads});},30));
const all=await Promise.all(Array.from({length:20},()=>oneRead('a',slow)));
assert.equal(reads,1);assert.ok(all.every(v=>v.n===1));await oneRead('a',slow);assert.equal(reads,2);
// A failed read is told to everyone waiting and is not remembered.
let tries=0;const fails=async()=>{tries++;throw Error('down');};
const both=await Promise.allSettled([oneRead('b',fails),oneRead('b',fails)]);assert.equal(tries,1);assert.ok(both.every(r=>r.status==='rejected'));
assert.equal(await oneRead('b',async()=>'up'),'up');
// The reader never answers: the ones waiting read for themselves.
void oneRead('c',()=>new Promise(()=>{}));assert.equal(await oneRead('c',async()=>'own',40),'own');
const kept=versionedCache({entries:2,age:40});kept.set('x','v1',1);assert.equal(kept.get('x','v1'),1);assert.equal(kept.get('x','v2'),undefined);assert.equal(kept.get('x','v1'),undefined);
kept.set('x','v1',1);kept.set('y','v1',2);kept.set('z','v1',3);assert.equal(kept.get('x','v1'),undefined);assert.equal(kept.get('z','v1'),3);
await new Promise(r=>setTimeout(r,60));assert.equal(kept.get('z','v1'),undefined);
console.log('PASS kept reads expire at different times, simultaneous requests share one read, and a save is seen at once');
