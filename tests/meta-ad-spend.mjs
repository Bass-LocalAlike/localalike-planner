import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readAdSpend,adSpendLabel,adSpendDescription} from '../lib/meta/ad-spend.ts';
import {PROFILES} from '../lib/workforce/model.ts';
const account=(id,currency='THB')=>({id,currency});
const read=(listing,responses={})=>async path=>{if(path==='me/adaccounts'){if(listing instanceof Error)throw listing;return listing;}const result=responses[path];if(result instanceof Error)throw result;if(result===undefined)throw Error('not authorised');return result;};
const run=(listing,responses)=>readAdSpend(read(listing,responses),'2026-12-01','2026-12-03');
const full=await run({data:[account('a'),account('b')]},{'a/insights':{data:[{spend:'12.50',account_currency:'THB'}]},'b/insights':{data:[]}});
assert.equal(full.status,'complete');assert.equal(full.amount,12.5);assert.equal(full.currency,'THB');assert.equal(adSpendLabel(full),'THB 12.5');
const zero=await run({data:[account('a')]},{'a/insights':{data:[{spend:'0'}]}});assert.equal(zero.amount,0);assert.equal(adSpendLabel(zero),'THB 0','verified zero remains distinct from missing data');
for(const listing of [new Error('account access failed'),{}, {data:[]}]){const result=await run(listing);assert.equal(result.amount,null);assert.equal(result.status,'unavailable');assert.equal(adSpendLabel(result),'Unavailable');}
const partial=await run({data:[account('a'),account('b')]},{'a/insights':{data:[{spend:'99'}]},'b/insights':new Error('access revoked')});assert.equal(partial.status,'partial');assert.equal(partial.amount,null,'a known subset cannot masquerade as the complete total');assert.equal(partial.accountsRead,1);assert.match(adSpendDescription(partial),/1\/2/);
for(const invalid of [{}, {spend:''},{spend:'NaN'},{spend:'-1'},{spend:null},{spend:'5',account_currency:'USD'}]){const result=await run({data:[account('a')]},{'a/insights':{data:[invalid]}});assert.equal(result.amount,null);}
const mixed=await run({data:[account('a'),account('b','USD')]},{'a/insights':{data:[{spend:'5'}]},'b/insights':{data:[{spend:'10'}]}});assert.equal(mixed.amount,null,'currencies must not be silently combined');assert.match(mixed.warnings.join(' '),/different currencies/);
for(const [listing,rows] of [[{data:[account('a')],paging:{next:'unread-page'}},{data:[]}],[{data:[account('a',null)]},{data:[]}],[{data:[account('a')]},{data:[],paging:{next:'unread-insights'}}]]){const result=await run(listing,{'a/insights':rows});assert.equal(result.amount,null,'pagination and missing currency cannot be presented as zero');}
assert.equal(adSpendLabel(undefined),'Unavailable');assert.match(adSpendDescription(full),/not a campaign budget check/);
const route=fs.readFileSync('app/api/meta/overview/route.ts','utf8'),page=fs.readFileSync('app/page.tsx','utf8');assert.match(route,/readAdSpend/);assert.match(route,/totals,adSpend,platforms/);assert.doesNotMatch(route,/let spend=0/);assert.match(page,/adSpendLabel\(data\?\.adSpend\)/);assert.doesNotMatch(page,/totals\.spend\.toLocaleString/);
for(const id of ['join_tour','marketing_project','fund_outreach','proposal_fund']){const profile=PROFILES.find(p=>p.id===id);assert.doesNotMatch(profile.responsibility+profile.deliverables,/Awaiting your review|To be defined/);assert.match(profile.boundary,/Saved scope and on\/off control govern execution/);}
console.log('PASS verified zero vs missing/partial/mixed-currency spend, pagination and malformed evidence; safe dashboard wiring; scopes never imply activation');
