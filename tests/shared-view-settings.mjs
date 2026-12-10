import assert from 'node:assert/strict';
import {normalizeSharedView} from '../lib/sharing/view-settings.mjs';
const settings=normalizeSharedView({mode:'List',date:'2026-12-18',filters:{'Content:Platform':['Instagram'],'Tasks:Status':null},records:['private'],capabilities:['admin'],query:'hello',kpiFilters:{channel:'Facebook',password:'secret'}});
assert.equal(settings.mode,'List');assert.deepEqual(settings.filters,{'Content:Platform':['Instagram']});assert.equal(settings.records,undefined);assert.equal(settings.capabilities,undefined);assert.deepEqual(settings.kpiFilters,{channel:'Facebook'});assert.equal(normalizeSharedView({mode:'admin'}).mode,'Month');assert.equal(normalizeSharedView({query:'x'.repeat(20000)}).query.length,180);assert.ok(JSON.stringify(normalizeSharedView({filters:JSON.parse('{"__proto__":["x"]}')})));
console.log('PASS bounded presentation defaults, null-filter normalization, unknown settings stripped; no record/capability authority.');
