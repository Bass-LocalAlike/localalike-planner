import { env } from "cloudflare:workers";

export const OWNER_EMAIL = "bass@localalike.com";
export const ROLES = ["owner", "admin", "editor", "viewer"] as const;
export type SiteRole = (typeof ROLES)[number];

export type Member = {
  id: number | null;
  email: string;
  role: SiteRole;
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
  return member?.role ?? null;
}

export async function listMembers(): Promise<Member[]> {
  const owner: Member = { id: null, email: OWNER_EMAIL, role: "owner", addedBy: OWNER_EMAIL, createdAt: "" };
  if (!env.DB) return [owner];
  const result = await env.DB.prepare("SELECT id, email, role, added_by AS addedBy, created_at AS createdAt FROM members ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'editor' THEN 2 ELSE 3 END, email")
    .all<Member>();
  return [owner, ...(result.results ?? [])];
}

export function canManageRoles(role: SiteRole | null) {
  return role === "owner" || role === "admin";
}

export function canEditPlanner(role: SiteRole | null) {
  return role === "owner" || role === "admin" || role === "editor";
}
