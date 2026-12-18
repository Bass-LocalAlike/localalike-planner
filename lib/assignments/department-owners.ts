import {personalWorkAccess} from '../page-permissions';
import {listMembers} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {companyRecords} from '@/lib/company/store';
import {resolveTeamDepartments,directoryDepartment} from '@/lib/work/team-policy';
import type {Department} from './model';
/** Eligibility to be explicitly assigned work is not receiving/acceptance authority. */
export async function departmentOwners(departments:Department[],heads:Array<{email:string;name?:string;departments:Department[];effective:boolean}>){
 if(!departments.length)return {};
 const [members,directory,employees]=await Promise.all([listMembers(),callStudio({action:'v4.teamDirectory'}) as unknown as Promise<{people:Array<{name:string;email:string;status:string}>}>,companyRecords('directory')]);
 const result:Partial<Record<Department,Array<{email:string;name:string}>>>=Object.fromEntries(departments.map(d=>[d,heads.filter(h=>h.effective&&h.departments.includes(d)).map(h=>({email:h.email,name:h.name||h.email}))]));
 for(const member of members){const email=member.email.trim().toLowerCase(),people=directory.people.filter(p=>p.email.trim().toLowerCase()===email);if(people.length!==1||people[0].status.trim().toLowerCase()!=='active'||member.projectIds!==undefined&&member.projectIds!==null||personalWorkAccess(member.role,member.permissions,member.projectIds??null)['workspace.tasks']!=='edit')continue;
  const own=[...resolveTeamDepartments(email,member.role,employees),...(member.role==='custom'&&directoryDepartment(email,employees)?[directoryDepartment(email,employees)!]:[])],configured=heads.filter(h=>h.email===email&&h.effective).flatMap(h=>h.departments);
  for(const d of departments)if((own.includes(d)||configured.includes(d))&&!result[d]?.some(p=>p.email===email))(result[d]??=[]).push({email,name:people[0].name||email});
 }
 return result;
}
