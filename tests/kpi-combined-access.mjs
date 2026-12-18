import assert from 'node:assert/strict';
import {executeMarketingAction} from '../lib/marketing/engine.mjs';
// Synthetic people and projects only.
const table=(headers,rows)=>({headers,rows,formulas:{},display:{}});
const kpi=(id,project)=>[id,project,'KPI '+id,10,true,1];
const state=()=>({
 Project:table(['Project ID','Project Name'],[['PRJ001','One'],['PRJ002','Two']]),
 'KPI Track':table(['KPI ID','Project ID','KPI Name','Target Value','Active','Version'],[kpi('KPI1','PRJ001'),kpi('KPI2','PRJ002')]),
 'KPI Updates':table(['Update ID','KPI ID'],[]),
});
const properties={LA_KPI_ACCESS_PRJ001:JSON.stringify({'one@example.test':'editor'}),LA_KPI_ACCESS_PRJ002:JSON.stringify({'two@example.test':'viewer','bad@example.test':'unknown'})};
const run=(actorEmail,body)=>executeMarketingAction(state(),{actorEmail,...body},{properties}).result;

// A project grant opens the combined view for that project only, read-only.
const combined=run('one@example.test',{action:'kpi.permissions'}).permissions;
assert.equal(combined.role,'viewer');assert.equal(combined.edit,false);assert.equal(combined.history,false);
assert.deepEqual(run('one@example.test',{action:'kpi.getDashboard'}).kpis.map(k=>k.projectId),['PRJ001']);
// The stored role still applies inside the project, and nothing opens in another one.
assert.equal(run('one@example.test',{action:'kpi.permissions',projectId:'PRJ001'}).permissions.role,'editor');
assert.throws(()=>run('one@example.test',{action:'kpi.getProject',projectId:'PRJ002'}),/KPI access denied/);
assert.throws(()=>run('one@example.test',{action:'kpi.create',requestId:'r1',changes:{}}),/KPI access denied/);
// No grant, or an unknown role, is still refused.
for(const email of ['none@example.test','bad@example.test'])assert.throws(()=>run(email,{action:'kpi.getDashboard'}),/KPI access denied/);
console.log('PASS combined KPI view honours existing project grants read-only and refuses everyone else');
