const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
let network=0,database=0,last;
const result={ok:true,rows:[]},db={callMarketingDatabase:async body=>{database++;last=body;return result;},callSalesDatabase:async body=>{database++;last=body;return result;}};
function load(file,env){const exports={};const context={exports,process:{env},Request,Response,URL,AbortSignal,fetch:async()=>{network++;throw Error('Retired source was contacted');},require:name=>name.includes('projects/visibility')?{sourceVisibility:async()=>null,visibleSourceResult:r=>r}:name.includes('journal-store')?{journalAvailable:()=>false}:db};vm.runInNewContext(ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),context);return exports;}
(async()=>{
for(const provider of [undefined,'sheets']){const env={MARKETING_STORAGE_PROVIDER:provider,SALES_STORAGE_PROVIDER:provider,PLANNER_WRITE_URL:'https://retired.example.invalid',PLANNER_WRITE_SECRET:'retired-test',SALES_MASTER_URL:'https://retired.example.invalid',SALES_MASTER_SECRET:'retired-test',UGC_API_SECRET:'retired-test'};
await assert.rejects(load('lib/studio/server.ts',env).callStudio({action:'read'}),/database connection/);
await assert.rejects(load('lib/sales-master/server.ts',env).callMaster({action:'read'}),/database connection/);
const ugc=load('lib/ugc/server.ts',env);await assert.rejects(ugc.callUGC({action:'getCreators'},'owner@example.test'),/database connection/);await assert.rejects(ugc.callPublic({action:'getCreatorReport',reportingToken:'a'.repeat(64)}),/database connection/);
}assert.equal(network,0);assert.equal(database,0);
const env={MARKETING_STORAGE_PROVIDER:'supabase',SALES_STORAGE_PROVIDER:'supabase'};assert.equal(await load('lib/studio/server.ts',env).callStudio({action:'read'}),result);assert.equal(await load('lib/sales-master/server.ts',env).callMaster({action:'read'}),result);
const ugc=load('lib/ugc/server.ts',env);assert.equal(await ugc.callUGC({action:'getCreators',userEmail:'spoof@example.test'},'owner@example.test'),result);assert.equal(last.userEmail,'owner@example.test');assert.equal(last.action,'ugc.getCreators');
await assert.rejects(ugc.callPublic({action:'getCreators'}),/Unsupported public/);assert.equal(network,0);assert.equal(database,3);
console.log('PASS retired credentials/provider cannot reconnect Marketing, Sales or UGC; native calls retain identity and public action limits without network fallback.');
})().catch(e=>{console.error(e);process.exitCode=1;});
