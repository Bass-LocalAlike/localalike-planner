import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export function migrationBlockers(t){
 const errors=[];
 if(t.accountId!=='0bf56deb1ff5e3c69b08fcf0d83d6d2a'||t.workerName!=='localalike-planner'||t.repository!=='Bass-LocalAlike/localalike-planner')errors.push('Target differs from the existing approved account, Worker or repository.');
 if(!t.release?.cloudflareProjectInspected)errors.push('Inspect the existing Cloudflare project and bindings.');
 if(!t.release?.gitBuildTriggersInspected)errors.push('Inspect Git build triggers before pushing a branch.');
 if(!t.database?.id||!t.database?.name)errors.push('Select the existing target D1 database; do not invent or create a duplicate.');
 if(!t.bucket?.name)errors.push('Select and audit the target object bucket; preserve existing objects and metadata.');
 if(!t.authentication?.portabilityVerified)errors.push('The existing Sites identity headers are not a portable authentication implementation.');
 for(const [k,v]of Object.entries(t.preservation||{}))if(v!==true)errors.push('Preservation check incomplete: '+k);
 if(t.cost?.requiredPlan!=='free'||!t.cost.actualPlanVerified||!t.cost.usageMeasured)errors.push('Verify actual Free plan and measure CPU, requests, storage and operation usage.');
 if(!t.cost?.meteredServicesApproved)errors.push('Object storage has metered overages; no billing-capable service activation is authorized.');
 return errors;
}
export function printPreflight(t){const errors=migrationBlockers(t);console.log(JSON.stringify({ready:errors.length===0,existingTarget:t.workerName,dnsModified:false,productionModified:false,blockers:errors},null,2));return errors;}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const t=JSON.parse(fs.readFileSync(new URL('../../cloudflare/target.json',import.meta.url),'utf8'));if(printPreflight(t).length)process.exitCode=2;
}
