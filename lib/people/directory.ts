// Assembles the one directory every People & Access view reads: Team Directory identity + site access + profile.
import {getPermissions,getRole,listMembers,canManageRoles,OWNER_EMAIL,type Member,type SiteRole} from '../access';
import {canEdit,canView,type PermissionMap} from '../page-permissions';
import {callStudio} from '../studio/server';
import {matchTeamAccess,type TeamIdentity} from '../team-directory';
import {emailOf,emptyProfile,type AccessView,type Person} from './model';
import {allProfiles,ensureProfiles,orgUnits,PeopleError} from './store';

export type Caps={email:string;role:SiteRole;permissions:PermissionMap;see:boolean;access:boolean;org:boolean;admin:boolean};
/** What the signed-in person may do here. Managing access and managing the organization are separate rights. */
export async function peopleCaps(email:string):Promise<Caps>{
 const role=await getRole(email),permissions=await getPermissions(email);
 if(!role||!permissions)throw new PeopleError('Access not assigned.',403);
 return {email:emailOf(email),role,permissions,
  see:canView(permissions,'marketing.team')||canView(permissions,'people.directory')||canView(permissions,'settings.roles'),
  access:canEdit(permissions,'settings.roles'),org:canEdit(permissions,'people.directory'),admin:canManageRoles(role)};
}
export function accessView(member:Member&{accessGranted?:boolean}):AccessView{
 return {role:member.role,granted:member.role==='owner'||member.accessGranted!==false,permissions:member.permissions,projectIds:member.projectIds??null,directProjects:member.directProjects||[],projectOwners:member.projectOwners||[]};
}
type Legacy={fields:{email?:string;department?:string;role?:string;phone?:string}};
/** Everyone the caller may see, with private fields removed for callers who do not manage them. */
export async function directory(caps:Caps){
 const [source,members,units]=await Promise.all([callStudio({action:'v4.teamDirectory'}) as unknown as Promise<{people:TeamIdentity[]}>,listMembers(),orgUnits()]);
 const matched=matchTeamAccess(source.people,members);
 await ensureProfiles(matched.map(member=>member.email),caps.email);
 const profiles=await allProfiles();
 // The Employee Directory keeps working; where a profile has no department or title yet, its entry fills the gap.
 let legacy:Legacy[]=[];
 try{legacy=await (await import('../company/store')).companyRecords('directory') as unknown as Legacy[];}catch{}
 const fallback=new Map(legacy.filter(row=>row.fields?.email).map(row=>[emailOf(row.fields.email),row.fields]));
 const people:Person[]=matched.map(member=>{
  // Someone listed without a work email keeps their organization details under their directory ID.
  const email=emailOf(member.email),key=email||(member.teamId?'team:'+member.teamId:''),profile=profiles.get(key)||emptyProfile(email),old=fallback.get(email),access=accessView(member),self=email===caps.email;
  const person:Person={...profile,department:profile.department||old?.department||'',position:profile.position||old?.role||'',phone:profile.phone||old?.phone||'',
   name:email===OWNER_EMAIL&&member.name===member.email?'Main Admin':member.name,teamId:member.teamId,teamStatus:member.teamStatus,
   projects:[...new Set([...(access.projectIds||[]),...access.directProjects,...access.projectOwners])],access};
  if(!caps.access&&!self)delete person.access;
  if(!caps.access&&!self)person.projects=[];
  if(!caps.org&&!caps.access&&!self){person.phone='';person.employeeId='';person.employmentType='';person.notices={};person.timezone='';person.appearance='';person.language='';}
  return person;
 });
 return {people,units};
}
