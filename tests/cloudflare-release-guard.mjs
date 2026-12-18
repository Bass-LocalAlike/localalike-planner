import assert from 'node:assert/strict';
import {commitIn,liveVerdict} from '../scripts/cloudflare-release-guard.mjs';

assert.equal(commitIn('Scoped KPI authentication 084420a'),'084420a');
assert.equal(commitIn('Meta capacity and Worker redirects cd0c7fa'),'cd0c7fa');
assert.equal(commitIn('fix abc1234 then 9f8e7d6c5b4a'),'9f8e7d6c5b4a','the last commit named wins');
assert.equal(commitIn('Released by hand'),'');assert.equal(commitIn(''),'');assert.equal(commitIn(undefined),'');
assert.equal(commitIn('decade 2026 added'),'','short numbers are not commits');

const live={versionId:'5fe2408c-28e1-41aa-aeb7-685705ab2916',message:'Scoped KPI authentication 084420a'};
assert.equal(liveVerdict(live,true,'').ok,true,'production commit is under HEAD');
assert.match(liveVerdict(live,null,'').reason,/not on GitHub/);
assert.match(liveVerdict(live,false,'').reason,/does not contain/);
assert.match(liveVerdict({versionId:'v1',message:''},false,'').reason,/without a commit/);
assert.equal(liveVerdict(live,null,live.versionId).ok,true,'naming the exact live version replaces it');
assert.equal(liveVerdict(live,true,'some-other-version').ok,false,'a stale version id never passes, even when the commit is included');
assert.equal(liveVerdict({versionId:'',message:''},false,'anything').ok,false);
console.log('cloudflare release guard checks passed');
