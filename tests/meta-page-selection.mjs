import assert from 'node:assert/strict';
import {candidatePageAllowed} from '../lib/meta/page-selection.ts';
process.env.PLANNER_RUNTIME='vercel';
for(const page of [{id:'572501476612707',name:'renamed Local Aroi'},{id:'926565724135069',name:'CPOT'},{id:'1',name:'Local Alike'},{id:'2',name:'แม่สาน้อย'}])assert.equal(candidatePageAllowed(page),true);
for(const page of [{id:'102486728173467',name:'Vijiter'},{id:'1',name:'Local Alike unrelated'},{id:'2',name:'แม่สาน้อย extra'},{}])assert.equal(candidatePageAllowed(page),false);
delete process.env.PLANNER_RUNTIME;delete process.env.VERCEL;
assert.equal(candidatePageAllowed({id:'102486728173467',name:'Vijiter'}),true,'source behavior remains unchanged');
console.log('Meta candidate Page selection checks passed');
