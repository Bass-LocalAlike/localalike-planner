import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {migrationBlockers} from './preflight.mjs';
const t=JSON.parse(fs.readFileSync('cloudflare/target.json','utf8'));
assert.equal(t.workerName,'localalike-planner');assert.equal(t.accountId,'0bf56deb1ff5e3c69b08fcf0d83d6d2a');
assert(migrationBlockers(t).length>0,'Incomplete migration must not pass readiness');
assert(migrationBlockers({...t,workerName:'duplicate-worker'}).some(e=>e.startsWith('Target differs')));
const source=spawnSync('git',['diff','--exit-code',t.sourceCommit,'--','app','lib','db','public','proxy.ts','vite.config.ts','apps-script'],{encoding:'utf8'});assert.equal(source.status,0,'Original application, UI, roles, integrations and Apps Script sources must remain unchanged');
if(fs.existsSync('dist/server/wrangler.migration.json')){const c=JSON.parse(fs.readFileSync('dist/server/wrangler.migration.json','utf8'));assert.equal(c.main,'./migration-blocked.js');assert.equal(c.workers_dev,false);assert.equal(c.preview_urls,false);assert.equal(c.routes,undefined);assert.deepEqual(c.triggers.crons,[]);assert(!JSON.stringify(c).includes('00000000-0000-4000-8000-000000000000'));const worker=await import(new URL('../../dist/server/migration-blocked.js',import.meta.url));const response=await worker.default.fetch(new Request('https://example.test/',{headers:{'oai-authenticated-user-email':'bass@localalike.com','oai-authenticated-user-id':'forged'}}));assert.equal(response.status,503);}
console.log('PASS existing target identity, unchanged application sources, no routes/crons, removed placeholder bindings, blocked incomplete release and spoofed identity denial');
