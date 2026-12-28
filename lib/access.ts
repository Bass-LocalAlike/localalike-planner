import {personalWorkAccess} from './page-permissions';
import {projectScope,scopedPermissions,type ProjectScope} from './project-access-policy';
import { env } from "cloudflare:workers";
import { canEdit, canView, normalizeRole, permissionsFor, type PageKey, type PermissionMap, type RolePreset } from "./page-permissions";

export const OWNER_EMAIL = "bass@localalike.com";
export type SiteRole = "owner"|RolePreset;

export type Member = {
  id: number | null;
  email: string;
  role: SiteRole;
  permissions: PermissionMap;
  addedBy: string;
  createdAt: string;
  projectIds?: ProjectScope; directProjects?:string[]; projectOwners?:string[]; projectFinanceRead?:string[];
};

type MemberRow={role:string;permissionsJson:string|null};
// An in-flight database read belongs to one Worker request.
const reads = new WeakMap<object,Map<string,Promise<MemberRow|null>>>();
function memberCache(){
 const ctx=(Reflect.get(globalThis,Symbol.for('__cloudflare-context__')) as {ctx?:object}|undefined)?.ctx;
 if(!ctx)return;
 if(!reads.has(ctx))reads.set(ctx,new Map());
 return reads.get(ctx);
}
function memberRow(normalized:string):Promise<MemberRow|null>{
 const cache=memberCache(),hit=cache?.get(normalized);
 if(hit)return hit;
 // A person marked Inactive or Resigned in People & Access has no site access, whatever their role (the owner is handled before this).
 const db=env.DB!,plain=()=>db.prepare("SELECT role, permissions_json AS permissionsJson FROM members WHERE email = ?").bind(normalized).first<MemberRow>();
 const row=db.prepare("SELECT m.role, m.permissions_json AS permissionsJson FROM members m WHERE m.email = ? AND NOT EXISTS (SELECT 1 FROM people_profiles p WHERE lower(p.email) = m.email AND json_extract(p.data,'$.status') IN ('Inactive','Resigned'))").bind(normalized).first<MemberRow>()
  .catch((error:unknown)=>/no such table/i.test(String(error))?plain():Promise.reject(error));// databases without People profiles yet
 cache?.set(normalized,row);
 row.catch(()=>cache?.delete(normalized));
 return row;
}
export function forgetMember(email?:string){if(email)memberCache()?.delete(email.trim().toLowerCase());else memberCache()?.clear();}
export async function getRole(email: string): Promise<SiteRole | null> {
  const normalized = email.trim().toLowerCase();
  if (normalized === OWNER_EMAIL) return "owner";
  if (!env.DB) return null;
  const member = await memberRow(normalized);
  if(!member?.role)return null;try{if(projectScope(member.permissionsJson?JSON.parse(member.permissionsJson):null)!==null)return 'custom';}catch{return null;}return normalizeRole(member.role);
}

export async function getPermissions(email:string):Promise<PermissionMap|null>{
  const normalized=email.trim().toLowerCase();
  if(normalized===OWNER_EMAIL)return permissionsFor("owner");
  if(!env.DB)return null;
  const member=await memberRow(normalized);
  if(!member)return null;
  let overrides:Partial<PermissionMap>|null=null;
  try{overrides=member.permissionsJson?JSON.parse(member.permissionsJson):null}catch{return null}
  if(overrides!==null&&(typeof overrides!=='object'||Array.isArray(overrides)))return null;
  const scope=projectScope(overrides);
  const permissions=personalWorkAccess(member.role,scopedPermissions(permissionsFor(member.role,overrides),scope),scope);
  // Navigation only. The work feed checks the authenticated role independently.
  if(scope===null&&member.role==="sales_head"&&canView(permissions,"sales.pipeline")&&"__personalOnly" in permissions)
    return {...permissions,__salesProgramTeam:true} as PermissionMap;
  return permissions;
}

export async function pageAccess(email:string,key:PageKey){
  const permissions=await getPermissions(email);
  return {permissions,view:canView(permissions,key),edit:canEdit(permissions,key)};
}

export async function listMembers(): Promise<Member[]> {
  const owner: Member = { id: null, email: OWNER_EMAIL, role: "owner", permissions:permissionsFor("owner"), addedBy: OWNER_EMAIL, createdAt: "" };
  if (!env.DB) return [owner];
  const result = await env.DB.prepare("SELECT id, email, role, permissions_json AS permissionsJson, added_by AS addedBy, created_at AS createdAt FROM members ORDER BY email").all<Member&{permissionsJson:string|null}>();
  return [owner,...(result.results??[]).map(member=>{let overrides:Partial<PermissionMap>|null=null;try{overrides=member.permissionsJson?JSON.parse(member.permissionsJson):null}catch{}return {...member,role:normalizeRole(member.role),permissions:scopedPermissions(permissionsFor(member.role,overrides),projectScope(overrides as Record<string,unknown>|null)),projectOwners:ownerIds(overrides),projectFinanceRead:financeIds(overrides),directProjects:(overrides as any)?.__directProjects||[],projectIds:projectScope(overrides as Record<string,unknown>|null)}})];
}

export function canManageRoles(role: SiteRole | null) {
  return role === "owner" || role === "admin";
}

/** Admin is the highest level. The protected main account (OWNER_EMAIL) is an Admin nobody can remove or change. */
export async function isAdmin(email: string) {
  return canManageRoles(await getRole(email));
}

export function canEditPlanner(role: SiteRole | null) {
  return role === "owner" || role === "admin" || role === "marketing_head" || role === "marketing_internal";
}

export async function getProjectScope(email:string):Promise<ProjectScope>{
 if(email.trim().toLowerCase()===OWNER_EMAIL)return null;
 if(!env.DB)return [];
 const row=await memberRow(email.trim().toLowerCase());
 if(!row)return [];
 try{return projectScope(row.permissionsJson?JSON.parse(row.permissionsJson):null);}catch{return [];}
}

export async function directProjects(email:string):Promise<string[]>{
 if(!env.DB||email.trim().toLowerCase()===OWNER_EMAIL)return [];
 const row=await memberRow(email.trim().toLowerCase());
 const ids=JSON.parse(row?.permissionsJson||'{}')?.__directProjects;
 const granted=Array.isArray(ids)?ids.filter(id=>typeof id==='string'&&/^PRJ[\w-]+$/.test(id)):[];
 if(!granted.length)return granted;
 // Per-function access can carry an expiry (lib/projects/function-access-store). An expired grant ends everywhere at once.
 let ended:string[]=[];
 try{ended=((await env.DB.prepare('SELECT project_id FROM project_function_access WHERE email=? AND expires_at IS NOT NULL AND expires_at<=?').bind(email.trim().toLowerCase(),new Date().toISOString()).all<{project_id:string}>()).results||[]).map(r=>r.project_id);}catch{/* table not created yet: nothing has expired */}
 return granted.filter(id=>!ended.includes(id));
}

function financeIds(raw:unknown):string[]{
 const ids=(raw as {__projectFinanceRead?:unknown}|null)?.__projectFinanceRead;
 return Array.isArray(ids)?ids.filter(id=>typeof id==='string'&&/^PRJ[\w-]+$/.test(id)):[];
}
export async function canReadProjectFinance(email:string,id:string){
 if(!env.DB||!id)return false;
 const row=await memberRow(email.trim().toLowerCase());
 if(!row?.role||!row.permissionsJson)return false;
 try{
  const raw=JSON.parse(row.permissionsJson);
  return projectScope(raw)?.includes(id)===true&&financeIds(raw).includes(id)
   &&!(await directProjects(email)).includes(id)&&(await pageAccess(email,'marketing.projects')).view;
 }catch{return false;}
}

function ownerIds(raw:unknown):string[]{
 const ids=(raw as {__projectOwners?:unknown}|null)?.__projectOwners;
 return Array.isArray(ids)?ids.filter(id=>typeof id==='string'&&/^PRJ[\w-]+$/.test(id)):[];
}
export async function ownedProjects(email:string){
 const actor=email.trim().toLowerCase();
 if(!actor||actor===OWNER_EMAIL||!env.DB)return [];
 const row=await memberRow(actor);
 if(!row?.permissionsJson)return [];
 try{
  const raw=JSON.parse(row.permissionsJson),scope=projectScope(raw);
  if(!scope?.length||!(await pageAccess(actor,'marketing.projects')).edit)return [];
  const denied=await directProjects(actor);
  return ownerIds(raw).filter(id=>scope.includes(id)&&!denied.includes(id));
 }catch{return []}
}
