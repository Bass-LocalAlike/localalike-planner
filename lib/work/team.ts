import {getPermissions,getRole,getProjectScope} from '@/lib/access';
import {companyRecords} from '@/lib/company/store';
import {resolveTeamDepartments} from './team-policy';
export async function teamDepartmentsFor(email:string){
 // Selected-project-only accounts must never gain department-wide visibility.
 if(await getProjectScope(email)!==null)return [];
 const grants=await getPermissions(email);if(!grants||'__personalOnly' in grants)return [];
 const [role,people]=await Promise.all([getRole(email),companyRecords('directory')]);
 if(people.length>=1000)throw Error('Team directory needs a narrower membership lookup.');
 const departments=resolveTeamDepartments(email,role,people);const configured=await (await import('@/lib/assignments/head-store')).listHeadPolicies().catch(()=>[]);return [...new Set([...departments,...configured.filter(head=>head.email===email.trim().toLowerCase()&&head.effective).flatMap(head=>head.departments)])];
}
