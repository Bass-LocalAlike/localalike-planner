import assert from 'node:assert/strict';
import {WorkforceReadOrder} from '../lib/workforce/read-order.ts';
const reads=new WorkforceReadOrder(),first=reads.beginFull();
// Simulated background ticks during a slow full read must not strand the initial page.
for(let tick=0;tick<5;tick++)assert.equal(reads.beginActivity(),null);
assert.equal(reads.beginFull(),null,'coalesce duplicate reads');assert.equal(reads.finishFull(first,true),true);
const oldActivity=reads.beginActivity(),refresh=reads.beginFull();assert.equal(reads.acceptsActivity(oldActivity),false);
assert.equal(reads.finishFull(refresh,true),true);assert.equal(reads.acceptsActivity(oldActivity),false,'late background response cannot overwrite a newer task read');
const active=reads.beginActivity();assert.equal(reads.acceptsActivity(active),true);reads.revoke();assert.equal(reads.acceptsActivity(active),false);assert.equal(reads.beginActivity(),null);
const retry=reads.beginFull();reads.finishFull(retry,false);assert.notEqual(reads.beginFull(),null,'failed full read remains retryable');
console.log('PASS slow first read survives activity ticks, duplicate reads coalesce, late snapshots cannot overwrite tasks and revoked access stays empty.');

reads.revoke();assert.notEqual(reads.beginFull(),null);reads.revoke();assert.notEqual(reads.beginFull(),null,'revocation during a full read cannot strand a later authorised retry');

const ordering=new WorkforceReadOrder(),beforeSave=ordering.beginFull(),afterSave=ordering.beginFull(true);assert.notEqual(afterSave,null);assert.equal(ordering.finishFull(beforeSave,true),false);assert.equal(ordering.finishFull(afterSave,true),true);assert.equal(ordering.acceptsActivity(afterSave),true);assert.equal(ordering.finishFull(beforeSave,false),false,'a stale failed read cannot replace the latest success with an error');

assert.equal(ordering.isCurrent(beforeSave),false);assert.equal(ordering.isCurrent(afterSave),true);
