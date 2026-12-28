// Who may hand out KPI rights on a project. Synthetic people and projects only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {executeMarketingAction} from '../lib/marketing/engine.mjs';
const table=(headers,rows)=>({headers,rows,formulas:{},display:{}});
const state=()=>({Project:table(['Project ID','Project Name'],[['PRJ001','One'],['PRJ002','Two']]),'KPI Track':table(['KPI ID','Project ID','KPI Name','Target Value','Active','Version'],[['KPI1','PRJ001','KPI one',10,true,1]]),'KPI Updates':table(['Update ID','KPI ID'],[])});
let properties={KPI_ACCESS_JSON:JSON.stringify({'global@example.test':'admin'}),LA_KPI_ACCESS_PRJ001:JSON.stringify({'lead@example.test':'admin','boss@example.test':'admin','staff@example.test':'viewer'})};
const SITE_ADMINS=['site@example.test'];
const set=(actorEmail,email,role,projectId='PRJ001')=>{const out=executeMarketingAction(state(),{action:'kpi.setAccess',actorEmail,projectId,email,role},{properties,siteAdmin:SITE_ADMINS.includes(actorEmail)});properties=out.properties;return out.result;};
const grants=()=>JSON.parse(properties.LA_KPI_ACCESS_PRJ001);
// A project's KPI admin gives and changes viewer, reporter and editor.
for(const role of ['viewer','reporter','editor'])assert.equal(set('lead@example.test','staff@example.test',role).grants['staff@example.test'],role);
assert.equal(set('lead@example.test','new@example.test','edit').grants['new@example.test'],'reporter');
set('lead@example.test','new@example.test','remove');assert.equal('new@example.test' in grants(),false,'and removes someone below admin');
// ...but never makes, changes or removes a KPI admin. The same holds for a stored KPI admin who is not a site Admin.
for(const actor of ['lead@example.test','global@example.test']){
 assert.throws(()=>set(actor,'staff@example.test','admin'),/Only a site Admin has permission to grant, change or remove a KPI admin/,actor+' promotes');
 assert.throws(()=>set(actor,'boss@example.test','editor'),/Only a site Admin/,actor+' demotes');
 assert.throws(()=>set(actor,'boss@example.test','remove'),/Only a site Admin/,actor+' removes');
}
assert.throws(()=>set('lead@example.test','lead@example.test','admin'),/Only a site Admin/,'re-granting their own admin is also a change to an admin');
assert.equal(grants()['boss@example.test'],'admin');assert.equal(grants()['staff@example.test'],'editor','a refused change saves nothing');
assert.equal(executeMarketingAction(state(),{action:'kpi.getAccess',actorEmail:'lead@example.test',projectId:'PRJ001'},{properties}).result.canManageAdmins,false);
// Nobody below KPI admin manages access at all (unchanged).
assert.throws(()=>set('staff@example.test','x@example.test','viewer'),/Only KPI admins/);
// A site Admin does all of it, and the right is never written to the stored lists.
assert.equal(set('site@example.test','staff@example.test','admin').grants['staff@example.test'],'admin');
assert.equal(set('site@example.test','boss@example.test','editor').grants['boss@example.test'],'editor');
set('site@example.test','staff@example.test','remove');assert.equal('staff@example.test' in grants(),false);
assert.equal(executeMarketingAction(state(),{action:'kpi.getAccess',actorEmail:'site@example.test',projectId:'PRJ001'},{properties,siteAdmin:true}).result.canManageAdmins,true);
assert.equal('KPI_SITE_ADMIN' in properties,false);assert.equal(JSON.parse(properties.KPI_ACCESS_JSON)['site@example.test'],undefined);
// A stored value cannot stand in for the signed-in role.
properties={...properties,KPI_SITE_ADMIN:'lead@example.test'};assert.throws(()=>set('lead@example.test','x@example.test','admin'),/Only a site Admin/);delete properties.KPI_SITE_ADMIN;
// The web route refuses the promotion before it reaches the record service.
const route=fs.readFileSync('app/api/kpi/route.ts','utf8');
assert.ok(/action==='kpi\.setAccess'&&String\(input\.role\)==='admin'&&!await isAdmin\(c\.user\.email\)/.test(route));
console.log('PASS KPI project access: a project KPI admin grants up to editor; only a site Admin makes, changes or removes a KPI admin');