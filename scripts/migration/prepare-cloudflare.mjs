import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {migrationBlockers} from './preflight.mjs';
const root=path.resolve(new URL('../..',import.meta.url).pathname),target=JSON.parse(fs.readFileSync(path.join(root,'cloudflare/target.json'),'utf8'));
// Preparation never authenticates, provisions, imports data, uploads a version or deploys.
const build=spawnSync(process.execPath,[path.join(root,'node_modules/vinext/dist/cli.js'),'build'],{cwd:root,stdio:'inherit'});if(build.status!==0)process.exit(build.status||1);
const built=JSON.parse(fs.readFileSync(path.join(root,'dist/server/wrangler.json'),'utf8'));
const config={name:target.workerName,account_id:target.accountId,main:'./index.js',compatibility_date:built.compatibility_date,compatibility_flags:built.compatibility_flags,no_bundle:true,rules:built.rules,assets:{directory:'../client'},workers_dev:false,preview_urls:false,keep_vars:true,observability:{enabled:false},triggers:{crons:[]},d1_databases:target.database?[{binding:'DB',database_name:target.database.name,database_id:target.database.id}]:[],r2_buckets:target.bucket?[{binding:'BUCKET',bucket_name:target.bucket.name}]:[]};
const errors=migrationBlockers(target);
// Never publish a header-trusting application while the identity boundary is unresolved.
if(errors.length){fs.writeFileSync(path.join(root,'dist/server/migration-blocked.js'),'export default {fetch(){return new Response("Migration is not ready for traffic.",{status:503,headers:{"Cache-Control":"no-store"}})}};\n');config.main='./migration-blocked.js';}
const dest=path.join(root,'dist/server/wrangler.migration.json');fs.writeFileSync(dest,JSON.stringify(config,null,2)+'\n');
fs.mkdirSync(path.join(root,'dist/migration'),{recursive:true});fs.writeFileSync(path.join(root,'dist/migration/readiness.json'),JSON.stringify({ready:!errors.length,sourceCommit:target.sourceCommit,target:target.workerName,blockers:errors},null,2));
console.log(JSON.stringify({prepared:true,deployable:!errors.length,config:dest,blockers:errors,networkMutation:false},null,2));
