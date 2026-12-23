// Who a new task can go to. Two ways to add a task:
//  1. a person — chosen by department, or by an active project (people who can open that project);
//  2. an AI agent — chosen by department (the same departments as staff; see lib/workforce/supervision).
// Pure helpers only; the route supplies the sources.
//
// Departments are the company's default list and always appear, even with nobody in them yet.
// One person can sit in several departments with a different role in each:
//  - lead: a department head (at most two per department, see head-policy),
//  - member: the department saved on their profile or directory entry,
//  - project: they work on a project that department is responsible for.
import {ACCEPTANCE_DEPARTMENTS} from '../assignments/head-policy';
import {departmentAlias} from './team-policy';
import type {WorkDepartment} from './model';
import type {ProfileId} from '../workforce/model';

export type DepartmentRole='lead'|'member'|'project';
export type AssignPerson={name:string;email:string;role?:DepartmentRole;via?:string;external?:boolean;team?:string};
export type AssignDepartment={id:WorkDepartment;label:string;people:AssignPerson[];agents:ProfileId[]};
/** An active project; department is the one responsible for it (its settings), if set. */
export type AssignProject={id:string;title:string;department?:WorkDepartment};
export type AssignOptions={departments:AssignDepartment[];projects:AssignProject[];canAssignAi:boolean};
/** One person's place in one department. `department` may be written as text ("Central Team"). */
export type Membership={email:string;department:string;role:DepartmentRole;via?:string;team?:string};

const CLOSED=/^(completed?|done|cancell?ed|archived|superseded|closed|ยกเลิก|เสร็จแล้ว|เสร็จสิ้น)$/i;
export const activeProject=(status:string)=>!CLOSED.test(status.trim());
const RANK:Record<DepartmentRole,number>={lead:0,member:1,project:2};
export const ROLE_LABEL:Record<DepartmentRole,string>={lead:'Lead',member:'Member',project:'Project'};

/** Every default department, with the people and AI agents in it. A person appears once per department, with their strongest role there. */
export function groupDepartments(people:AssignPerson[],memberships:Membership[],agents:Partial<Record<ProfileId,string>>):AssignDepartment[]{
 const byEmail=new Map(people.map(p=>[p.email,p]));
 // Defaults first, always listed; then any department added in People & Access that people belong to.
 const custom=[...new Map(memberships.filter(m=>m.department.trim()&&!departmentAlias(m.department)&&!ACCEPTANCE_DEPARTMENTS.some(d=>d.id===m.department)).map(m=>[m.department.trim().toLowerCase(),m.department.trim()])).values()];
 return [...ACCEPTANCE_DEPARTMENTS,...custom.map(name=>({id:name,label:name}))].map(d=>{
  const best=new Map<string,Membership>();
  for(const m of memberships){
   if(departmentAlias(m.department)!==d.id&&m.department.trim().toLowerCase()!==d.id.toLowerCase())continue;
   const email=m.email.trim().toLowerCase(),prev=best.get(email);
   if(byEmail.has(email)&&(!prev||RANK[m.role]<RANK[prev.role]))best.set(email,{...m,email});
  }
  const team=(email:string)=>memberships.find(m=>m.email.trim().toLowerCase()===email&&m.team&&(departmentAlias(m.department)===d.id||m.department.trim().toLowerCase()===d.id.toLowerCase()))?.team;
  const list=[...best.values()].map(m=>({...byEmail.get(m.email)!,role:m.role,...(m.role==='project'&&m.via?{via:m.via}:{}),...(team(m.email)?{team:team(m.email)}:{})}))
   .sort((a,b)=>RANK[a.role]-RANK[b.role]||a.name.localeCompare(b.name));
  return {id:d.id as WorkDepartment,label:d.label,people:list,agents:(Object.keys(agents) as ProfileId[]).filter(p=>agents[p]===d.id)};
 });
}

/** One person per directory name: a name shared by two entries cannot be told apart in Assigned To, so it is left out. */
export function uniqueContacts(contacts:AssignPerson[]):AssignPerson[]{
 const count=new Map<string,number>();for(const c of contacts)count.set(c.name,(count.get(c.name)||0)+1);
 return contacts.filter(c=>c.name&&c.email&&count.get(c.name)===1);
}

/** Directory people plus project-only and external people, who are named by their profile name or, failing that, their email. */
export function withExternal(directory:AssignPerson[],emails:string[],nameOf:(email:string)=>string):AssignPerson[]{
 const known=new Set(directory.map(p=>p.email)),names=new Set(directory.map(p=>p.name)),out=[...directory];
 for(const raw of emails){
  const email=raw.trim().toLowerCase();if(!email||known.has(email))continue;
  known.add(email);const name=nameOf(email).trim();
  out.push({email,name:name&&!names.has(name)?name:email,external:true});if(name)names.add(name);
 }
 return out;
}
