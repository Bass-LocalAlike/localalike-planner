// Explicit private-directory rehearsal. Never invoked by CI or against live writes.
import fs from 'node:fs';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
import {executeMarketingAction} from '../lib/marketing/engine.mjs';
const require=createRequire(import.meta.url),ts=require('typescript'),cache=new Map();
function load(file){if(cache.has(file))return cache.get(file);const module={exports:{}};cache.set(file,module.exports);const code=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});new Function('exports','require',code)(module.exports,name=>name.startsWith('.')?load(new URL(name+'.ts','file://'+file).pathname):require(name));return module.exports;}
const {calculateWorkspace}=load(new URL('../lib/kpi/calculate.ts',import.meta.url).pathname);
const p=process.argv[2],n=JSON.parse(fs.readFileSync(p+'/normalized.json')),state=Object.fromEntries(Object.entries(n.tables).filter(([name])=>!name.startsWith('Backup'))),options={properties:n.properties,calculateKpis:calculateWorkspace,now:new Date('2026-12-05T00:00:00Z')};
const report={checks:[],failures:[]};function check(name,fn){try{fn();report.checks.push(name);}catch(e){report.failures.push({name,error:e.message});}}
let source;
check('full Studio read',()=>{source=executeMarketingAction(state,{action:'v4.studio',sheets:['Planner','Tracker','Project']},options);for(const name of ['Planner','Tracker','Project'])assert.equal(source.result.tables[name].rows.length,state[name].rows.filter(r=>r[name==='Planner'?1:0]).length);});
check('KPI settings and measured records',()=>{const access=JSON.parse(n.properties.KPI_ACCESS_JSON||'{}'),actor=Object.keys(access)[0];assert.ok(actor);const result=executeMarketingAction(state,{action:'kpi.getDashboard',actorEmail:actor},options);assert.ok(Array.isArray(result.result.kpis));assert.ok(result.state['KPI Track'].rows.every((r,i)=>!['25','26','27','28'].some(c=>String(result.state['KPI Track'].display[(i+2)+':'+c]||'').startsWith('#REF'))));});
check('all safe existing record reads',()=>{for(const name of ['Project','Planner','Tracker','Ideas','Operation Log','Leads','Competitors','Competitor Activity','Team Directory'])assert.equal(executeMarketingAction(state,{action:name==='Ideas'?'ideas.read':'v3.readRecords',sheet:name,includeSchema:true},options).result.ok,true);assert.equal(executeMarketingAction(state,{action:'readAsset'},options).result.ok,true);});
check('source rows unchanged by read',()=>assert.deepEqual(state,n.tables?Object.fromEntries(Object.entries(n.tables).filter(([name])=>!name.startsWith('Backup'))):null));
fs.writeFileSync(p+'/runtime-rehearsal.json',JSON.stringify(report));console.log(JSON.stringify(report));if(report.failures.length)process.exitCode=1;
