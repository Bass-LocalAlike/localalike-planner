// An Admin has every page, every KPI right and every Creator partnerships right, without being added to a list.
import assert from 'node:assert/strict';
import {executeMarketingAction} from '../lib/marketing/engine.mjs';
import {PAGE_KEYS,permissionsFor} from '../lib/page-permissions.ts';
const stored={'marketing.performance':'none','finance.budgets':'read'};
const admin=permissionsFor('admin',stored);for(const key of PAGE_KEYS)assert.equal(admin[key],key.startsWith('pricing.')?'none':'edit',key);
assert.equal(permissionsFor('admin',{'pricing.costs':'read'})['pricing.costs'],'read','supplier costs follow the grant by name');
assert.equal(permissionsFor('marketing_head',stored)['marketing.performance'],'none','other roles keep their own settings');
const properties={KPI_ACCESS_JSON:JSON.stringify({'owner@example.test':'admin'}),UGC_APPROVER_EMAILS:'approver@example.test'};
const kpi=(siteAdmin,extra={})=>executeMarketingAction({},{action:'kpi.permissions',actorEmail:'Admin@example.test',...extra},{properties,siteAdmin});
assert.equal(kpi(true).result.permissions.admin,true);assert.equal(kpi(true,{projectId:'PRJ001'}).result.permissions.admin,true);
assert.deepEqual(kpi(true).properties,properties,'the right is never saved to the lists');
assert.throws(()=>kpi(false),/denied/);assert.throws(()=>kpi(undefined,{siteAdmin:true,role:'admin'}),/denied/,'a request cannot claim it');
const table=headers=>({headers,rows:[],schema:{fields:headers.map((name,i)=>({name,column:i+1}))}});
const state={'UGC:Creators':table(['Creator ID'])};
const ugc=siteAdmin=>executeMarketingAction(structuredClone(state),{action:'ugc.getCapabilities',userEmail:'admin@example.test'},{properties,siteAdmin});
const rights=ugc(true).result.permissions;assert.ok(rights.staff&&rights.marketing&&rights.approve&&rights.finance);
assert.deepEqual(ugc(true).properties,properties);assert.throws(()=>ugc(false),/not authorized/);
console.log('PASS an Admin has every page, KPI and Creator partnerships right; nobody else gains any and nothing is saved');
