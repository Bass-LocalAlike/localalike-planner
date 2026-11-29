import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';import assert from 'node:assert/strict';
function load(file,require){const box={exports:{},require,Response,Request,URL,process,JSON};vm.runInNewContext(ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),box);return box.exports;}
const {metaBinding}=load('lib/kpi/meta-refresh.ts',()=>({}));
const record={id:'KPC1',projectId:'PRJ009',measurementType:'Numeric',relatedKpiIds:['KPI1'],verified:true,values:{'Evidence URL':'https://www.instagram.com/p/test/','Metric Name':'Views'}};
let actor='bass@localalike.com',writes=[];
const {POST}=load('app/api/internal/migration-meta/route.ts',name=>({
 '@/app/chatgpt-auth':{getChatGPTUser:async()=>actor?{email:actor}:null},
 '@/lib/access':{OWNER_EMAIL:'bass@localalike.com'},
 '@/lib/studio/server':{callStudio:async()=>({records:[record]})},
 '@/lib/kpi/meta-refresh':{metaBinding},
 '@/lib/kpi/meta-state':{recordMetaKey:(p,id)=>'kpi_meta:'+p+':'+id,writeMetaState:async(...args)=>writes.push(args)},
}[name]||{}));
const request=(body,origin='https://planner.localalike.com')=>new Request('https://planner.localalike.com/api/internal/migration-meta',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
const valid={projectId:'PRJ009',records:[{...record,metaSync:{approved:true,pending:false,actual:12,syncedAt:'2026-11-29T21:00:00Z'}}]};
process.env.MIGRATION_TOOLS_ENABLED='false';assert.equal((await POST(request(valid))).status,404);
process.env.MIGRATION_TOOLS_ENABLED='true';actor='other@example.com';assert.equal((await POST(request(valid))).status,403);actor=null;assert.equal((await POST(request(valid))).status,403);actor='bass@localalike.com';
assert.equal((await POST(request(valid,'https://attacker.example'))).status,403);
assert.equal((await POST(request({...valid,projectId:'PRJ999'}))).status,400);
assert.equal((await POST(request({...valid,records:[{...valid.records[0],values:{...record.values,'Evidence URL':'https://www.instagram.com/p/changed/'}}]}))).status,400);assert.equal(writes.length,0);
const excluded=await POST(request({...valid,records:[{...valid.records[0],metaSync:{approved:true,pending:true}}]}));assert.equal((await excluded.json()).restored,0);assert.equal(writes.length,0);
const result=await POST(request(valid));assert.equal((await result.json()).restored,1);assert.equal(writes.length,2);assert.equal(writes[0][1].approvalBinding,metaBinding(record));assert.equal(writes[1][0],'meta_auto_project:PRJ009');
console.log('PASS owner/origin/temporary gate, exact existing approval binding, all-before-write validation, pending exclusion and no Sheet writes');
