// Who a new task can go to. Two ways to add a task:
//  1. a person — chosen by department, or by an active project (people who can open that project);
//  2. an AI agent — chosen by department (the same departments as staff; see lib/workforce/supervision).
// Pure helpers only; the route supplies the sources.
import {ACCEPTANCE_DEPARTMENTS} from '../assignments/head-policy';
import {departmentAlias} from './team-policy';
import type {WorkDepartment} from './model';
import type {ProfileId} from '../workforce/model';

export type AssignPerson={name:string;email:string};
export type AssignDepartment={id:WorkDepartment;label:string;people:AssignPerson[];agents:ProfileId[]};
export type AssignProject={id:string;title:string};
export type AssignOptions={departments:AssignDepartment[];projects:AssignProject[];canAssignAi:boolean};

const CLOSED=/^(completed?|done|cancell?ed|archived|superseded|closed|ยกเลิก|เสร็จแล้ว|เสร็จสิ้น)$/i;
export const activeProject=(status:string)=>!CLOSED.test(status.trim());

/** Group people into departments. A person's saved profile department wins over the Employee Directory entry. */
export function groupDepartments(contacts:AssignPerson[],departmentOf:(email:string)=>string,agents:Partial<Record<ProfileId,string>>):AssignDepartment[]{
 return ACCEPTANCE_DEPARTMENTS.map(d=>({id:d.id as WorkDepartment,label:d.label,
  people:contacts.filter(c=>departmentAlias(departmentOf(c.email))===d.id).sort((a,b)=>a.name.localeCompare(b.name)),
  agents:(Object.keys(agents) as ProfileId[]).filter(p=>agents[p]===d.id)}));
}

/** One person per directory name: a name shared by two entries cannot be told apart in Assigned To, so it is left out. */
export function uniqueContacts(contacts:AssignPerson[]):AssignPerson[]{
 const count=new Map<string,number>();for(const c of contacts)count.set(c.name,(count.get(c.name)||0)+1);
 return contacts.filter(c=>c.name&&c.email&&count.get(c.name)===1);
}
