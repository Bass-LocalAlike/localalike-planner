import "server-only";
import { env } from "cloudflare:workers";
import { oncePerDatabase } from "@/lib/once-per-database";
import { forgetMember, OWNER_EMAIL } from "@/lib/access";
import { permissionsFor } from "@/lib/page-permissions";
import { conflictingEditorRights } from "@/lib/project-access-policy";
import {
  cleanAuthority, cleanDuration, clamp, describeChange, effectiveExpiry, expired, LEGACY_PRESET, NO_ACCESS, NO_AUTHORITY, PRESETS, presetFor,
  type Authority, type Duration, type Levels, type PresetId,
} from "./function-access";

type Db = NonNullable<typeof env.DB>;
export type Grant = {
  levels: Levels; authority: Authority; preset: PresetId; duration: Duration;
  /** The instant access stops (fixed date or project end), null for none. */
  expiresAt: string | null; expired: boolean; source: "access" | "legacy";
};
type Row = { project_id: string; email: string; levels_json: string; authority_json: string | null; duration: string | null; expires_at: string | null; revision: number; updated_by: string; updated_at: string };

function database(): Db {
  if (!env.DB) throw Error("Project access storage is unavailable.");
  return env.DB;
}
export function ensureFunctionAccess(db: Db = database()) {
  return oncePerDatabase(db, "project_function_access_v2", () =>
    db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS project_function_access (project_id TEXT NOT NULL, email TEXT NOT NULL, levels_json TEXT NOT NULL, authority_json TEXT, duration TEXT, expires_at TEXT, revision INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(project_id,email))"),
      db.prepare("CREATE INDEX IF NOT EXISTS project_function_access_email ON project_function_access(email)"),
      db.prepare("CREATE TABLE IF NOT EXISTS project_function_access_log (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL, email TEXT NOT NULL, actor TEXT NOT NULL, summary TEXT NOT NULL, before_json TEXT, after_json TEXT, at TEXT NOT NULL)"),
      db.prepare("CREATE INDEX IF NOT EXISTS project_function_access_log_project ON project_function_access_log(project_id,id)"),
    ]),
  );
}
const lower = (email: string) => email.trim().toLowerCase();
function parseLevels(raw: string) {
  try { return clamp(JSON.parse(raw) as Record<string, unknown>); } catch { return NO_ACCESS; }
}
function parseAuthority(raw: string | null) {
  try { return cleanAuthority(raw ? JSON.parse(raw) : null); } catch { return NO_AUTHORITY; }
}
async function memberJson(db: Db, email: string) {
  const row = await db.prepare("SELECT role, permissions_json AS raw FROM members WHERE email=?").bind(email).first<{ role: string; raw: string | null }>();
  if (!row) return null;
  try { return { role: row.role, raw: row.raw, data: (JSON.parse(row.raw || "{}") || {}) as Record<string, unknown> }; } catch { return { role: row.role, raw: row.raw, data: {} as Record<string, unknown> }; }
}
const ids = (value: unknown) => (Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && /^PRJ[\w-]+$/.test(id)) : []);

// Project end dates for "Until project ends". Read on demand; kept a minute per isolate so a changed
// end date is honoured promptly without a read on every request.
let ends: { at: number; map: Map<string, { end: string; name: string }> } | null = null;
async function projectIndex() {
  if (!ends || Date.now() - ends.at > 60_000) {
    const { callStudio } = await import("@/lib/studio/server");
    const data = (await callStudio({ action: "v4.studio", sheets: ["Project"] })) as unknown as { tables?: { Project?: { schema: { headers: string[] }; rows: Array<{ id: string; values: string[] }> } } };
    const t = data.tables?.Project, e = t?.schema.headers.indexOf("End Date") ?? -1, n = t?.schema.headers.indexOf("Project Name") ?? -1;
    ends = { at: Date.now(), map: new Map((t?.rows || []).map((r) => [r.id, { end: e >= 0 ? String(r.values[e] || "") : "", name: n >= 0 ? String(r.values[n] || "") : "" }])) };
  }
  return ends.map;
}
export async function projectEndDate(projectId: string): Promise<string | null> {
  try { return (await projectIndex()).get(projectId)?.end || null; }
  // Unknown end date: never expire access because of a failed read.
  catch { return null; }
}
/** Names of the given projects only (a person never learns names of projects they cannot open). */
export async function projectNames(projectIds: string[]): Promise<Record<string, string>> {
  try { const map = await projectIndex(); return Object.fromEntries(projectIds.map((id) => [id, map.get(id)?.name || id])); }
  catch { return {}; }
}
export function forgetProjectEnds() { ends = null; }

async function resolve(row: Pick<Row, "levels_json" | "authority_json" | "duration" | "expires_at" | "project_id">): Promise<Grant> {
  const levels = parseLevels(row.levels_json), authority = parseAuthority(row.authority_json);
  const duration = cleanDuration(row.duration, row.expires_at);
  const expiresAt = effectiveExpiry(duration, row.expires_at, duration === "project" ? await projectEndDate(row.project_id) : null);
  const gone = expired(expiresAt);
  return { levels: gone ? NO_ACCESS : levels, authority: gone ? NO_AUTHORITY : authority, preset: presetFor(levels, authority), duration, expiresAt, expired: gone, source: "access" };
}
const legacy = (): Grant => ({ levels: PRESETS[LEGACY_PRESET].levels, authority: NO_AUTHORITY, preset: LEGACY_PRESET, duration: "none", expiresAt: null, expired: false, source: "legacy" });

/** Projects whose access has ended (fixed date passed or the project ended). They stop working everywhere at once. */
export async function expiredProjects(email: string): Promise<string[]> {
  if (!env.DB) return [];
  const db = database();
  await ensureFunctionAccess(db);
  const rows = (await db.prepare("SELECT project_id, levels_json, authority_json, duration, expires_at FROM project_function_access WHERE email=? AND (expires_at IS NOT NULL OR duration='project')").bind(lower(email)).all<Row>()).results || [];
  const out: string[] = [];
  for (const r of rows) if ((await resolve(r)).expired) out.push(r.project_id);
  return out;
}

/**
 * The functions and publishing authority one person has in one project through a project grant.
 * null: the person has no project grant here; their ordinary page permissions apply unchanged.
 */
export async function projectGrant(email: string, projectId: string): Promise<Grant | null> {
  const actor = lower(email);
  if (!actor || actor === OWNER_EMAIL || !env.DB || !/^PRJ[\w-]+$/.test(projectId)) return null;
  const db = database();
  await ensureFunctionAccess(db);
  const member = await memberJson(db, actor);
  if (!member || !ids(member.data.__directProjects).includes(projectId)) return null;
  const row = await db.prepare("SELECT project_id, levels_json, authority_json, duration, expires_at FROM project_function_access WHERE project_id=? AND email=?").bind(projectId, actor).first<Row>();
  return row ? resolve(row) : legacy();
}

export type Collaborator = {
  email: string; levels: Levels | null; authority: Authority | null; preset: PresetId | null;
  duration: Duration | null; expiresAt: string | null; fixedExpiry: string | null; expired: boolean;
  kind: "grant" | "project-owner" | "selected-project" | "owner"; editable: boolean; internal: boolean; revision: number | null; note?: string;
};
const internalEmail = (email: string) => /@localalike\.com$/i.test(email);
/** Everyone who reaches this project: grants (managed here) plus owners and inherited access (shown read-only). */
export async function listCollaborators(projectId: string): Promise<{ collaborators: Collaborator[]; history: unknown[] }> {
  const db = database();
  await ensureFunctionAccess(db);
  const members = (await db.prepare("SELECT email, role, permissions_json AS raw FROM members").all<{ email: string; role: string; raw: string | null }>()).results || [];
  const rows = new Map(((await db.prepare("SELECT * FROM project_function_access WHERE project_id=?").bind(projectId).all<Row>()).results || []).map((r) => [r.email, r]));
  const base = { levels: null, authority: null, preset: null, duration: null, expiresAt: null, fixedExpiry: null, expired: false, editable: false, revision: null };
  const out: Collaborator[] = [{ ...base, email: OWNER_EMAIL, kind: "owner", internal: true, note: "Admin" }];
  for (const m of members) {
    let data: Record<string, unknown> = {};
    try { data = JSON.parse(m.raw || "{}") || {}; } catch {}
    const email = lower(m.email);
    if (email === OWNER_EMAIL) continue;
    const staffRole = m.role && m.role !== "custom" ? m.role.replace(/_/g, " ") : "";
    if (ids(data.__directProjects).includes(projectId)) {
      const row = rows.get(email), grant = row ? await resolve(row) : legacy();
      const levels = row ? parseLevels(row.levels_json) : grant.levels, authority = row ? parseAuthority(row.authority_json) : NO_AUTHORITY;
      out.push({
        email, levels, authority, preset: presetFor(levels, authority), duration: grant.duration, expiresAt: grant.expiresAt,
        fixedExpiry: row?.duration === "date" || (!row?.duration && row?.expires_at) ? row?.expires_at || null : null,
        expired: grant.expired, kind: "grant", editable: true, internal: internalEmail(email), revision: row?.revision ?? null,
        note: staffRole ? "Also has a staff role (" + staffRole + "). That access is kept." : undefined,
      });
    } else if (ids(data.__projectOwners).includes(projectId) && ids(data.__projectIds).includes(projectId)) {
      out.push({ ...base, email, kind: "project-owner", internal: internalEmail(email), note: ids(data.__projectFinanceRead).includes(projectId) ? "Project owner · KPIs and budget" : "Project owner" });
    } else if (ids(data.__projectIds).includes(projectId)) {
      out.push({ ...base, email, kind: "selected-project", internal: internalEmail(email), note: "Access set in People & Access" });
    }
  }
  const history = ((await db.prepare("SELECT email, actor, summary, before_json, after_json, at FROM project_function_access_log WHERE project_id=? ORDER BY id DESC LIMIT 200").bind(projectId).all()).results || []);
  return { collaborators: out, history };
}

export type Change = { email: string; levels: Levels | null; authority?: Authority; duration?: Duration; expiresAt: string | null; expectedRevision?: number | null };
/**
 * Saves project access for several people at once. levels null removes the grant.
 * Granting gives the account only a project grant (no page permissions, no organization access),
 * so an external Google account can sign in and land in this project only. Staff keep their own roles.
 */
export async function saveCollaborators(actor: string, projectId: string, changes: Change[]) {
  const db = database();
  await ensureFunctionAccess(db);
  const stamp = new Date().toISOString(), done: string[] = [];
  for (const change of changes) {
    const email = lower(change.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw Error("Enter a valid email address.");
    if (email === OWNER_EMAIL) throw Error("The main Admin account cannot be changed here.");
    if (email === lower(actor)) throw Error("You cannot change your own access.");
    const member = await memberJson(db, email);
    const direct = new Set(ids(member?.data.__directProjects));
    if (change.levels && member) {
      const pages = Object.fromEntries(Object.entries(member.data).filter(([k]) => !k.startsWith("__"))) as Record<string, string>;
      if (member.role === "admin" || ids(member.data.__projectIds).includes(projectId) || (!direct.has(projectId) && conflictingEditorRights(pages)))
        throw Error(email + " already has broader project access in People & Access. Change it there.");
    }
    const prior = await db.prepare("SELECT project_id, levels_json, authority_json, duration, expires_at, revision FROM project_function_access WHERE project_id=? AND email=?").bind(projectId, email).first<Row>();
    if (change.expectedRevision !== undefined && (prior?.revision ?? null) !== change.expectedRevision)
      throw Error("Access for " + email + " changed while you were editing. Reload and try again.");
    const before = direct.has(projectId) ? (prior ? { levels: parseLevels(prior.levels_json), authority: parseAuthority(prior.authority_json) } : { levels: legacy().levels, authority: NO_AUTHORITY }) : null;
    const after = change.levels ? { levels: clamp(change.levels), authority: cleanAuthority(change.authority) } : null;
    const duration: Duration = change.duration || (change.expiresAt ? "date" : "none");
    const expiresAt = duration === "date" ? change.expiresAt : null;
    if (duration === "date" && !expiresAt) throw Error("Choose an end date for " + email + ".");
    const statements = [];
    if (after) {
      direct.add(projectId);
      statements.push(db.prepare("INSERT INTO project_function_access (project_id,email,levels_json,authority_json,duration,expires_at,revision,updated_by,updated_at) VALUES (?,?,?,?,?,?,1,?,?) ON CONFLICT(project_id,email) DO UPDATE SET levels_json=excluded.levels_json, authority_json=excluded.authority_json, duration=excluded.duration, expires_at=excluded.expires_at, revision=project_function_access.revision+1, updated_by=excluded.updated_by, updated_at=excluded.updated_at").bind(projectId, email, JSON.stringify(after.levels), JSON.stringify(after.authority), duration, expiresAt, actor, stamp));
    } else {
      direct.delete(projectId);
      statements.push(db.prepare("DELETE FROM project_function_access WHERE project_id=? AND email=?").bind(projectId, email));
    }
    if (member) {
      const raw = JSON.stringify({ ...member.data, __directProjects: [...direct] });
      statements.push(db.prepare("UPDATE members SET permissions_json=?, updated_at=? WHERE email=? AND permissions_json IS ?").bind(raw, stamp, email, member.raw));
    } else if (after) {
      statements.push(db.prepare("INSERT INTO members (email,role,permissions_json,added_by,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(email, "custom", JSON.stringify({ ...permissionsFor("custom"), __projectIds: [], __directProjects: [projectId] }), actor, stamp, stamp));
    } else continue;
    const lines = describeChange(before, after);
    const priorDuration = prior ? cleanDuration(prior.duration, prior.expires_at) : before ? "none" : null;
    const durationLine = after && (priorDuration !== duration || (prior?.expires_at || null) !== expiresAt)
      ? ["Access duration: " + (duration === "date" ? "until " + expiresAt!.slice(0, 10) : duration === "project" ? "until project ends" : "no expiry")] : [];
    const text = [...lines, ...durationLine].join("; ");
    if (text) statements.push(db.prepare("INSERT INTO project_function_access_log (project_id,email,actor,summary,before_json,after_json,at) VALUES (?,?,?,?,?,?,?)").bind(projectId, email, actor, text, before ? JSON.stringify({ ...before, duration: priorDuration, expiresAt: prior?.expires_at || null }) : null, after ? JSON.stringify({ ...after, duration, expiresAt }) : null, stamp));
    const results = await db.batch(statements);
    forgetMember(email);
    if (member && !results[1]?.meta.changes) throw Error("Access for " + email + " changed while you were editing. Reload and try again.");
    if (text) done.push(email + ": " + text);
  }
  return done;
}
