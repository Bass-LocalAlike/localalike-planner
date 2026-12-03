import assert from 'node:assert/strict';
import {reviewSummary} from '../lib/workforce/review.ts';
const long=Array.from({length:140},(_,i)=>'word'+i).join(' ');
const excerpt=reviewSummary(long);assert.equal(excerpt.words,100);assert.equal(excerpt.explicit,false);assert.equal(excerpt.truncated,true);assert.ok(!excerpt.text.includes('word100'));
assert.equal(reviewSummary('Summary\nKeep publishing paused until approval.\n\nFull details here.').text,'Keep publishing paused until approval.');
assert.equal(reviewSummary('# Executive summary\n\nBlocked until account verification.\n\nEvidence follows.').explicit,true);
const thai=reviewSummary('ยังไม่อนุมัติการเผยแพร่ ต้องตรวจสอบข้อมูลก่อน');assert.ok(thai.words>1);assert.equal(thai.truncated,false);
assert.equal(reviewSummary('').words,0);
console.log('PASS review summaries preserve source text, distinguish excerpts, and cap multilingual word count.');
