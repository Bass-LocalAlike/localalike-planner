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
};

export async function getRole(email: string): Promise<SiteRole | null> {
  const normalized = email.trim().toLowerCase();
  if (normalized === OWNER_EMAIL) return "owner";
  if (!env.DB) return null;
  const member = await env.DB.prepare("SELECT role FROM members WHERE email = ?")
    .bind(normalized)
    .first<{ role: SiteRole }>();
  return member?.role ? normalizeRole(member.role) : null;
}

export async function getPermissions(email:string):Promise<PermissionMap|null>{
  const normalized=email.trim().toLowerCase();
  if(normalized===OWNER_EMAIL)return permissionsFor("admin");
  if(!env.DB)return null;
  const member=await env.DB.prepare("SELECT role, permissions_json AS permissionsJson FROM members WHERE email = ?").bind(normalized).first<{role:string;permissionsJson:string|null}>();
  if(!member)return null;
  let overrides:Partial<PermissionMap>|null=null;
  try{overrides=member.permissionsJson?JSON.parse(member.permissionsJson):null}catch{}
  return permissionsFor(member.role,overrides);
}

export async function pageAccess(email:string,key:PageKey){
  const permissions=await getPermissions(email);
  return {permissions,view:canView(permissions,key),edit:canEdit(permissions,key)};
}

export async function listMembers(): Promise<Member[]> {
  const owner: Member = { id: null, email: OWNER_EMAIL, role: "owner", permissions:permissionsFor("admin"), addedBy: OWNER_EMAIL, createdAt: "" };
  if (!env.DB) return [owner];
  const result = await env.DB.prepare("SELECT id, email, role, permissions_json AS permissionsJson, added_by AS addedBy, created_at AS createdAt FROM members ORDER BY email").all<Member&{permissionsJson:string|null}>();
  return [owner,...(result.results??[]).map(member=>{let overrides:Partial<PermissionMap>|null=null;try{overrides=member.permissionsJson?JSON.parse(member.permissionsJson):null}catch{}return {...member,role:normalizeRole(member.role),permissions:permissionsFor(member.role,overrides)}})];
}

export function canManageRoles(role: SiteRole | null) {
  return role === "owner" || role === "admin";
}

export function canEditPlanner(role: SiteRole | null) {
  return role === "owner" || role === "admin" || role === "marketing_head" || role === "marketing_internal";
}
