import assert from 'node:assert/strict';
import fs from 'node:fs';
import {sharingInventory,sharingPolicy,authorizeExternalSharing} from '../lib/sharing/registry.mjs';
const records=sharingInventory.records;
assert.equal(new Set(records.map(r=>r.type)).size,records.length);
for(const r of records){
 assert.equal(r.externalEnabled,false);
 assert.ok(r.route&&r.database&&r.identifier&&r.permission&&r.relationships&&r.evidence,r.type);
 assert.ok(['Shareable','Shareable with restrictions','Internal only'].includes(r.classification));
 assert.ok(!r.proposedFields.includes('*'));
 assert.ok(!r.proposedFields.some(f=>r.internalFields.includes(f)));
 if(r.classification==='Internal only')assert.deepEqual(r.proposed,[]);
 assert.equal(authorizeExternalSharing(r.type).allowed,false);
 assert.ok(Object.isFrozen(sharingPolicy(r.type)));
}
for(const r of JSON.parse(fs.readFileSync('docs/audits/sharing-source-headers.json','utf8'))){const policy=sharingPolicy(r.system+'.'+r.table_name);assert.ok(policy);for(const field of policy.proposedFields)assert.ok(r.headers.includes(field),policy.type+': unknown proposed field '+field);}
for(const m of fs.readFileSync('lib/company/modules.ts','utf8').matchAll(/^ (\w+):define\(/gm))if(!['overview','dashboard','tasks','approvals'].includes(m[1]))assert.ok(sharingPolicy('company.'+m[1]),'Unclassified company module '+m[1]);
assert.equal(sharingPolicy('new.unknown'),null);
assert.equal(authorizeExternalSharing('new.unknown').allowed,false);
assert.equal(authorizeExternalSharing().allowed,false);
console.log('Sharing registry coverage and fail-closed checks passed.');
