import assert from 'node:assert/strict';
import {matchTeamAccess} from '../lib/team-directory.ts';
import {permissionsFor} from '../lib/page-permissions.ts';
const grant={id:1,email:'one@example.test',role:'custom',permissions:permissionsFor('custom',{'marketing.tasks':'edit'}),addedBy:'owner@example.test',createdAt:''};
const team=[{id:'TEST-M1',row:2,name:'One',email:'ONE@example.test',status:'Active'},{id:'TEST-M2',row:3,name:'Two',email:'two@example.test',status:'Inactive'},{id:'TEST-M3',row:4,name:'Agency',email:'',status:'Active'}];
const joined=matchTeamAccess(team,[grant]);assert.equal(joined.length,3);const one=joined.find(p=>p.teamId==='TEST-M1');assert.equal(one.email,'one@example.test');assert.deepEqual(one.permissions,grant.permissions);assert.equal(one.accessGranted,true);const two=joined.find(p=>p.teamId==='TEST-M2');assert.equal(two.accessGranted,false);assert.ok(Object.values(two.permissions).every(p=>p==='none'));assert.equal(two.teamStatus,'Inactive');assert.equal(joined.find(p=>!p.email).accessGranted,false);
assert.throws(()=>matchTeamAccess([...team,{...team[0],id:'TEST-M4'}],[grant]),/Duplicate team email/);
const missing=matchTeamAccess([], [grant]);assert.equal(missing[0].teamId,null);assert.equal(missing[0].name,grant.email);assert.deepEqual(missing[0].permissions,grant.permissions);
console.log('PASS shared team/access identities, normalized email, preserved grants, no automatic access, missing profiles and duplicate rejection');
