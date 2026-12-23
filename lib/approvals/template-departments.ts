// Which department templates someone may use and save.
// Use: members of the department (directory or profile affiliation, team membership) and its heads.
// Save or delete: that department's configured heads, and administrators for any department.
// Accounts limited to selected projects never get department templates.
import {getProjectScope} from '../access';
import {ACCEPTANCE_DEPARTMENTS} from '../assignments/head-policy';
import {departmentAlias,directoryDepartment} from '../work/team-policy';
import type {WorkDepartment} from '../work/model';

export type TemplateDepartments={member:WorkDepartment[];manage:WorkDepartment[]};
const ALL=ACCEPTANCE_DEPARTMENTS.map(d=>d.id as WorkDepartment);

/** Pure rule, tested: admins manage every department; heads manage theirs; managing implies using. */
export function resolveTemplateDepartments(input:{admin:boolean;scoped:boolean;heads:WorkDepartment[];affiliations:Array<WorkDepartment|undefined>}):TemplateDepartments{
 if(input.scoped)return {member:[],manage:[]};
 const manage=input.admin?ALL:[...new Set(input.heads.filter(d=>ALL.includes(d)))];
 const member=[...new Set([...input.affiliations.filter((d):d is WorkDepartment=>!!d&&ALL.includes(d)),...manage])];
 return {member,manage};
}

export async function templateDepartments(email:string,admin:boolean):Promise<TemplateDepartments>{
 const me=email.trim().toLowerCase();
 if(await getProjectScope(me)!==null)return resolveTemplateDepartments({admin:false,scoped:true,heads:[],affiliations:[]});
 const [{listHeadPolicies},{companyRecords},{allProfiles},{teamDepartmentsFor}]=await Promise.all([import('../assignments/head-store'),import('../company/store'),import('../people/store'),import('../work/team')]);
 const [heads,people,profiles,team]=await Promise.all([listHeadPolicies().catch(()=>[]),companyRecords('directory').catch(()=>[]),allProfiles().catch(()=>new Map()),teamDepartmentsFor(me).catch(()=>[])]);
 return resolveTemplateDepartments({admin,scoped:false,
  heads:heads.filter(h=>h.email===me&&h.effective).flatMap(h=>h.departments as WorkDepartment[]),
  affiliations:[directoryDepartment(me,people as unknown as Array<{status:string;fields:Record<string,string>}>),departmentAlias((profiles as Map<string,{department?:string}>).get(me)?.department),...((profiles as Map<string,{otherDepartments?:string[]}>).get(me)?.otherDepartments||[]).map(departmentAlias),...team]});
}
