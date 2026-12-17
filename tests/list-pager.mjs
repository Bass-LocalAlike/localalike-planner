import assert from 'node:assert/strict';
import {LIST_PAGE_SIZE,pageWindow} from '../lib/list-pager.ts';

assert.equal(LIST_PAGE_SIZE,20);
assert.deepEqual(pageWindow(0,0),{pages:1,page:0,start:0,end:0,from:0,to:0});
assert.deepEqual(pageWindow(20,0),{pages:1,page:0,start:0,end:20,from:1,to:20});
assert.deepEqual(pageWindow(21,0),{pages:2,page:0,start:0,end:20,from:1,to:20});
assert.deepEqual(pageWindow(21,1),{pages:2,page:1,start:20,end:21,from:21,to:21});
assert.deepEqual(pageWindow(95,4),{pages:5,page:4,start:80,end:95,from:81,to:95});
// A page that no longer exists (the list got shorter) falls back to the last page; nonsense to the first.
assert.equal(pageWindow(21,9).page,1);assert.equal(pageWindow(5,3).page,0);
for(const bad of [-1,NaN,undefined,null])assert.equal(pageWindow(50,bad).page,0);
assert.equal(pageWindow(50,1.9).page,1);
// Every record appears on exactly one page.
for(const total of [1,19,20,21,40,41,137]){const seen=[];const {pages}=pageWindow(total,0);for(let p=0;p<pages;p++){const w=pageWindow(total,p);assert.ok(w.end-w.start<=20&&w.end>w.start);for(let i=w.start;i<w.end;i++)seen.push(i);}assert.deepEqual(seen,Array.from({length:total},(_,i)=>i),'total '+total);}
console.log('list pager checks passed');
