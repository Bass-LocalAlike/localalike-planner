const assert=require('node:assert/strict');const {isMyTask}=require('../lib/studio/task-owner.ts');
assert.equal(isMyTask(' Bass@LocalAlike.com ','Bass','bass@localalike.com'),true);
assert.equal(isMyTask('','Bass','bass@localalike.com',['Bass']),true);
assert.equal(isMyTask('other@example.com','Bass','bass@localalike.com',['Bass']),false);
assert.equal(isMyTask('','Bass','',[]),false);
assert.equal(isMyTask('','A, Bass','bass@localalike.com',['Bass']),true);
assert.equal(isMyTask('','Bassett','bass@localalike.com',['Bass']),false);
console.log('PASS explicit email, verified account-name mapping, multi-owner assignments and conflicting/unmapped identity protection');
