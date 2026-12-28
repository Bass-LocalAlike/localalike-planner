// One person, one record. Pure rules for the People & Access workspace: no storage, no network.
import {PAGE_KEYS,PERMISSION_GROUPS,ROLE_LABELS,ROLE_PERMISSIONS,normalizeRole,type PageKey,type PagePermission,type PermissionMap,type RolePreset} from '../page-permissions';

export const EMPLOYMENT_TYPES=['Full-time','Part-time','Contract','Outsource','Intern'] as const;
export const PERSON_KINDS=['Internal','External'] as const;
export const LANGUAGES=[['th','ไทย'],['en','English']] as const;
export const APPEARANCES=['system','light','dark'] as const;
export const NOTICE_KEYS=[['assigned','Work assigned to me'],['mentions','Mentions and comments'],['approvals','Approvals waiting on me'],['digest','Daily summary']] as const;

/** What the person may change about themselves. */
export const SELF_FIELDS=['displayName','nickname','language','phone','workContact','intro','skills','timezone','appearance','notices'] as const;
/** What only an authorised manager may change. Never writable through the profile form. */
/** Profile details the owner and HR may also correct for someone (the person sets them in My profile). */
export const HR_FIELDS=['displayName','nickname','phone','workContact','intro','skills'] as const;
/** Account status. Inactive and Resigned remove site access (lib/access.ts). */
export const ACCOUNT_STATUSES=['Active','On leave','Inactive','Resigned'] as const;
export const blocksAccess=(status:string)=>status==='Inactive'||status==='Resigned';
export const ORG_FIELDS=['employeeId','department','otherDepartments','team','position','manager','employmentType','kind','status'] as const;

export type Profile={
 id:string;email:string;
 displayName:string;nickname:string;language:string;phone:string;workContact:string;intro:string;skills:string[];timezone:string;appearance:string;notices:Record<string,boolean>;
 employeeId:string;department:string;otherDepartments:string[];team:string;position:string;manager:string;employmentType:string;kind:string;status:string;
 photo:number;updatedAt:string;
};
export type AccessView={
 role:'owner'|RolePreset;granted:boolean;permissions:PermissionMap;
 projectIds:string[]|null;directProjects:string[];projectOwners:string[];
};
export type Person=Profile&{name:string;teamId:string|null;teamStatus:string;access?:AccessView;projects:string[]};
export type OrgUnit={id:string;name:string;parent:string;kind:'department'|'team';sort:number;archived:boolean};

const text=(value:unknown,max:number)=>typeof value==='string'?value.trim().slice(0,max):'';
export const emailOf=(value:unknown)=>String(value||'').trim().toLowerCase();
export function emptyProfile(email:string,id=''):Profile{
 return {id,email:emailOf(email),displayName:'',nickname:'',language:'',phone:'',workContact:'',intro:'',skills:[],timezone:'Asia/Bangkok',appearance:'system',notices:{},employeeId:'',department:'',otherDepartments:[],team:'',position:'',manager:'',employmentType:'',kind:'',status:'',photo:0,updatedAt:''};
}

/** Keeps only the fields the caller is allowed to set. A profile form can never carry a permission or an employment fact. */
export function cleanProfile(input:unknown,mode:'self'|'org'|'hr'):Partial<Profile>{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Profile details required.');
 const raw=input as Record<string,unknown>,allowed=new Set<string>(mode==='self'?SELF_FIELDS:mode==='hr'?HR_FIELDS:ORG_FIELDS),out:Record<string,unknown>={};
 const refused=Object.keys(raw).filter(key=>!allowed.has(key));
 if(refused.length)throw Error(mode==='self'?'Only an administrator can change '+refused.join(', ')+'.':mode==='hr'?'Not a profile field: '+refused.join(', ')+'.':'Not an organization field: '+refused.join(', ')+'.');
 for(const key of Object.keys(raw)){
  const value=raw[key];
  if(key==='skills'){if(!Array.isArray(value)||value.length>20)throw Error('List up to 20 skills.');out.skills=[...new Set(value.map(item=>text(item,40)).filter(Boolean))];}
  else if(key==='notices'){if(!value||typeof value!=='object')throw Error('Check notification settings.');out.notices=Object.fromEntries(NOTICE_KEYS.map(([name])=>[name,(value as Record<string,unknown>)[name]!==false]));}
  else if(key==='language'){const v=text(value,5);if(v&&!LANGUAGES.some(([code])=>code===v))throw Error('Choose Thai or English.');out.language=v;}
  else if(key==='appearance'){const v=text(value,10)||'system';if(!(APPEARANCES as readonly string[]).includes(v))throw Error('Choose an appearance.');out.appearance=v;}
  else if(key==='timezone'){const v=text(value,60)||'Asia/Bangkok';if(!/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(v))throw Error('Choose a time zone.');out.timezone=v;}
  else if(key==='phone'){const v=text(value,30);if(v&&!/^[0-9+()\-\s.]{6,30}$/.test(v))throw Error('Enter a phone number.');out.phone=v;}
  else if(key==='manager'){const v=emailOf(value);if(v&&!/^\S+@\S+\.\S+$/.test(v))throw Error('Choose a reporting manager.');out.manager=v;}
  else if(key==='employmentType'){const v=text(value,20);if(v&&!(EMPLOYMENT_TYPES as readonly string[]).includes(v))throw Error('Choose an employment type.');out.employmentType=v;}
  else if(key==='kind'){const v=text(value,10);if(v&&!(PERSON_KINDS as readonly string[]).includes(v))throw Error('Choose internal or external.');out.kind=v;}
  else if(key==='otherDepartments'){if(!Array.isArray(value)||value.length>10)throw Error('Choose up to 10 other departments.');const seen=new Set<string>();out.otherDepartments=value.map(item=>text(item,60)).filter(item=>item&&!seen.has(item.toLowerCase())&&seen.add(item.toLowerCase()));}
  else if(key==='displayName'){const v=text(value,80);out.displayName=v;}
  else if(key==='status'){const v=text(value,20);if(v&&!(ACCOUNT_STATUSES as readonly string[]).includes(v))throw Error('Choose an account status.');out.status=v;}
  else out[key]=text(value,key==='intro'?600:key==='workContact'?160:80);
 }
 return out as Partial<Profile>;
}

/** A reporting line may never lead back to the person it starts from. */
export function reportingLoop(managerOf:Record<string,string>,person:string,manager:string){
 const start=emailOf(person);let next=emailOf(manager);
 if(!next)return false;
 for(let step=0;step<500;step++){if(next===start)return true;next=emailOf(managerOf[next]);if(!next)return false;}
 return true;
}
export function chain(managerOf:Record<string,string>,person:string){
 const out:string[]=[],seen=new Set([emailOf(person)]);let next=emailOf(managerOf[emailOf(person)]);
 while(next&&!seen.has(next)){out.push(next);seen.add(next);next=emailOf(managerOf[next]);}
 return out;
}

export const LEVEL_LABEL:Record<PagePermission,string>={none:'No access',read:'View',edit:'Edit'};
const PAGE_LABELS=Object.fromEntries(PERMISSION_GROUPS.flatMap(group=>group.pages.map(([key,label])=>[key,label]))) as Record<PageKey,string>;
export const pageLabel=(key:PageKey)=>PAGE_LABELS[key]||key;

export type AccessLevel='owner'|'full'|'role'|'custom'|'projects'|'restricted'|'none';
export function accessLevel(access?:AccessView):AccessLevel{
 if(!access)return 'none';
 if(access.role==='owner')return 'owner';
 if(!access.granted)return 'none';
 if(access.role==='admin')return 'full';
 if(access.projectIds!==null)return 'projects';
 const pages=PAGE_KEYS.filter(key=>access.permissions[key]!=='none').length;
 if(access.directProjects.length&&pages<=1)return 'restricted';
 return access.role==='custom'||overridden(access.role,access.permissions).length?'custom':'role';
}
export const ACCESS_LABEL:Record<AccessLevel,string>={owner:'Full',full:'Full',role:'Role',custom:'Custom',projects:'Selected projects',restricted:'Project editor',none:'No access'};
export function roleName(access?:AccessView){
 if(!access||!access.granted&&access.role!=='owner')return 'No access';
 return access.role==='owner'?ROLE_LABELS.admin:ROLE_LABELS[access.role];
}
/** One line for a table cell: what this person can reach. */
export function accessSummary(access?:AccessView){
 const level=accessLevel(access);
 if(!access||level==='none')return 'No access';
 if(level==='owner'||level==='full')return 'Every page';
 const view=PAGE_KEYS.filter(key=>access.permissions[key]==='read').length,edit=PAGE_KEYS.filter(key=>access.permissions[key]==='edit').length;
 const parts:string[]=[];
 if(level==='projects')parts.push(access.projectIds!.length+' project'+(access.projectIds!.length===1?'':'s')+' · '+LEVEL_LABEL[access.permissions['marketing.projects']]);
 else if(edit||view)parts.push([edit&&edit+' edit',view&&view+' view'].filter(Boolean).join(' · '));
 if(access.directProjects.length)parts.push(access.directProjects.length+' project editing');
 if(access.projectOwners.length)parts.push('Project owner');
 return parts.join(' · ')||'No pages';
}

/** Pages where the saved level differs from the role's own level. */
export function overridden(role:string,permissions:Partial<PermissionMap>):PageKey[]{
 if(role==='owner')return [];
 const preset=ROLE_PERMISSIONS[normalizeRole(role)];
 return PAGE_KEYS.filter(key=>(permissions[key]||'none')!==preset[key]);
}

export type AccessDraft={enabled:boolean;role:RolePreset;permissions:PermissionMap;projectIds:string[]|null};
export function draftOf(access?:AccessView):AccessDraft{
 const role=access&&access.role!=='owner'?access.role:'custom';
 return {enabled:!!access?.granted,role,permissions:{...(access?.granted?access.permissions:ROLE_PERMISSIONS[role])},projectIds:access?.projectIds??null};
}
/** What the person will actually get: a project scope hides every page except Projects & Campaigns. */
export function effective(draft:AccessDraft):PermissionMap{
 if(!draft.enabled)return Object.fromEntries(PAGE_KEYS.map(key=>[key,'none'])) as PermissionMap;
 if(draft.projectIds===null)return draft.permissions;
 return Object.fromEntries(PAGE_KEYS.map(key=>[key,key==='marketing.projects'?draft.permissions[key]:'none'])) as PermissionMap;
}
export type Change={label:string;before:string;after:string;more?:boolean};
/** Before and after, in words, for the review step and the audit history. */
export function accessChanges(before:AccessDraft,after:AccessDraft,projectName:(id:string)=>string=id=>id):Change[]{
 const out:Change[]=[];
 if(before.enabled!==after.enabled)out.push({label:'Sign-in',before:before.enabled?'Allowed':'Not allowed',after:after.enabled?'Allowed':'Not allowed',more:after.enabled});
 if(!after.enabled)return out;
 if(before.role!==after.role)out.push({label:'Company role',before:before.enabled?ROLE_LABELS[before.role]:'None',after:ROLE_LABELS[after.role]});
 const scope=(ids:string[]|null)=>ids===null?'All projects the pages allow':ids.length?ids.map(projectName).join(', '):'No project';
 if(JSON.stringify(before.projectIds)!==JSON.stringify(after.projectIds))out.push({label:'Project scope',before:scope(before.projectIds),after:scope(after.projectIds),more:after.projectIds===null&&before.projectIds!==null});
 const was=effective(before),now=effective(after),rank={none:0,read:1,edit:2};
 for(const key of PAGE_KEYS)if(was[key]!==now[key])out.push({label:pageLabel(key),before:LEVEL_LABEL[was[key]],after:LEVEL_LABEL[now[key]],more:rank[now[key]]>rank[was[key]]});
 return out;
}

/** Plain explanations of access that will not behave the way the table suggests. */
export function accessNotes(draft:AccessDraft,direct:string[]):string[]{
 const notes:string[]=[];
 if(!draft.enabled)return notes;
 if(draft.projectIds!==null)notes.push('Selected projects only: every page except Projects & Campaigns is hidden, whatever the page list says.');
 if(direct.length)notes.push('This person edits '+direct.join(', ')+' as a restricted project editor: no KPIs, budgets or finance there. Project, finance and access pages cannot be granted until that editing is removed.');
 const p=effective(draft);
 if((draft.role==='sales_head'||draft.role==='sales_staff')&&p['website.bookings']!==p['sales.pipeline']&&p['sales.pipeline']!=='edit')notes.push('Website bookings can never exceed Sales Pipeline for a sales role.');
 if(p['settings.roles']==='edit'&&draft.role!=='admin')notes.push('Roles & access set to Edit lets this person change other people\'s access, but not grant more than they hold themselves.');
 if(p['ugc.finance']!=='none'&&p['marketing.ugc']==='none')notes.push('UGC financial details has no effect without UGC Management.');
 return notes;
}

export type Actor={email:string;role:string|null;permissions:Partial<PermissionMap>|null};
/** Role names that carry authority beyond their page list (approving, merging, team-wide views). Only an Admin hands these out. */
export const isHeadRole=(role:string|null|undefined)=>/_head$/.test(String(role||''));
/**
 * The server's answer to "may this person save this access?". Returns the reason it is refused, or ''.
 * The main Admin account is fixed; nobody edits their own access; only an Admin hands out Admin, a head role or access management;
 * nobody grants a page level above their own.
 */
export function accessRefusal(actor:Actor,owner:string,target:{email:string;role?:string|null},next:AccessDraft|null):string{
 const me=emailOf(actor.email),them=emailOf(target.email),admin=actor.role==='owner'||actor.role==='admin';
 if(them===emailOf(owner))return 'The main Admin account cannot be changed.';
 if(them===me)return 'You cannot change your own access. Ask another administrator.';
 if(!admin&&target.role==='admin')return 'Only an Admin can change an Admin.';
 if(!next||!next.enabled||admin)return '';
 if(next.role==='admin')return 'Only an Admin can grant Admin.';
 // A head role name is authority in itself. A person who already holds it keeps it while their pages are edited.
 if(isHeadRole(next.role)&&target.role!==next.role)return 'Only an Admin can assign a head role.';
 const wanted=effective(next),rank={none:0,read:1,edit:2};
 if(wanted['settings.roles']!=='none')return 'Only an Admin can grant access management.';
 const above=PAGE_KEYS.filter(key=>rank[wanted[key]]>rank[(actor.permissions?.[key] as PagePermission)||'none']);
 return above.length?'You cannot grant more than your own access: '+above.slice(0,4).map(pageLabel).join(', ')+(above.length>4?' and '+(above.length-4)+' more':'')+'.':'';
}

/** The departments Planner already routes work to (lib/assignments/head-policy.ts), used once to start the editable structure. */
export const DEFAULT_DEPARTMENTS=['C-Levels','Marketing','Central Team','Sales','Operations','Project Teams','Finance','Local Aroi','Local Alot'] as const;
export const unassigned='Unassigned';
const fold=(value:string)=>value.trim().toLowerCase();
/** Every department a person belongs to: their main one first, then the others. */
export function departmentsOf(person:Pick<Profile,'department'>&{otherDepartments?:string[]}):string[]{
 const out:string[]=[],seen=new Set<string>();
 for(const raw of [person.department,...(person.otherDepartments||[])]){const name=String(raw||'').trim();if(name&&!seen.has(fold(name))){seen.add(fold(name));out.push(name);}}
 return out;
}
/** Department list a workspace shows: the saved units, the company's default departments (listed even with nobody in them, unless archived), plus any department a person already carries. */
export function departmentNames(units:OrgUnit[],people:Array<Pick<Profile,'department'>&{otherDepartments?:string[]}>){
 const live=units.filter(unit=>unit.kind==='department'&&!unit.archived).sort((a,b)=>a.sort-b.sort||a.name.localeCompare(b.name));
 const saved=live.map(unit=>unit.name),seen=new Set(saved.map(fold)),archived=new Set(units.filter(unit=>unit.kind==='department'&&unit.archived).map(unit=>fold(unit.name)));
 for(const name of DEFAULT_DEPARTMENTS)if(!seen.has(fold(name))&&!archived.has(fold(name))){seen.add(fold(name));saved.push(name);}
 for(const person of people)for(const name of departmentsOf(person))if(!seen.has(fold(name))){seen.add(fold(name));saved.push(name);}
 return saved;
}

export const GROUPINGS=[['department','Department'],['team','Team'],['position','Position'],['manager','Reporting manager'],['employmentType','Employment type'],['kind','Internal or external'],['project','Project'],['access','Access role']] as const;
export type Grouping=(typeof GROUPINGS)[number][0];
export function groupValues(person:Person,by:Grouping,nameOf:(email:string)=>string):string[]{
 if(by==='project')return person.projects.length?person.projects:['No project'];
 if(by==='access')return [roleName(person.access)];
 if(by==='manager')return [person.manager?nameOf(person.manager):'No manager set'];
 if(by==='department'){const list=departmentsOf(person);return list.length?list:[unassigned];}
 return [String(person[by]||'').trim()||unassigned];
}
export function groupPeople(people:Person[],by:Grouping,nameOf:(email:string)=>string){
 const groups=new Map<string,Person[]>();
 for(const person of people)for(const value of groupValues(person,by,nameOf)){if(!groups.has(value))groups.set(value,[]);groups.get(value)!.push(person);}
 return [...groups.entries()].map(([name,members])=>({name,members})).sort((a,b)=>Number(/^(Unassigned|No )/.test(a.name))-Number(/^(Unassigned|No )/.test(b.name))||a.name.localeCompare(b.name));
}

export type Filters={q:string;department:string;role:string;status:string;project:string;level:string;kind:string};
export const noFilters:Filters={q:'',department:'',role:'',status:'',project:'',level:'',kind:''};
export function personStatus(person:Person){return person.status||person.teamStatus||'Active';}
export function matches(person:Person,q:string){
 const needle=q.trim().toLowerCase();
 return !needle||[person.name,person.displayName,person.nickname,person.email,person.position,...departmentsOf(person),person.team].some(value=>String(value||'').toLowerCase().includes(needle));
}
export function filterPeople(people:Person[],f:Filters){
 return people.filter(person=>matches(person,f.q)
  &&(!f.department||(f.department===unassigned?!departmentsOf(person).length:departmentsOf(person).includes(f.department)))
  &&(!f.role||roleName(person.access)===f.role)
  &&(!f.status||personStatus(person)===f.status)
  &&(!f.project||person.projects.includes(f.project))
  &&(!f.level||accessLevel(person.access)===f.level)
  &&(!f.kind||(person.kind||'Internal')===f.kind));
}
export function initials(name:string,email=''){
 const words=(name||'').trim().split(/\s+/).filter(Boolean);
 const letters=words.length>1?[...words[0]][0]+[...words[words.length-1]][0]:words.length?[...words[0]].slice(0,2).join(''):email.slice(0,2);
 return (letters||'?').toUpperCase();
}
export const shownName=(person:Pick<Person,'displayName'|'name'|'email'>)=>person.displayName||person.name||person.email;
