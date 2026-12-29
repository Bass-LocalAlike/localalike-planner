import assert from 'node:assert/strict';
import {PROFILES,SPECIALISTS} from '../lib/workforce/model.ts';
import {agentEnabled,agentStates} from '../lib/workforce/controls.ts';
import {ROLE_BRIEFS} from '../lib/workforce/briefs.ts';
import {AGENT_IDENTITIES} from '../app/workforce/agent-identity.ts';
import {DEFAULT_LAYOUT} from '../app/workforce/office-layout-model.ts';
assert.equal(new Set(PROFILES.map(p=>p.id)).size,18);
assert.equal(new Set(PROFILES.map(p=>AGENT_IDENTITIES[p.id].name)).size,18);
assert.equal(Object.keys(DEFAULT_LAYOUT.stations).length,9);
assert.equal(agentEnabled('coordinator'),true);
assert.equal(agentEnabled('ads'),false);
for(const {id,boundary} of SPECIALISTS){
 assert.ok(ROLE_BRIEFS[id].brief.includes(boundary));
 assert.equal(agentStates()[id],false);
 const config={status:'active',owner:'owner',backup:'backup',escalateTo:'owner',responsibility:'review',allowedActions:'draft',approvalRequirements:'human'};
 const enabled=(change,on=true)=>agentEnabled(id,{agentControls:{[id]:on},supervision:{[id]:{...config,...change}}});
 assert.equal(enabled({}),true);
 assert.equal(enabled({},false),false);
 for(const change of [{status:'paused'},{status:'setup-incomplete'},{backup:'owner'},...Object.keys(config).map(k=>({[k]:''}))])assert.equal(enabled(change),false);
}
console.log('PASS specialist identities, briefs, legacy desks, disabled defaults and supervision gates');
