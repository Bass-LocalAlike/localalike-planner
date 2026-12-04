// Read-only: provider metadata only; never exports business records or credentials.
import {spawnSync} from 'node:child_process';
const result=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','info','localalike-planner-db','--config','cloudflare/wrangler.database-bridge.jsonc','--json'],{encoding:'utf8'});
if(result.status!==0){console.error('Capacity check unavailable. Check the existing Cloudflare login.');process.exit(1);}
let data;try{data=JSON.parse(result.stdout);}catch{console.error('Provider returned an unreadable capacity response.');process.exit(1);}
const info=Array.isArray(data)?data[0]:data;
const bytes=Number(info.database_size);
if(!Number.isFinite(bytes)){console.error('Provider did not report database size.');process.exit(1);}
const budget=300_000_000;
console.log(JSON.stringify({checkedAt:new Date().toISOString(),database:'Application records',bytes,planningBudgetBytes:budget,budgetUsedPercent:Math.round(bytes/budget*10000)/100,status:bytes>=budget?'review-required':bytes>=budget*.8?'approaching-budget':'within-budget',usageLast24Hours:{rowsRead:info.rows_read_24h,rowsWritten:info.rows_written_24h},note:'Planning budget, not a provider limit. Check provider daily usage separately. Sales Supabase usage is a separate check; see docs/FREE-PLAN-CAPACITY.md.'},null,2));
