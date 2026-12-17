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
  projectIds?: ProjectScope; directProjects?:string[];
};

type MemberRow={role:string;permissionsJson:string|null};
// Every request checks the same member row two or three times (sign-in, role, page access), and each
// check is a network round trip to the database. Share one lookup for a few seconds instead.
// A removed or changed member is therefore honoured within MEMBER_TTL_MS; the Roles page clears it at once.
const MEMBER_TTL_MS=5000,memberLookups=new Map<string,{at:number;row:Promise<MemberRow|null>}>();
function memberRow(normalized:string):Promise<MemberRow|null>{
  const now=Date.now(),hit=memberLookups.get(normalized);
  if(hit&&now-hit.at<MEMBER_TTL_MS)return hit.row;
  const row=env.DB!.prepare("SELECT role, permissions_json AS permissionsJson FROM members WHERE email = ?").bind(normalized).first<MemberRow>();
  memberLookups.set(normalized,{at:now,row});
  row.catch(()=>{if(memberLookups.get(normalized)?.row===row)memberLookups.delete(normalized);});
  if(memberLookups.size>500)for(const [key,value] of memberLookups)if(now-value.at>=MEMBER_TTL_MS)memberLookups.delete(key);
  return row;
}
/** Call after writing a member so the next check reads the saved value. */
export function forgetMember(email?:string){if(email)memberLookups.delete(email.trim().toLowerCase());else memberLookups.clear();}

export async function getRole(email: string): Promise<SiteRole | null> {
  const normalized = email.trim().toLowerCase();
  if (normalized === OWNER_EMAIL) return "owner";
  if (!env.DB) return null;
  const member = await memberRow(normalized);
  if(!member?.role)return null;try{if(projectScope(member.permissionsJson?JSON.parse(member.permissionsJson):null)!==null)return 'custom';}catch{return 'custom';}return normalizeRole(member.role);
}

export async function getPermissions(email:string):Promise<PermissionMap|null>{
  const normalized=email.trim().toLowerCase();
  if(normalized===OWNER_EMAIL)return permissionsFor("admin");
  if(!env.DB)return null;
  const member=await memberRow(normalized);
  if(!member)return null;
  let overrides:Partial<PermissionMap>|null=null;
  try{overrides=member.permissionsJson?JSON.parse(member.permissionsJson):null}catch{}
  return scopedPermissions(permissionsFor(member.role,overrides),projectScope(overrides as Record<string,unknown>|null));
}

export async function pageAccess(email:string,key:PageKey){
  const permissions=await getPermissions(email);
  return {permissions,view:canView(permissions,key),edit:canEdit(permissions,key)};
}

export async function listMembers(): Promise<Member[]> {
  const owner: Member = { id: null, email: OWNER_EMAIL, role: "owner", permissions:permissionsFor("admin"), addedBy: OWNER_EMAIL, createdAt: "" };
  if (!env.DB) return [owner];
  const result = await env.DB.prepare("SELECT id, email, role, permissions_json AS permissionsJson, added_by AS addedBy, created_at AS createdAt FROM members ORDER BY email").all<Member&{permissionsJson:string|null}>();
  return [owner,...(result.results??[]).map(member=>{let overrides:Partial<PermissionMap>|null=null;try{overrides=member.permissionsJson?JSON.parse(member.permissionsJson):null}catch{}return {...member,role:normalizeRole(member.role),permissions:scopedPermissions(permissionsFor(member.role,overrides),projectScope(overrides as Record<string,unknown>|null)),directProjects:(overrides as any)?.__directProjects||[],projectIds:projectScope(overrides as Record<string,unknown>|null)}})];
}

export function canManageRoles(role: SiteRole | null) {
  return role === "owner" || role === "admin";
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
 return Array.isArray(ids)?ids.filter(id=>typeof id==='string'&&/^PRJ[\w-]+$/.test(id)):[];
}
