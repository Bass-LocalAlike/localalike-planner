import assert from 'node:assert/strict';
import {personalWorkAccess} from '../lib/page-permissions.ts';
const p={overview:'read','marketing.tasks':'edit','workspace.tasks':'none','workspace.approvals':'none'};
for(const role of ['admin','custom','marketing_outsource','unknown','constructor']) assert.equal(personalWorkAccess(role,p,null),p);
for(const scope of [[],['project']]) assert.equal(personalWorkAccess('marketing_internal',p,scope),p);
for(const [role,key] of [['marketing_internal','marketing.tasks'],['marketing_head','marketing.tasks'],['sales_staff','sales.pipeline'],['sales_head','sales.pipeline'],['project_staff','project.operation'],['project_head','project.operation']]){
 for(const mode of ['read','edit','none']){
  const before={...p,'marketing.tasks':'none',[key]:mode};
  const after=personalWorkAccess(role,before,null);
  assert.deepEqual(after,mode==='none'?before:{...before,'workspace.tasks':mode,__personalOnly:true});
  for(const restricted of [{...before,overview:'none'},{...before,'workspace.tasks':'read'}])assert.equal(personalWorkAccess(role,restricted,null),restricted);
 }
}
console.log('PASS staff, read only, restricted scope, role and approval boundaries');
