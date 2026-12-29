// D1 storage for the workspace. Additive tables only (mdw_); md_boards and md_figures are read, never written.
// A save is one batch: it either happens completely or not at all. Two people saving the same record both try to write
// the same revision number, and the unique index refuses the second, which undoes that person's whole batch.
import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../../once-per-database";
import { type Board, validBoard } from "../dashboard";
import { type Bodies, type Change, type Component, type Content, type Dataset, type Entity, type Kind, type Media, type Metric, type Plan, type Section, type Status, type Value, KINDS, METRICS, SECTIONS, WorkspaceError, cleanBody, isId, metricId, newId, planId, sectionId } from "./model";
import { type Actor, type Grant, type Right, LEVELS, SCOPES, anyAccess, can, rightAt } from "./permissions";
import { cleanComponent, filled, get, has, mediaIn, wordsOf } from "./registry";
import { buildLegacy, webpSize } from "./migrate";

type DB = D1Database;
const TABLE: Record<Kind, string> = { plan: "mdw_plans", section: "mdw_sections", component: "mdw_components", dataset: "mdw_datasets", metric: "mdw_metrics", value: "mdw_values", media: "mdw_media", template: "mdw_templates" };
const PREFIX: Record<Kind, string> = { plan: "PLAN", section: "SEC", component: "CMP", dataset: "DAT", metric: "MET", value: "VAL", media: "MED", template: "TPL" };
const SCHEMA = [
  ...KINDS.map((k) => `CREATE TABLE IF NOT EXISTS ${TABLE[k]} (id TEXT PRIMARY KEY,year INTEGER NOT NULL,scope TEXT NOT NULL,body TEXT NOT NULL,status TEXT NOT NULL,approved_rev INTEGER NOT NULL DEFAULT 0,archived INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL,created_at TEXT NOT NULL,created_by TEXT NOT NULL,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL)`),
  ...KINDS.map((k) => `CREATE INDEX IF NOT EXISTS ${TABLE[k]}_place ON ${TABLE[k]}(year,scope)`),
  "CREATE TABLE IF NOT EXISTS mdw_revisions (kind TEXT NOT NULL,entity TEXT NOT NULL,revision INTEGER NOT NULL,year INTEGER NOT NULL,body TEXT NOT NULL,archived INTEGER NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL,PRIMARY KEY(kind,entity,revision))",
  "CREATE INDEX IF NOT EXISTS mdw_revisions_year ON mdw_revisions(year,at)",
  "CREATE TABLE IF NOT EXISTS mdw_drafts (who TEXT NOT NULL,year INTEGER NOT NULL,body TEXT NOT NULL,at TEXT NOT NULL,PRIMARY KEY(who,year))",
  "CREATE TABLE IF NOT EXISTS mdw_approvals (id TEXT PRIMARY KEY,kind TEXT NOT NULL,entity TEXT NOT NULL,year INTEGER NOT NULL,revision INTEGER NOT NULL,bundle TEXT NOT NULL,state TEXT NOT NULL,owner TEXT NOT NULL,deadline TEXT NOT NULL,message TEXT NOT NULL,requested_by TEXT NOT NULL,requested_at TEXT NOT NULL,decided_by TEXT NOT NULL DEFAULT '',decided_at TEXT NOT NULL DEFAULT '',comment TEXT NOT NULL DEFAULT '')",
  "CREATE UNIQUE INDEX IF NOT EXISTS mdw_approvals_open ON mdw_approvals(kind,entity) WHERE state='open'",
  "CREATE TABLE IF NOT EXISTS mdw_comments (id TEXT PRIMARY KEY,kind TEXT NOT NULL,entity TEXT NOT NULL,year INTEGER NOT NULL,revision INTEGER NOT NULL,text TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL,resolved_by TEXT NOT NULL DEFAULT '',resolved_at TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS mdw_grants (id TEXT PRIMARY KEY,who TEXT NOT NULL,role TEXT NOT NULL,level TEXT NOT NULL,sensitive INTEGER NOT NULL,scope TEXT NOT NULL,target TEXT NOT NULL,note TEXT NOT NULL,created_at TEXT NOT NULL,created_by TEXT NOT NULL,UNIQUE(who,scope,target))",
  "CREATE TABLE IF NOT EXISTS mdw_audit (id TEXT PRIMARY KEY,year INTEGER NOT NULL,action TEXT NOT NULL,entity TEXT NOT NULL,detail TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL)",
  // result is NOT NULL on purpose: writing NULL is how a batch checks a condition and undoes itself (see `insist`).
  "CREATE TABLE IF NOT EXISTS mdw_requests (id TEXT PRIMARY KEY,result TEXT NOT NULL,at TEXT NOT NULL)",
];
export async function workspaceDb(db: DB | undefined = env.DB as DB | undefined): Promise<DB> {
  if (!db) throw new WorkspaceError("Marketing Direction storage is unavailable.", 503);
  await oncePerDatabase(db, "marketing-workspace-v1", async () => {
    await db.batch(SCHEMA.map((s) => db.prepare(s)));
    const at = new Date().toISOString();
    await db.batch(METRICS.map((m) => db.prepare("INSERT OR IGNORE INTO mdw_metrics (id,year,scope,body,status,revision,created_at,created_by,updated_at,updated_by) VALUES (?,0,'',?,'draft',1,?,'system',?,'system')").bind(metricId(m.key), JSON.stringify(m), at, at)));
  });
  return db;
}
type Row = { id: string; year: number; scope: string; body: string; status: Status; approved_rev: number; archived: number; revision: number; updated_at: string; updated_by: string };
const entity = <K extends Kind>(kind: K, r: Row): Entity<K> => ({ kind, id: r.id, year: r.year, body: JSON.parse(r.body) as Bodies[K], status: r.status, approvedRev: r.approved_rev, archived: !!r.archived, revision: r.revision, updatedAt: r.updated_at, updatedBy: r.updated_by });
const all = async <T,>(db: DB, sql: string, ...values: unknown[]) => (await db.prepare(sql).bind(...values).all<T>()).results || [];
export const listKind = async <K extends Kind>(db: DB, kind: K, where = "1=1", ...values: unknown[]) => (await all<Row>(db, `SELECT * FROM ${TABLE[kind]} WHERE ${where}`, ...values)).map((r) => entity(kind, r));
async function byIds<K extends Kind>(db: DB, kind: K, ids: string[]): Promise<Entity<K>[]> {
  const out: Entity<K>[] = [], list = [...new Set(ids)];
  for (let i = 0; i < list.length; i += 80) { const part = list.slice(i, i + 80); out.push(...await listKind(db, kind, `id IN (${part.map(() => "?").join(",")})`, ...part)); }
  return out;
}
const insist = (db: DB, condition: string, ...values: unknown[]) => db.prepare(`INSERT INTO mdw_requests (id,result,at) SELECT 'CHECK-'||hex(randomblob(8)),NULL,'' WHERE NOT (${condition})`).bind(...values);
const audit = (db: DB, year: number, action: string, target: string, detail: unknown, actor: string, at: string) => db.prepare("INSERT INTO mdw_audit (id,year,action,entity,detail,actor,at) VALUES (?,?,?,?,?,?,?)").bind(newId("AUD"), year, action, target, JSON.stringify(detail).slice(0, 4000), actor, at);
const clash = () => new WorkspaceError("Someone else changed this while you were editing. Compare both versions before saving.", 409);
async function commit(db: DB, statements: D1PreparedStatement[]) { try { return await db.batch(statements); } catch (e) { if (/UNIQUE|NOT NULL|constraint/i.test(String(e instanceof Error ? e.message : e))) throw clash(); throw e; } }

// ---------- Access ----------
export async function actorFor(email: string, owner: boolean, db?: DB): Promise<Actor> {
  if (owner) return { email, owner, grants: [] };
  return { email, owner, grants: await grantsOf(await workspaceDb(db), "who=?", email) };
}
const grantsOf = async (db: DB, where = "1=1", ...v: unknown[]) => (await all<{ id: string; who: string; role: string; level: string; sensitive: number; scope: string; target: string; note: string; created_at: string; created_by: string }>(db, `SELECT * FROM mdw_grants WHERE ${where} ORDER BY who,scope`, ...v)).map((g) => ({ id: g.id, who: g.who, role: g.role, level: g.level, sensitive: !!g.sensitive, scope: g.scope, target: g.target, note: g.note, createdAt: g.created_at, createdBy: g.created_by }) as Grant);
type Ground = { sections: Map<string, Entity<"section">>; plans: Map<number, Entity<"plan">> };
async function ground(db: DB, years: number[]): Promise<Ground> {
  const ys = [...new Set(years)].filter(Boolean), marks = ys.map(() => "?").join(",");
  if (!ys.length) return { sections: new Map(), plans: new Map() };
  const [s, p] = await Promise.all([listKind(db, "section", `year IN (${marks})`, ...ys), listKind(db, "plan", `year IN (${marks})`, ...ys)]);
  return { sections: new Map(s.map((x) => [x.id, x])), plans: new Map(p.map((x) => [x.year, x])) };
}
const pathOf = (g: Ground, id: string) => { const out: string[] = []; for (let s = id; s && out.length < 6 && !out.includes(s); s = g.sections.get(s)?.body.parent || "") out.push(s); return out; };
const sectionSensitive = (g: Ground, id: string) => pathOf(g, id).some((s) => g.sections.get(s)?.body.sensitive);
const componentRight = (a: Actor, g: Ground, c: { id: string; year: number; body: Component }) => rightAt(a, { year: c.year, sections: pathOf(g, c.body.section), component: c.id });
const visible = (a: Actor, g: Ground, c: { id: string; year: number; body: Component }, d?: Entity<"dataset">) => { const r = componentRight(a, g, c); if (d && a.grants.some((x) => x.scope === "dataset" && x.target === d.id) && !can(rightAt(a, { dataset: d.id }), "view", d.body.sensitive)) return false; return can(r, "view", c.body.sensitive || sectionSensitive(g, c.body.section) || !!d?.body.sensitive); };
/** Reading or writing a dataset or file follows the components that use it, unless a grant names it directly. */
async function throughUse(db: DB, a: Actor, g: Ground, scope: "dataset" | "media", id: string, year: number, need: "view" | "edit", sensitive: boolean, using: { id: string; year: number; body: Component }[] = []): Promise<boolean> {
  if (a.owner) return true;
  if (a.grants.some((x) => x.scope === scope && x.target === id)) return can(rightAt(a, { [scope]: id }), need, sensitive);
  const uses = [...using, ...(scope === "dataset" ? await listKind(db, "component", "archived=0 AND instr(body,?)>0", `"dataset":"${id}"`) : await listKind(db, "component", "archived=0 AND instr(body,?)>0", `"${id}"`))];
  const missing = uses.filter((u) => u.body.section && !g.sections.has(u.body.section));
  if (missing.length) { const more = await ground(db, missing.map((m) => m.year)); for (const [k, v] of more.sections) g.sections.set(k, v); }
  if (uses.length) return uses.some((u) => can(componentRight(a, g, u), need, sensitive || u.body.sensitive || sectionSensitive(g, u.body.section)));
  return can(rightAt(a, { year }), need, sensitive);
}
const anywhere = (a: Actor, need: "view" | "edit") => a.owner || a.grants.some((g) => g.role !== "AI Agent" && LEVELS.indexOf(g.level) >= LEVELS.indexOf(need));
const figureRight = (a: Actor, year: number): Right => { const y = rightAt(a, { year }); return can(y, "view") ? y : ["performance", "budget"].map((k) => rightAt(a, { sections: [sectionId(year, k)], year })).sort((x, z) => LEVELS.indexOf(z.level) - LEVELS.indexOf(x.level))[0]; };

// ---------- Reading ----------
/** View-only people keep seeing the approved version while a newer draft is prepared. AI agents see approved work only. */
async function asSeen<K extends "component" | "dataset" | "section">(db: DB, list: { e: Entity<K>; r: Right }[]): Promise<Entity<K>[]> {
  const older = list.filter(({ e, r }) => !can(r, "edit") && e.approvedRev > 0 && e.approvedRev !== e.revision), bodies = new Map<string, string>();
  for (let i = 0; i < older.length; i += 40) { const part = older.slice(i, i + 40); for (const v of await all<{ entity: string; body: string }>(db, `SELECT entity,body FROM mdw_revisions WHERE kind=? AND (${part.map(() => "(entity=? AND revision=?)").join(" OR ")})`, part[0].e.kind, ...part.flatMap(({ e }) => [e.id, e.approvedRev]))) bodies.set(v.entity, v.body); }
  return list.filter(({ e, r }) => !r.agent || e.approvedRev > 0).map(({ e }) => bodies.has(e.id) ? { ...e, body: JSON.parse(bodies.get(e.id)!), revision: e.approvedRev, status: "approved" as Status } : e);
}
async function visibleSections(db: DB, a: Actor, g: Ground, year: number) {
  const mine = [...g.sections.values()].filter((s) => s.year === year), named = new Set<string>();
  if (!a.owner) for (const c of await byIds(db, "component", a.grants.filter((x) => x.scope === "component" && x.level !== "hidden").map((x) => x.target))) if (c.year === year) pathOf(g, c.body.section).forEach((s) => named.add(s));
  const open = new Set(mine.filter((s) => can(rightAt(a, { year, sections: pathOf(g, s.id) }), "view", sectionSensitive(g, s.id))).map((s) => s.id));
  for (const id of [...open]) pathOf(g, id).forEach((p) => named.add(p));
  return mine.filter((s) => open.has(s.id) || named.has(s.id)).map((s) => ({ e: open.has(s.id) ? s : { ...s, body: { ...s.body, intro: "" } }, r: rightAt(a, { year, sections: pathOf(g, s.id) }) }));
}
export async function years(a: Actor, db?: DB) {
  const d = await workspaceDb(db), plans = await listKind(d, "plan", "1=1 ORDER BY year"), out = [];
  for (const p of plans) if (can(rightAt(a, { year: p.year }), "view") || a.grants.some((g) => g.level !== "hidden" && g.target.includes(String(p.year)))) out.push(p);
  return out;
}
/** The year without its content: plan, section tree, and a light index of components for navigation and completion. */
export async function openYear(a: Actor, year: number, db?: DB) {
  if (!anyAccess(a)) throw new WorkspaceError("The annual plan has not been shared with your account.", 403);
  const d = await workspaceDb(db), g = await ground(d, [year]), [comps, sets, metrics] = await Promise.all([listKind(d, "component", "year=?", year), listKind(d, "dataset", "year=?", year), listKind(d, "metric")]);
  const data = new Map(sets.map((x) => [x.id, x])), sections = await asSeen(d, await visibleSections(d, a, g, year)), right = rightAt(a, { year });
  const index = comps.filter((c) => visible(a, g, c, data.get(c.body.dataset))).map((c) => ({ id: c.id, section: c.body.section, type: c.body.type, title: c.body.title, archived: c.archived, status: c.status, filled: filled(c.body, data.get(c.body.dataset)?.body), updatedAt: c.updatedAt }));
  const draft = right.agent ? null : await d.prepare("SELECT body,at FROM mdw_drafts WHERE who=? AND year=?").bind(a.email, year).first<{ body: string; at: string }>();
  const plan = g.plans.get(year), level = Object.fromEntries(sections.map((s) => [s.id, rightAt(a, { year, sections: pathOf(g, s.id) }).level]));
  return { plan: plan && (sections.length || can(right, "view")) ? plan : null, sections, index, metrics: sections.length || can(right, "view") ? metrics : [], values: await values(a, [year], d), rights: { ...right, owner: a.owner, sections: level }, draft: draft ? { at: draft.at, changes: JSON.parse(draft.body) as Change[] } : null };
}
export async function openSections(a: Actor, year: number, ids: string[], db?: DB) {
  const d = await workspaceDb(db), g = await ground(d, [year]), want = ids.filter((i) => g.sections.get(i)?.year === year).slice(0, 80);
  if (!want.length) return { components: [], datasets: [], media: [] };
  const comps = await listKind(d, "component", `year=? AND scope IN (${want.map(() => "?").join(",")})`, year, ...want), sets = new Map((await byIds(d, "dataset", comps.map((c) => c.body.dataset).filter(Boolean))).map((x) => [x.id, x]));
  const seen = comps.filter((c) => visible(a, g, c, sets.get(c.body.dataset))), components = await asSeen(d, seen.map((e) => ({ e, r: componentRight(a, g, e) })));
  const datasets = await asSeen(d, [...new Set(components.map((c) => c.body.dataset).filter(Boolean))].flatMap((id) => { const e = sets.get(id), by = components.find((c) => c.body.dataset === id)!; return e ? [{ e, r: componentRight(a, g, by) }] : []; }));
  return { components, datasets, media: await byIds(d, "media", components.flatMap((c) => mediaIn(c.body))) };
}
export async function values(a: Actor, ys: number[], db?: DB) {
  const d = await workspaceDb(db), out: Entity<"value">[] = [], secret = new Set((await listKind(d, "metric")).filter((m) => m.body.sensitive).map((m) => m.body.key));
  for (const y of [...new Set(ys)].slice(0, 12)) { const r = figureRight(a, y); if (can(r, "view") && !r.agent) out.push(...(await listKind(d, "value", "year=? AND archived=0", y)).filter((v) => r.sensitive || !secret.has(v.body.metric))); }
  return out;
}
export async function search(a: Actor, q: string, year: number | null, db?: DB) {
  const d = await workspaceDb(db), needle = q.trim().toLowerCase().slice(0, 100);
  if (needle.length < 2) return [];
  const ys = (await years(a, d)).map((p) => p.year).filter((y) => !year || y === year), out: { year: number; section: string; id: string; title: string; type: string; text: string }[] = [];
  for (const y of ys) {
    const g = await ground(d, [y]), secs = await visibleSections(d, a, g, y);
    for (const { e } of secs) if ((e.body.name + " " + e.body.intro).toLowerCase().includes(needle)) out.push({ year: y, section: e.id, id: e.id, title: e.body.name, type: "section", text: e.body.intro.slice(0, 160) });
    const body = await openSections(a, y, secs.map((s) => s.e.id), d), data = new Map(body.datasets.map((x) => [x.id, x.body]));
    for (const c of body.components) if (!c.archived) { const hit = wordsOf(c.body, data.get(c.body.dataset)).find((w) => w.toLowerCase().includes(needle)); if (hit) out.push({ year: y, section: c.body.section, id: c.id, title: c.body.title || get(c.body.type).name, type: c.body.type, text: hit.slice(0, 160) }); }
  }
  return out.slice(0, 80);
}
export async function library(a: Actor, db?: DB) { const d = await workspaceDb(db); if (!anywhere(a, "edit")) throw new WorkspaceError("The media library needs edit access.", 403); const list = await listKind(d, "media", "archived=0 ORDER BY created_at DESC LIMIT 500"); if (a.owner) return list; const out = []; for (const m of list) if (await throughUse(d, a, await ground(d, [m.year]), "media", m.id, m.year, "view", false)) out.push(m); return out; }
export async function mediaFor(a: Actor, id: string, db?: DB): Promise<Media> {
  const d = await workspaceDb(db), [m] = await byIds(d, "media", [id]);
  if (!m || !(await throughUse(d, a, await ground(d, [m.year]), "media", id, m.year, "view", false))) throw new WorkspaceError("This file is not available.", 404);
  return m.body;
}
export async function legacyBytes(year: number, rev: number, page: number, db?: DB) {
  const raw = await (await workspaceDb(db)).prepare("SELECT bytes FROM md_figures WHERE year=? AND rev=? AND page=?").bind(year, rev, page).first<ArrayBuffer | number[] | Uint8Array>("bytes");
  return raw ? (Array.isArray(raw) ? Uint8Array.from(raw) : new Uint8Array(raw as ArrayBuffer)) : null;
}
export const mediaByHash = async (sha: string, db?: DB) => (await listKind(await workspaceDb(db), "media", "scope=? AND archived=0", sha))[0];

// ---------- Writing ----------
export type ApplyInput = { requestId: string; reason?: string; changes: Change[] };
export async function apply(a: Actor, input: ApplyInput, db?: DB) {
  const d = await workspaceDb(db), changes = input.changes;
  if (!/^[\w-]{8,80}$/.test(input.requestId || "")) throw new WorkspaceError("This save has no request number.");
  if (!Array.isArray(changes) || !changes.length || changes.length > 200) throw new WorkspaceError("Save between 1 and 200 changes at a time.");
  const key = a.email + ":" + input.requestId, before = await d.prepare("SELECT result FROM mdw_requests WHERE id=?").bind(key).first<{ result: string }>();
  if (before) return JSON.parse(before.result) as { saved: { kind: Kind; id: string; revision: number; status: Status }[] };
  const seen = new Set<string>();
  for (const c of changes) { if (!KINDS.includes(c.kind) || !isId(c.id) || !c.id.startsWith(PREFIX[c.kind] + "-") || !Number.isInteger(c.base) || seen.has(c.id)) throw new WorkspaceError("One of the changes is not valid."); seen.add(c.id); }
  const now = new Map<string, Entity>();
  for (const k of KINDS) { const ids = changes.filter((c) => c.kind === k).map((c) => c.id); if (ids.length) for (const e of await byIds(d, k, ids)) now.set(e.id, e); }
  const g = await ground(d, [...changes.map((c) => c.year), ...[...now.values()].map((e) => e.year)]);
  // 1. Clean everything first, so sections and datasets made in this save can be used by components in it.
  const next = changes.map((c) => {
    const old = now.get(c.id);
    if ((old?.revision || 0) !== c.base) throw new WorkspaceError(old ? "Someone else changed this while you were editing. Compare both versions before saving." : "This record no longer exists.", 409, { id: c.id, kind: c.kind, revision: old?.revision || 0 });
    if (old && old.year !== c.year) throw new WorkspaceError("A record cannot move to another year.");
    if (!["metric", "media", "template"].includes(c.kind) && !(Number.isInteger(c.year) && c.year >= 2000 && c.year <= 2099)) throw new WorkspaceError("Choose a year.");
    const body = c.body === undefined ? old?.body : cleanBody(c.kind, c.body, c.year, cleanComponent);
    if (!body) throw new WorkspaceError("Nothing to save.");
    return { c, old, body, archived: c.archived ?? old?.archived ?? false };
  });
  for (const n of next) if (n.c.kind === "section") g.sections.set(n.c.id, { ...(n.old as Entity<"section"> | undefined), kind: "section", id: n.c.id, year: n.c.year, body: n.body as Section, archived: n.archived, status: "draft", approvedRev: 0, revision: n.c.base, updatedAt: "", updatedBy: "" });
  const sets = new Map(next.filter((n) => n.c.kind === "dataset").map((n) => [n.c.id, n])), stored = new Map((await byIds(d, "dataset", next.filter((n) => n.c.kind === "component").map((n) => (n.body as Component).dataset).filter(Boolean))).map((x) => [x.id, x]));
  const comps = next.filter((n) => n.c.kind === "component").map((n) => ({ id: n.c.id, year: n.c.year, body: n.body as Component })), pics = new Map((await byIds(d, "media", comps.flatMap((c) => mediaIn(c.body)))).map((m) => [m.id, m]));
  const near = new Map((await byIds(d, "component", comps.map((c) => c.body.parent).filter(Boolean))).map((x) => [x.id, x.body])); for (const c of comps) near.set(c.id, c.body);
  const metrics = new Map((await listKind(d, "metric")).map((m) => [m.body.key, m.body]));
  const deny = (what = "Your access does not include changing this.") => new WorkspaceError(what, 403);
  // 2. Check access and references for each change.
  for (const n of next) {
    const { c, old } = n, plan = g.plans.get(c.year)?.body, unlocking = c.kind === "plan" && (n.body as Plan).locked !== plan?.locked;
    if (c.kind === "plan") { if (!old) throw new WorkspaceError("Create a year from Years."); if ((unlocking || n.archived !== old.archived) && !can(rightAt(a, { year: c.year }), "manage")) throw deny("Locking, reopening and archiving a year needs manage access."); if (!can(rightAt(a, { year: c.year }), "edit")) throw deny(); }
    if (plan?.locked && !unlocking && !["metric", "media", "template"].includes(c.kind)) throw new WorkspaceError(`${c.year} is locked. Reopen the year before editing it.`, 423);
    if (!["metric", "media", "template", "plan"].includes(c.kind) && !plan) throw new WorkspaceError(`There is no plan for ${c.year}.`, 404);
    if (c.kind === "section") {
      const s = n.body as Section, was = old?.body as Section | undefined, path = pathOf(g, c.id);
      if (s.parent && (g.sections.get(s.parent)?.year !== c.year || path.length > 4 || new Set(path).size !== path.length || pathOf(g, s.parent).includes(c.id))) throw new WorkspaceError("Choose a section in the same year to place this in.");
      if (!can(rightAt(a, { year: c.year, sections: was ? path : pathOf(g, s.parent) }), "edit", sectionSensitive(g, c.id) || !!was?.sensitive)) throw deny();
      if (!!was?.sensitive !== s.sensitive && !can(rightAt(a, { year: c.year, sections: path }), "manage", true)) throw deny("Marking a section as financial needs manage access.");
      if (was && was.key !== s.key) throw new WorkspaceError("A section keeps its identifier.");
      if (!was && s.key !== "custom") throw new WorkspaceError("New sections are custom sections.");
    }
    if (c.kind === "component") {
      const b = n.body as Component, me = { id: c.id, year: c.year, body: b }, was = old as Entity<"component"> | undefined, d2 = sets.get(b.dataset)?.body as Dataset | undefined ?? stored.get(b.dataset)?.body, flag = b.sensitive || sectionSensitive(g, b.section) || !!d2?.sensitive;
      if (g.sections.get(b.section)?.year !== c.year) throw new WorkspaceError("This section is not part of the year.");
      if (!can(componentRight(a, g, me), "edit", flag) || (was && !can(componentRight(a, g, was), "edit", was.body.sensitive || sectionSensitive(g, was.body.section)))) throw deny();
      if (was?.body.sensitive && !b.sensitive && !can(componentRight(a, g, was), "manage", true)) throw deny("Removing the financial mark needs manage access.");
      if (b.dataset) { const e = stored.get(b.dataset); if (!d2 || (sets.get(b.dataset)?.c.year ?? e?.year) !== c.year) throw new WorkspaceError("This component's data is not part of the year."); if (e && was?.body.dataset !== b.dataset && !(await throughUse(d, a, g, "dataset", e.id, e.year, "view", e.body.sensitive))) throw deny("You cannot use that dataset."); }
      else if (get(b.type).needs === "dataset") throw new WorkspaceError("A chart or table needs a dataset.");
      const added = mediaIn(b).filter((m) => !was || !mediaIn(was.body).includes(m));
      for (const m of added) { const e = pics.get(m); if (!e && !next.some((x) => x.c.id === m)) throw new WorkspaceError("A picture in this component no longer exists."); if (e && !a.owner && !(await throughUse(d, a, g, "media", m, e.year, "view", false))) throw deny("You cannot use that file."); }
      if (b.parent) { const p = near.get(b.parent); if (!p || p.type !== "group" || p.section !== b.section || p.parent || b.type === "group") throw new WorkspaceError("Groups can hold components, not other groups."); }
    }
    if (c.kind === "dataset") {
      const b = n.body as Dataset, was = old?.body as Dataset | undefined, using = comps.filter((x) => x.body.dataset === c.id);
      if (!(await throughUse(d, a, g, "dataset", c.id, c.year, "edit", !!was?.sensitive || b.sensitive, using))) throw deny();
      if (was?.sensitive && !b.sensitive && !can(rightAt(a, { year: c.year }), "manage", true)) throw deny("Removing the financial mark needs manage access.");
    }
    if (c.kind === "value") {
      const b = n.body as Value, m = metrics.get(b.metric);
      if (!m) throw new WorkspaceError("This metric does not exist.");
      if (c.id !== `VAL-${c.year}-${b.metric}-${b.period}-${b.basis}`) throw new WorkspaceError("This figure belongs to another record.");
      if (!can(figureRight(a, c.year), "edit", m.sensitive)) throw deny(m.sensitive ? "Financial figures need financial access." : undefined);
      if (m.unit === "count" && b.value !== null && !Number.isInteger(b.value)) throw new WorkspaceError(`${m.name} is a whole number.`);
    }
    if (c.kind === "metric") { const b = n.body as Metric, was = old?.body as Metric | undefined; if (!can(rightAt(a, {}), "manage")) throw deny("Metric definitions need manage access."); if (c.id !== metricId(b.key) || (was && (was.unit !== b.unit || was.key !== b.key))) throw new WorkspaceError("A metric keeps its identifier and unit, so earlier years stay comparable. Add a new metric instead."); }
    if (c.kind === "media") { if (!old) throw new WorkspaceError("Upload the file first."); if (!anywhere(a, "edit") || !(await throughUse(d, a, g, "media", c.id, c.year, "edit", false))) throw deny(); (n.body as Media).store = (old.body as Media).store; (n.body as Media).sha256 = (old.body as Media).sha256; if (n.archived && !old.archived && (await listKind(d, "component", "archived=0 AND instr(body,?)>0", `"${c.id}"`)).length) throw new WorkspaceError("This file is still used. Remove it from the components first."); }
    if (c.kind === "template" && !anywhere(a, "edit")) throw deny();
  }
  // 3. Write.
  const at = new Date().toISOString(), reason = String(input.reason || "").trim().slice(0, 600), saved: { kind: Kind; id: string; revision: number; status: Status }[] = [], sql: D1PreparedStatement[] = [];
  for (const n of next) { const status = write(d, sql, n.c.kind, n.c.id, n.c.year, n.body, n.archived, n.old, reason, a.email, at); saved.push({ kind: n.c.kind, id: n.c.id, revision: n.c.base + 1, status }); }
  sql.push(d.prepare("INSERT INTO mdw_requests (id,result,at) VALUES (?,?,?)").bind(key, JSON.stringify({ saved }), at));
  await commit(d, sql);
  return { saved };
}
const scopeOf = (kind: Kind, body: Bodies[Kind]) => kind === "section" ? (body as Section).parent : kind === "component" ? (body as Component).section : kind === "value" ? (body as Value).metric : kind === "media" ? (body as Media).sha256 : "";
function write(d: DB, sql: D1PreparedStatement[], kind: Kind, id: string, year: number, body: Bodies[Kind], archived: boolean, old: Entity | undefined, reason: string, actor: string, at: string): Status {
  const json = JSON.stringify(body), revision = (old?.revision || 0) + 1, status: Status = !old || old.status !== "draft" ? "draft" : old.status;
  if (new TextEncoder().encode(json).length > 1_800_000) throw new WorkspaceError("This record is too large to save. Split the table.", 413);
  // The revision row goes first: its key is what refuses a second writer.
  sql.push(d.prepare("INSERT INTO mdw_revisions (kind,entity,revision,year,body,archived,reason,actor,at) VALUES (?,?,?,?,?,?,?,?,?)").bind(kind, id, revision, year, json, archived ? 1 : 0, reason || (!old ? "Created" : archived !== old.archived ? (archived ? "Archived" : "Restored") : "Edited"), actor, at));
  if (old) {
    sql.push(d.prepare(`UPDATE ${TABLE[kind]} SET scope=?,body=?,archived=?,status=?,revision=?,updated_at=?,updated_by=? WHERE id=? AND revision=?`).bind(scopeOf(kind, body), json, archived ? 1 : 0, status, revision, at, actor, id, old.revision), insist(d, `(SELECT revision FROM ${TABLE[kind]} WHERE id=?)=?`, id, revision));
    // A pending request was for the exact version submitted. A newer edit closes it.
    if (kind === "section" || kind === "component" || kind === "dataset") sql.push(d.prepare("UPDATE mdw_approvals SET state='superseded',decided_at=? WHERE state='open' AND instr(bundle,?)>0").bind(at, `"${id}"`));
  } else sql.push(d.prepare(`INSERT INTO ${TABLE[kind]} (id,year,scope,body,status,archived,revision,created_at,created_by,updated_at,updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(id, year, scopeOf(kind, body), json, status, archived ? 1 : 0, revision, at, actor, at, actor));
  return status;
}
export async function addMedia(a: Actor, year: number, body: unknown, db?: DB) {
  const d = await workspaceDb(db);
  if (!anywhere(a, "edit")) throw new WorkspaceError("Adding files needs edit access.", 403);
  const clean = cleanBody("media", body, year, cleanComponent) as Media, id = newId("MED"), sql: D1PreparedStatement[] = [];
  write(d, sql, "media", id, year, clean, false, undefined, "Added", a.email, new Date().toISOString());
  await commit(d, sql);
  return (await byIds(d, "media", [id]))[0];
}

// ---------- Drafts ----------
export async function saveDraft(a: Actor, year: number, changes: unknown, db?: DB) {
  const d = await workspaceDb(db), json = JSON.stringify(Array.isArray(changes) ? changes.slice(0, 200) : []), at = new Date().toISOString();
  if (!anywhere(a, "edit")) throw new WorkspaceError("Editing needs edit access.", 403);
  if (json.length > 1_500_000) throw new WorkspaceError("This draft is too large to keep online. It is still saved in this browser.", 413);
  if (json === "[]") await d.prepare("DELETE FROM mdw_drafts WHERE who=? AND year=?").bind(a.email, year).run();
  else await d.prepare("INSERT INTO mdw_drafts (who,year,body,at) VALUES (?,?,?,?) ON CONFLICT(who,year) DO UPDATE SET body=excluded.body,at=excluded.at").bind(a.email, year, json, at).run();
  return { at };
}

// ---------- History ----------
async function entityRight(d: DB, a: Actor, kind: Kind, id: string, need: "view" | "edit" | "approve") {
  const [e] = await byIds(d, kind, [id]);
  if (!e) throw new WorkspaceError("This record does not exist.", 404);
  const g = await ground(d, [e.year]);
  let ok = a.owner;
  if (!ok && kind === "component") { const c = e as Entity<"component">, [s] = c.body.dataset ? await byIds(d, "dataset", [c.body.dataset]) : []; ok = visible(a, g, c, s) && can(componentRight(a, g, c), need); }
  else if (!ok && kind === "section") ok = can(rightAt(a, { year: e.year, sections: pathOf(g, id) }), need, sectionSensitive(g, id));
  else if (!ok && kind === "dataset") ok = need !== "approve" && await throughUse(d, a, g, "dataset", id, e.year, need, (e as Entity<"dataset">).body.sensitive);
  else if (!ok && kind === "value") { const m = (await listKind(d, "metric")).find((x) => x.body.key === (e as Entity<"value">).body.metric); ok = can(figureRight(a, e.year), need, !!m?.body.sensitive); }
  else if (!ok) ok = can(rightAt(a, { year: e.year || undefined }), need);
  const r = kind === "component" ? componentRight(a, g, e as Entity<"component">) : rightAt(a, { year: e.year, sections: kind === "section" ? pathOf(g, id) : [] });
  if (!ok || r.agent) throw new WorkspaceError("This record is not available.", a.owner || ok ? 403 : 404);
  return { e, r, g };
}
export async function history(a: Actor, kind: Kind, id: string, db?: DB) {
  const d = await workspaceDb(db), { e, r } = await entityRight(d, a, kind, id, "view");
  const rows = await all<{ revision: number; body: string; archived: number; reason: string; actor: string; at: string }>(d, "SELECT revision,body,archived,reason,actor,at FROM mdw_revisions WHERE kind=? AND entity=? ORDER BY revision DESC LIMIT 60", kind, id);
  // View-only people see approved versions, and an older financial version never opens for someone without that access.
  const approved = new Set((await all<{ bundle: string }>(d, "SELECT bundle FROM mdw_approvals WHERE state='approved' AND instr(bundle,?)>0", `"${id}"`)).flatMap((x) => (JSON.parse(x.bundle) as { id: string; revision: number }[]).filter((b) => b.id === id).map((b) => b.revision)));
  return rows.map((v) => ({ ...v, archived: !!v.archived, body: JSON.parse(v.body) as { sensitive?: boolean }, approved: approved.has(v.revision), current: v.revision === e.revision })).filter((v) => (can(r, "edit") || v.approved) && (a.owner || r.sensitive || !v.body.sensitive));
}
export async function activity(a: Actor, year: number, db?: DB) {
  const d = await workspaceDb(db);
  if (!can(rightAt(a, { year }), "manage")) throw new WorkspaceError("The year's activity needs manage access.", 403);
  const [edits, events] = await Promise.all([all<{ kind: string; entity: string; revision: number; reason: string; actor: string; at: string }>(d, "SELECT kind,entity,revision,reason,actor,at FROM mdw_revisions WHERE year=? ORDER BY at DESC LIMIT 80", year), all<{ action: string; entity: string; detail: string; actor: string; at: string }>(d, "SELECT action,entity,detail,actor,at FROM mdw_audit WHERE year IN (0,?) ORDER BY at DESC LIMIT 80", year)]);
  return { edits, events };
}

// ---------- Approvals and comments ----------
type Bundle = { kind: "section" | "component" | "dataset"; id: string; revision: number }[];
/** Submits exact versions: a section with everything in it, or one component with its data. */
export async function requestApproval(a: Actor, input: { kind: Kind; id: string; revision: number; owner?: string; deadline?: string; message?: string }, db?: DB) {
  const d = await workspaceDb(db);
  if (input.kind !== "section" && input.kind !== "component") throw new WorkspaceError("Submit a section or a component.");
  const { e } = await entityRight(d, a, input.kind, input.id, "edit");
  if (e.revision !== input.revision) throw clash();
  if (input.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(input.deadline)) throw new WorkspaceError("The deadline must be a date.");
  const comps = input.kind === "component" ? [e as Entity<"component">] : await listKind(d, "component", "scope=? AND archived=0", input.id), sets = await byIds(d, "dataset", comps.map((c) => c.body.dataset).filter(Boolean));
  if (!a.owner && comps.length) { const g = await ground(d, [e.year]), data = new Map(sets.map((s) => [s.id, s])); if (comps.some((c) => !visible(a, g, c, data.get(c.body.dataset)))) throw new WorkspaceError("This section holds items you cannot see. Submit its components one by one.", 403); }
  const bundle: Bundle = [...(input.kind === "section" ? [{ kind: "section" as const, id: e.id, revision: e.revision }] : []), ...comps.map((c) => ({ kind: "component" as const, id: c.id, revision: c.revision })), ...sets.map((s) => ({ kind: "dataset" as const, id: s.id, revision: s.revision }))];
  const at = new Date().toISOString(), id = newId("APR");
  try {
    await d.batch([d.prepare("INSERT INTO mdw_approvals (id,kind,entity,year,revision,bundle,state,owner,deadline,message,requested_by,requested_at) VALUES (?,?,?,?,?,?,'open',?,?,?,?,?)").bind(id, input.kind, e.id, e.year, e.revision, JSON.stringify(bundle), String(input.owner || "").trim().toLowerCase().slice(0, 160), input.deadline || "", String(input.message || "").slice(0, 1500), a.email, at), ...bundle.flatMap((b) => [insist(d, `(SELECT revision FROM ${TABLE[b.kind]} WHERE id=?)=?`, b.id, b.revision), d.prepare(`UPDATE ${TABLE[b.kind]} SET status='review' WHERE id=? AND revision=?`).bind(b.id, b.revision)]), audit(d, e.year, "approval requested", e.id, { id, revision: e.revision }, a.email, at)]);
  } catch (x) { if (/UNIQUE/i.test(String(x))) throw new WorkspaceError("This is already waiting for approval.", 409); if (/NOT NULL/i.test(String(x))) throw clash(); throw x; }
  return { id };
}
export async function decide(a: Actor, input: { id: string; decision: "approved" | "changes" | "cancelled"; comment?: string }, db?: DB) {
  const d = await workspaceDb(db), r = await d.prepare("SELECT * FROM mdw_approvals WHERE id=?").bind(input.id).first<{ kind: Kind; entity: string; year: number; revision: number; bundle: string; state: string; requested_by: string; owner: string }>();
  if (!r) throw new WorkspaceError("This request does not exist.", 404);
  if (!["approved", "changes", "cancelled"].includes(input.decision)) throw new WorkspaceError("Choose a decision.");
  const comment = String(input.comment || "").trim().slice(0, 3000);
  if (input.decision === "cancelled" ? r.requested_by !== a.email && !a.owner : false) throw new WorkspaceError("Only the person who asked can withdraw this.", 403);
  if (input.decision !== "cancelled") await entityRight(d, a, r.kind, r.entity, "approve");
  // Nobody decides their own request, whatever approval access they hold. An Admin is the standing override, as for withdrawing and for a named approver.
  if (input.decision !== "cancelled" && !a.owner && r.requested_by.trim().toLowerCase() === a.email.trim().toLowerCase()) throw new WorkspaceError("You cannot decide your own request. Someone else with approval access must.", 403);
  if (input.decision !== "cancelled" && r.owner && r.owner !== a.email && !a.owner) throw new WorkspaceError("This decision belongs to " + r.owner + ".", 403);
  if (input.decision === "changes" && !comment) throw new WorkspaceError("Say what needs to change.");
  if (r.state !== "open") throw new WorkspaceError(r.state === "superseded" ? "A newer version exists. Ask for a new request." : "This request was already decided.", 409);
  const bundle = JSON.parse(r.bundle) as Bundle, at = new Date().toISOString(), to = input.decision === "approved" ? "approved" : input.decision === "changes" ? "changes" : "draft";
  await commit(d, [insist(d, "(SELECT state FROM mdw_approvals WHERE id=?)='open'", input.id), ...bundle.flatMap((b) => [insist(d, `(SELECT revision FROM ${TABLE[b.kind]} WHERE id=?)=?`, b.id, b.revision), d.prepare(`UPDATE ${TABLE[b.kind]} SET status=?${to === "approved" ? ",approved_rev=revision" : ""} WHERE id=?`).bind(to, b.id)]), d.prepare("UPDATE mdw_approvals SET state=?,decided_by=?,decided_at=?,comment=? WHERE id=?").bind(input.decision, a.email, at, comment, input.id), audit(d, r.year, "approval " + input.decision, r.entity, { id: input.id, revision: r.revision }, a.email, at)]);
  return { ok: true };
}
/** Approved → Active, and back. Only a version that is approved right now can become the active direction. */
export async function activate(a: Actor, input: { kind: Kind; id: string; active: boolean }, db?: DB) {
  const d = await workspaceDb(db);
  if (input.kind !== "section" && input.kind !== "component") throw new WorkspaceError("Choose a section or a component.");
  const { e } = await entityRight(d, a, input.kind, input.id, "approve"), from = input.active ? "approved" : "active", to = input.active ? "active" : "approved", at = new Date().toISOString();
  if (e.status !== from) throw new WorkspaceError(input.active ? "Approve this version before making it active." : "This is not active.", 409);
  await commit(d, [d.prepare(`UPDATE ${TABLE[input.kind]} SET status=? WHERE id=? AND revision=? AND status=?`).bind(to, e.id, e.revision, from), insist(d, `(SELECT status FROM ${TABLE[input.kind]} WHERE id=?)=?`, e.id, to), audit(d, e.year, input.active ? "made active" : "no longer active", e.id, { revision: e.revision }, a.email, at)]);
  return { ok: true };
}
export async function approvals(a: Actor, year: number, db?: DB) {
  const d = await workspaceDb(db), rows = await all<{ id: string; kind: Kind; entity: string; year: number; revision: number; state: string; owner: string; deadline: string; message: string; requested_by: string; requested_at: string; decided_by: string; decided_at: string; comment: string }>(d, "SELECT id,kind,entity,year,revision,state,owner,deadline,message,requested_by,requested_at,decided_by,decided_at,comment FROM mdw_approvals WHERE year=? ORDER BY requested_at DESC LIMIT 200", year), out = [];
  for (const r of rows) try { const { e } = await entityRight(d, a, r.kind, r.entity, "view"); out.push({ ...r, title: r.kind === "section" ? (e as Entity<"section">).body.name : (e as Entity<"component">).body.title || get((e as Entity<"component">).body.type).name, section: r.kind === "section" ? r.entity : (e as Entity<"component">).body.section }); } catch { /* not visible to this person */ }
  return out;
}
export async function comments(a: Actor, kind: Kind, id: string, db?: DB) { const d = await workspaceDb(db); await entityRight(d, a, kind, id, "view"); return all<{ id: string; revision: number; text: string; actor: string; at: string; resolved_by: string; resolved_at: string }>(d, "SELECT id,revision,text,actor,at,resolved_by,resolved_at FROM mdw_comments WHERE kind=? AND entity=? ORDER BY at", kind, id); }
export async function comment(a: Actor, input: { kind: Kind; id: string; text?: string; resolve?: string }, db?: DB) {
  const d = await workspaceDb(db), { e } = await entityRight(d, a, input.kind, input.id, "view"), at = new Date().toISOString(), text = String(input.text || "").trim().slice(0, 3000);
  if (input.resolve) { const c = await d.prepare("SELECT actor FROM mdw_comments WHERE id=? AND entity=?").bind(input.resolve, e.id).first<{ actor: string }>(); if (!c) throw new WorkspaceError("This comment does not exist.", 404); if (c.actor !== a.email) await entityRight(d, a, input.kind, input.id, "edit"); await d.prepare("UPDATE mdw_comments SET resolved_by=?,resolved_at=? WHERE id=?").bind(a.email, at, input.resolve).run(); }
  else { if (!text) throw new WorkspaceError("Write a comment."); await d.prepare("INSERT INTO mdw_comments (id,kind,entity,year,revision,text,actor,at) VALUES (?,?,?,?,?,?,?,?)").bind(newId("COM"), input.kind, e.id, e.year, e.revision, text, a.email, at).run(); }
  return comments(a, input.kind, input.id, d);
}

// ---------- Access management ----------
const manager = (a: Actor) => { if (!can(rightAt(a, {}), "manage")) throw new WorkspaceError("Access settings need manage access to the whole module.", 403); };
export async function access(a: Actor, db?: DB) { manager(a); return grantsOf(await workspaceDb(db)); }
export async function setGrant(a: Actor, input: Partial<Grant> & { remove?: boolean }, db?: DB) {
  manager(a);
  const d = await workspaceDb(db), at = new Date().toISOString();
  if (input.remove) { const [g] = await grantsOf(d, "id=?", String(input.id)); if (g) await d.batch([d.prepare("DELETE FROM mdw_grants WHERE id=?").bind(g.id), audit(d, 0, "access removed", g.who, g, a.email, at)]); return access(a, d); }
  const who = String(input.who || "").trim().toLowerCase(), level = LEVELS.find((l) => l === input.level), scope = SCOPES.find((s) => s === input.scope), target = scope === "module" ? "" : String(input.target || "").slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who) || !level || !scope || (scope !== "module" && !target)) throw new WorkspaceError("Give an email address, a level and where it applies.");
  if (who === a.email) throw new WorkspaceError("You cannot change your own access.");
  if (level === "manage" && !a.owner) throw new WorkspaceError("Only an Admin can give manage access.", 403);
  // A manager hands out only what they hold themselves: no level above their own, and financial figures only if they see them.
  const own = rightAt(a, {});
  if (LEVELS.indexOf(level) > LEVELS.indexOf(own.level)) throw new WorkspaceError("You cannot give more access than you have yourself.", 403);
  if (input.sensitive && !own.sensitive) throw new WorkspaceError("You cannot give access to financial figures you do not have yourself.", 403);
  await d.batch([d.prepare("INSERT INTO mdw_grants (id,who,role,level,sensitive,scope,target,note,created_at,created_by) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(who,scope,target) DO UPDATE SET role=excluded.role,level=excluded.level,sensitive=excluded.sensitive,note=excluded.note,created_at=excluded.created_at,created_by=excluded.created_by").bind(newId("GRA"), who, String(input.role || "Custom").slice(0, 60), level, input.sensitive ? 1 : 0, scope, target, String(input.note || "").slice(0, 400), at, a.email), audit(d, 0, "access given", who, { level, scope, target, sensitive: !!input.sensitive, role: input.role }, a.email, at)]);
  return access(a, d);
}

// ---------- Years ----------
export type Carry = "content" | "structure" | "skip";
export type NewYear = { year: number; from?: number; title?: string; sections?: Record<string, Carry>; without?: string[]; preview?: boolean; requestId?: string };
const RESULTS = new Set(["executive", "budget", "performance", "insights"]);
export async function createYear(a: Actor, input: NewYear, db?: DB) {
  const d = await workspaceDb(db), year = Number(input.year), at = new Date().toISOString();
  if (!can(rightAt(a, {}), "manage", true)) throw new WorkspaceError("Creating a year needs manage access to the whole module.", 403);
  if (!Number.isInteger(year) || year < 2000 || year > 2099) throw new WorkspaceError("Choose a year between 2000 and 2099.");
  if ((await byIds(d, "plan", [planId(year)])).length) throw new WorkspaceError(`${year} already exists. Nothing was changed.`, 409);
  const sql: D1PreparedStatement[] = [], report: { section: string; item: string; result: "copied" | "shared file" | "emptied" | "left out" }[] = [], put = (kind: Kind, id: string, body: Bodies[Kind], reason: string) => { write(d, sql, kind, id, year, body, false, undefined, reason, a.email, at); };
  const from = input.from ? await ground(d, [input.from]) : null, source = input.from ? from!.plans.get(input.from)?.body : undefined, why = input.from ? `Started from ${input.from}` : "Started from the standard template";
  if (input.from && !source) throw new WorkspaceError(`There is no plan for ${input.from}.`, 404);
  put("plan", planId(year), { year, title: input.title?.trim() || "Marketing direction " + year, subtitle: "", label: "Draft", locked: false }, why);
  SECTIONS.forEach((s, i) => { const old = source ? from!.sections.get(sectionId(input.from!, s.key)) : undefined; put("section", sectionId(year, s.key), { key: s.key, parent: "", name: old?.body.name || s.name, intro: "", ord: old?.body.ord ?? (i + 1) * 10, hidden: old?.body.hidden || false, sensitive: old?.body.sensitive || false }, why); });
  if (source) {
    const old = input.from!, rename = new Map(SECTIONS.map((s) => [sectionId(old, s.key), sectionId(year, s.key)])), list = [...from!.sections.values()].filter((s) => !s.archived).sort((x, y) => pathOf(from!, x.id).length - pathOf(from!, y.id).length);
    const plan = (id: string): Carry => { for (const s of pathOf(from!, id)) if (input.sections?.[s]) return input.sections[s]; return "structure"; };
    for (const s of list) { const mode = plan(s.id); if (s.body.key !== "custom") continue; if (mode === "skip") { report.push({ section: s.body.name, item: "Whole subsection", result: "left out" }); continue; } if (s.body.parent && !rename.has(s.body.parent)) continue; const id = newId("SEC"); rename.set(s.id, id); put("section", id, { ...s.body, parent: rename.get(s.body.parent) || "", intro: mode === "content" ? s.body.intro : "" }, why); report.push({ section: s.body.name, item: "Introduction", result: mode === "content" ? "copied" : "emptied" }); }
    const comps = (await listKind(d, "component", "year=? AND archived=0", old)).sort((x, y) => Number(!!x.body.parent) - Number(!!y.body.parent)), sets = new Map((await listKind(d, "dataset", "year=? AND archived=0", old)).map((x) => [x.id, x.body])), copied = new Map<string, string>(), ids = new Map<string, string>();
    for (const c of comps) {
      const mode = plan(c.body.section), home = rename.get(c.body.section), name = from!.sections.get(c.body.section)?.body.name || "", def = get(c.body.type), label = c.body.title || def.name;
      if (!home || mode === "skip" || input.without?.includes(c.id)) { report.push({ section: name, item: label, result: "left out" }); continue; }
      const top = from!.sections.get(pathOf(from!, c.body.section).at(-1)!)?.body.key || "", results = def.group === "Metrics" || def.group === "Charts" || c.body.sensitive || sectionSensitive(from!, c.body.section) || RESULTS.has(top) || !!sets.get(c.body.dataset)?.sensitive;
      const keep = mode === "content" && !results, id = newId("CMP"); let content: Content = c.body.content;
      if (!keep) content = def.group === "Metrics" ? { items: ((content.items as Content[]) || []).map(({ metric, label: l, period, basis, unit }) => ({ metric, label: l, period, basis, unit })) } : def.needs === "dataset" ? content : def.make();
      let dataset = "";
      if (c.body.dataset) { dataset = copied.get(c.body.dataset) || ""; const set = sets.get(c.body.dataset); if (!dataset && set) { dataset = newId("DAT"); copied.set(c.body.dataset, dataset); const first = set.columns[0]?.id; put("dataset", dataset, keep ? set : { ...set, rows: set.rows.map((r) => ({ id: r.id, cells: Object.fromEntries(Object.entries(r.cells).filter(([k, v]) => k === first || (typeof v === "string" && v.startsWith("=")))) })), source: { type: "manual", verification: "unverified" } }, why); } }
      ids.set(c.id, id);
      const raw = { ...c.body, section: home, parent: ids.get(c.body.parent) || "", content, dataset, note: keep ? c.body.note : "", source: keep ? c.body.source : { type: "manual" } } as unknown as Record<string, unknown>;
      put("component", id, cleanBody("component", raw, year, cleanComponent), why);
      report.push({ section: name, item: label, result: keep ? (mediaIn(c.body).length ? "shared file" : "copied") : "emptied" });
    }
  }
  const summary = { year, from: input.from || null, report, targets: 0, actuals: 0, records: sql.length / 2 };
  if (input.preview) return summary;
  sql.push(audit(d, year, "year created", planId(year), { from: input.from || null }, a.email, at));
  await commit(d, sql);
  return summary;
}

// ---------- Moving the earlier dashboards ----------
export async function legacyBoards(db?: DB) {
  const d = await workspaceDb(db);
  if (!(await d.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='md_boards'").first())) return [];
  return all<{ year: number; rev: number; updated: string; actor: string }>(d, "SELECT year,rev,updated,actor FROM md_boards ORDER BY year,rev");
}
export async function legacyBoard(year: number, rev: number, db?: DB) { const r = await (await workspaceDb(db)).prepare("SELECT body,updated FROM md_boards WHERE year=? AND rev=?").bind(year, rev).first<{ body: string; updated: string }>(); return r ? { board: JSON.parse(r.body) as Board, updated: r.updated } : null; }
/** Dry run by default. Refuses to write when any word is unaccounted for, and never touches a year that already has a plan. */
export async function migrateLegacy(a: Actor, write_: boolean, db?: DB) {
  if (!a.owner) throw new WorkspaceError("Only an Admin can move the earlier dashboards.", 403);
  const d = await workspaceDb(db), boards = await legacyBoards(d), out = [];
  for (const year of [...new Set(boards.map((b) => b.year))]) {
    const rev = Math.max(...boards.filter((b) => b.year === year).map((b) => b.rev)), saved = (await legacyBoard(year, rev, d))!, board = validBoard(saved.board, year), done = (await byIds(d, "plan", [planId(year)])).length > 0;
    if (!board) { out.push({ year, rev, done, error: "The saved dashboard did not pass its own checks. Nothing was moved." }); continue; }
    const images = (await all<{ page: number; n: number; h: string }>(d, "SELECT page,length(bytes) AS n,hex(substr(bytes,1,30)) AS h FROM md_figures WHERE year=? AND rev=? ORDER BY page", year, rev)).map((x) => ({ page: x.page, bytes: x.n, ...webpSize(x.h) }));
    const built = buildLegacy(year, rev, board, images, saved.updated), lost = board.pages.length - images.length;
    let moved = false;
    if (write_ && !done) {
      if (built.coverage.missing.length || lost) throw new WorkspaceError(`${year} was not moved: ${built.coverage.missing.length} texts and ${lost} images are unaccounted for.`, 409, built.coverage);
      const sql: D1PreparedStatement[] = [], at = new Date().toISOString();
      for (const c of built.changes) write(d, sql, c.kind, c.id, year, cleanBody(c.kind, c.body, year, cleanComponent), false, undefined, `Moved from dashboard revision ${rev}`, a.email, at);
      sql.push(insist(d, "(SELECT MAX(rev) FROM md_boards WHERE year=?)=?", year, rev), audit(d, year, "dashboard moved", planId(year), { rev, coverage: { ...built.coverage, missing: 0 } }, a.email, at));
      await commit(d, sql); moved = true;
    }
    out.push({ year, rev, done: done || moved, moved, images: images.length, coverage: built.coverage, map: built.map, records: built.changes.length });
  }
  return out;
}

// ---------- Approved knowledge for AI agents and other readers ----------
/** Only approved or active versions, permission-checked, with sources. There is no write path from here. */
export async function knowledge(a: Actor, year: number, db?: DB) {
  const d = await workspaceDb(db), reader: Actor = a, g = await ground(d, [year]), out = [];
  const comps = (await listKind(d, "component", "year=? AND archived=0 AND approved_rev>0", year)), sets = new Map((await byIds(d, "dataset", comps.map((c) => c.body.dataset).filter(Boolean))).map((s) => [s.id, s]));
  for (const c of comps) if (visible(reader, g, c, sets.get(c.body.dataset)) && !c.body.hidden) {
    const v = await d.prepare("SELECT body FROM mdw_revisions WHERE kind='component' AND entity=? AND revision=?").bind(c.id, c.approvedRev).first<{ body: string }>(), body = JSON.parse(v!.body) as Component, s = sets.get(body.dataset);
    if (!visible(reader, g, { id: c.id, year, body }, s)) continue;
    const sv = s?.approvedRev ? await d.prepare("SELECT body FROM mdw_revisions WHERE kind='dataset' AND entity=? AND revision=?").bind(s.id, s.approvedRev).first<{ body: string }>() : null, path = pathOf(g, body.section);
    out.push({ id: c.id, revision: c.approvedRev, status: c.status === "active" ? "active" : "approved", topic: g.sections.get(path.at(-1)!)?.body.key, section: path.map((p) => g.sections.get(p)?.body.name).reverse(), type: body.type, title: body.title, note: body.note, content: body.content, data: sv ? JSON.parse(sv.body) : undefined, source: body.source });
  }
  return { year, readOnly: true, items: out };
}
export const isComponentType = has;
