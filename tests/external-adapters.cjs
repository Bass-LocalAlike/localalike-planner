const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict'),Module=require('node:module'),path=require('node:path');
let edit=true,scope=null,role='admin',records=[],fileReads=0,creative={revision:1,state:{assets:[]}};
const db={unsafe:async()=>records};
const mocks={
 'server-only':{},'cloudflare:workers':{env:{DB:{prepare:()=>({bind:()=>({first:async()=>null})})},BUCKET:{get:async()=>{fileReads++;return null;}}}},
 '@/lib/access':{canManageRoles:r=>r==='admin'||r==='owner',getRole:async()=>role,getProjectScope:async()=>scope,pageAccess:async()=>({view:true,edit})},
 '@/lib/page-permissions':require('../lib/sharing/inventory.json').records.flatMap(r=>r.permission.match(/[a-z]+\.[a-z_]+/g)||[]),
 '@/lib/marketing/database':{marketingDatabase:()=>db},'./registry.mjs':require('../lib/sharing/registry.mjs'),
 '@/lib/company/modules':{COMPANY_MODULES:{documents:{key:'resources.documents'}}},
 '@/lib/studio/creative-store':{loadCreative:async()=>creative},
 '@/lib/studio/model':{projectCategory:t=>t==='Exhibition'?'Exhibitions':t==='Join Tour'?'Join-Tour':'Projects'},
 '@/lib/platform/upload-policy':{readBoundedStream:async()=>new Uint8Array()},
};mocks['@/lib/page-permissions']={PAGE_KEYS:require('../lib/page-permissions.ts').PAGE_KEYS};
const filename=path.resolve('lib/sharing/adapters.ts'),mod=new Module(filename);mod.filename=filename;mod.paths=module.paths;mod.require=n=>Object.hasOwn(mocks,n)?mocks[n]:require(n);mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
(async()=>{
 const adapters=mod.exports.sourceAdapters();assert.ok(adapters.size>15);assert.equal(adapters.has('marketing.Team Directory'),false);assert.equal(adapters.has('marketing.Leads'),false);assert.equal(adapters.has('sales.PAYMENTS'),true);assert.equal(adapters.has('sales.STATUS EVENTS'),false);assert.equal(adapters.has('company.leave'),false);assert.equal(adapters.has('unknown'),false);assert.equal(adapters.has('marketing.KPI Track'),false);
 const content=adapters.get('marketing.Planner');assert.ok(content);assert.equal(await content.authorize('issuer@example.test','M-TEST'),true);edit=false;assert.equal(await content.authorize('issuer@example.test','M-TEST'),false);edit=true;scope=['PRJ-OTHER'];assert.equal(await content.authorize('issuer@example.test','M-TEST'),false);scope=null;role=null;assert.equal(await content.authorize('issuer@example.test','M-TEST'),false);role='admin';
 const fields=require('../docs/audits/sharing-source-headers.json').find(r=>r.table_name==='Planner').headers;records=[{revision:1,definition:{headers:fields},cell_values:fields.map(f=>f==='Note'?'PRIVATE SOURCE':f==='Prior/Status'?'Drafting':f==='ID'?'M-TEST':'fixture')}];
 const r=await content.read('issuer@example.test','M-TEST');assert.ok(r);assert.equal(Object.hasOwn(r.values,'Note'),false);assert.equal(Object.hasOwn(r.values,'Assigned by'),false);assert.equal(r.files,undefined);assert.equal(content.publicFields.length,0);assert.ok(!JSON.stringify(r).includes('PRIVATE SOURCE'));
 records.push(records[0]);assert.equal(await content.read('issuer@example.test','M-TEST'),null);records.pop();records[0].cell_values[fields.indexOf('Prior/Status')]='Cancelled';assert.equal((await content.read('issuer@example.test','M-TEST')).shareable,false);
 const project=adapters.get('marketing.Project'),exhibition=adapters.get('marketing.Project.Exhibitions'),ph=require('../docs/audits/sharing-source-headers.json').find(r=>r.table_name==='Project').headers;records=[{revision:1,definition:{headers:ph},cell_values:ph.map(f=>f==='Project Type'?'Exhibition':f==='Project ID'?'PRJ-TEST':'fixture')}];assert.equal(await project.read('issuer@example.test','PRJ-TEST'),null);assert.ok(await exhibition.read('issuer@example.test','PRJ-TEST'));
 const artwork=adapters.get('studio.creative');assert.equal(await artwork.read('issuer@example.test','M-TEST/asset/version'),null);assert.equal(await artwork.openFile('issuer@example.test','M-TEST/asset/version',{key:'studio-assets/M-OTHER/file',digest:'x'}),null);assert.equal(fileReads,0);
 const server=fs.readFileSync('lib/sharing/server.ts','utf8'),route=fs.readFileSync('app/api/external-collaboration/route.ts','utf8');assert.ok(server.includes("EXTERNAL_COLLABORATION_ENABLED!=='true'"));assert.ok(server.includes("SELECT enabled FROM collaboration_runtime.control"));assert.ok(route.includes('httpOnly:true'));assert.ok(route.includes("sameSite:'strict'"));assert.ok(route.includes("Content-Disposition':'attachment"));assert.ok(!fs.readFileSync('lib/auth/google.ts','utf8').includes('collaboration'));
 console.log('PASS production adapters: source category/permission/scope checks, no employee/AI/raw-history registration, field projections, duplicate IDs, lifecycle, files and disabled API boundary.');
})().catch(e=>{console.error(e);process.exitCode=1;});
