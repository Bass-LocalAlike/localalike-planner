import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { DEFAULTS, PricingError, type Kind, type Rec, type Settings, type Status } from "./model";

type DB = D1Database;
// Additive tables only, prefixed pp_. Every save writes a version row in the same transaction, and the version's key is what refuses a
// stale save, so a change to several records either lands completely or not at all.
export const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS pp_records (id TEXT PRIMARY KEY,kind TEXT NOT NULL,parent TEXT REFERENCES pp_records(id),name TEXT NOT NULL,status TEXT NOT NULL,data TEXT NOT NULL,revision INTEGER NOT NULL,created_at TEXT NOT NULL,created_by TEXT NOT NULL,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS pp_records_kind ON pp_records(kind,status)",
  "CREATE INDEX IF NOT EXISTS pp_records_parent ON pp_records(parent)",
  "CREATE TABLE IF NOT EXISTS pp_versions (record_id TEXT NOT NULL REFERENCES pp_records(id),revision INTEGER NOT NULL,name TEXT NOT NULL,status TEXT NOT NULL,data TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL,PRIMARY KEY(record_id,revision))",
  "CREATE INDEX IF NOT EXISTS pp_versions_at ON pp_versions(at)",
  "CREATE TABLE IF NOT EXISTS pp_snapshots (id TEXT PRIMARY KEY,record_id TEXT NOT NULL REFERENCES pp_records(id),layer TEXT NOT NULL,no INTEGER NOT NULL,data TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL,UNIQUE(record_id,layer,no))",
  "CREATE TRIGGER IF NOT EXISTS pp_snapshots_keep BEFORE UPDATE ON pp_snapshots BEGIN SELECT RAISE(ABORT,'A finished price record cannot change.'); END",
  "CREATE TRIGGER IF NOT EXISTS pp_snapshots_hold BEFORE DELETE ON pp_snapshots BEGIN SELECT RAISE(ABORT,'A finished price record cannot be removed.'); END",
  "CREATE TABLE IF NOT EXISTS pp_ledger (id TEXT PRIMARY KEY,source TEXT NOT NULL,sheet TEXT NOT NULL,range TEXT NOT NULL,label TEXT NOT NULL,vals TEXT NOT NULL,formula TEXT NOT NULL,record_id TEXT NOT NULL,destination TEXT NOT NULL,field TEXT NOT NULL,how TEXT NOT NULL,result TEXT NOT NULL,reason TEXT NOT NULL,at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS pp_ledger_place ON pp_ledger(source,sheet,result)",
  "CREATE TABLE IF NOT EXISTS pp_imports (id TEXT PRIMARY KEY,files TEXT NOT NULL,counts TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS pp_receipts (id TEXT PRIMARY KEY,actor TEXT NOT NULL,result TEXT NOT NULL,at TEXT NOT NULL)",
];
export async function pricingDb(db: DB | undefined = env.DB as DB | undefined): Promise<DB> {
  if (!db) throw new PricingError("Pricing storage is unavailable.", 503);
  await oncePerDatabase(db, "products-pricing-v1", () => db.batch(SCHEMA.map((s) => db.prepare(s)))); return db;
}
type Row = { id: string; kind: Kind; parent: string | null; name: string; status: Status; data: string; revision: number; created_at: string; created_by: string; updated_at: string; updated_by: string };
const toRec = <T,>(r: Row): Rec<T> => ({ id: r.id, kind: r.kind, parent: r.parent || "", name: r.name, status: r.status, data: JSON.parse(r.data) as T, revision: r.revision, createdAt: r.created_at, createdBy: r.created_by, updatedAt: r.updated_at, updatedBy: r.updated_by });
export const SETTINGS_ID = "PSET-GLOBAL";
export async function read<T>(id: string, db?: DB): Promise<Rec<T> | null> { const d = await pricingDb(db), r = await d.prepare("SELECT * FROM pp_records WHERE id=?").bind(id).first<Row>(); return r ? toRec<T>(r) : null; }
export async function need<T>(id: unknown, kind: Kind, db?: DB): Promise<Rec<T>> { const r = typeof id === "string" ? await read<T>(id, db) : null; if (!r || r.kind !== kind) throw new PricingError("This record no longer exists. Reload the page.", 404); return r; }
export async function list(db?: DB, kinds?: Kind[]): Promise<Rec[]> {
  const d = await pricingDb(db), where = kinds ? `WHERE kind IN (${kinds.map(() => "?").join(",")})` : ""; return ((await d.prepare(`SELECT * FROM pp_records ${where} ORDER BY created_at,id`).bind(...(kinds || [])).all<Row>()).results || []).map((r) => toRec(r));
}
export async function settings(db?: DB): Promise<Rec<Settings>> {
  const r = await read<Settings>(SETTINGS_ID, db); if (r) return { ...r, data: { ...DEFAULTS, ...r.data, policy: { ...DEFAULTS.policy, ...r.data.policy }, triggers: { ...DEFAULTS.triggers, ...r.data.triggers } } };
  return { id: SETTINGS_ID, kind: "settings", parent: "", name: "Pricing settings", status: "active", data: DEFAULTS, revision: 0, createdAt: "", createdBy: "", updatedAt: "", updatedBy: "" };
}
export async function history(id: string, db?: DB) { const d = await pricingDb(db); return ((await d.prepare("SELECT revision,name,status,data,reason,actor,at FROM pp_versions WHERE record_id=? ORDER BY revision DESC LIMIT 60").bind(id).all<{ revision: number; name: string; status: Status; data: string; reason: string; actor: string; at: string }>()).results || []).map((v) => ({ ...v, data: JSON.parse(v.data) as unknown })); }
export async function recent(db?: DB, limit = 60) { const d = await pricingDb(db); return (await d.prepare("SELECT v.record_id AS id,r.kind,v.revision,v.name,v.status,v.reason,v.actor,v.at FROM pp_versions v JOIN pp_records r ON r.id=v.record_id ORDER BY v.at DESC,v.record_id LIMIT ?").bind(limit).all<{ id: string; kind: Kind; revision: number; name: string; status: Status; reason: string; actor: string; at: string }>()).results || []; }
export async function snapshot(id: string, db?: DB) { const d = await pricingDb(db), r = await d.prepare("SELECT * FROM pp_snapshots WHERE id=?").bind(id).first<{ id: string; record_id: string; layer: string; no: number; data: string; actor: string; at: string }>(); return r ? { ...r, data: JSON.parse(r.data) as Record<string, unknown> } : null; }
export async function receipt(id: string, db?: DB) { const d = await pricingDb(db), r = await d.prepare("SELECT actor,result FROM pp_receipts WHERE id=?").bind(id).first<{ actor: string; result: string }>(); return r ? { actor: r.actor, result: JSON.parse(r.result) as { ids: string[] } } : null; }

export type Write = { rec: Rec; /** Stored revision, 0 for a new record. */ was: number; reason: string };
export type Snap = { id: string; record: string; layer: string; no: number; data: unknown };
/** Saves everything or nothing. A record changed by someone else in the meantime stops the whole change. */
export async function commit(actor: string, writes: Write[], o: { mutation?: string; snaps?: Snap[]; extra?: D1PreparedStatement[]; db?: DB } = {}) {
  const d = await pricingDb(o.db), at = new Date().toISOString(), sql: D1PreparedStatement[] = [];
  if (o.mutation) sql.push(d.prepare("INSERT INTO pp_receipts (id,actor,result,at) VALUES (?,?,?,?)").bind(o.mutation, actor, JSON.stringify({ ids: writes.map((w) => w.rec.id) }), at));
  for (const { rec: r, was, reason } of writes) {
    const json = JSON.stringify(r.data); if (json.length > 1_500_000) throw new PricingError("This record is too large to save.", 413);
    if (was) sql.push(d.prepare("UPDATE pp_records SET parent=?,name=?,status=?,data=?,revision=?,updated_at=?,updated_by=? WHERE id=? AND revision=?").bind(r.parent || null, r.name, r.status, json, was + 1, at, actor, r.id, was));
    else sql.push(d.prepare("INSERT INTO pp_records (id,kind,parent,name,status,data,revision,created_at,created_by,updated_at,updated_by) VALUES (?,?,?,?,?,?,1,?,?,?,?)").bind(r.id, r.kind, r.parent || null, r.name, r.status, json, at, actor, at, actor));
    sql.push(d.prepare("INSERT INTO pp_versions (record_id,revision,name,status,data,reason,actor,at) VALUES (?,?,?,?,?,?,?,?)").bind(r.id, was + 1, r.name, r.status, json, reason.slice(0, 1000), actor, at));
  }
  for (const s of o.snaps || []) sql.push(d.prepare("INSERT INTO pp_snapshots (id,record_id,layer,no,data,actor,at) VALUES (?,?,?,?,?,?,?)").bind(s.id, s.record, s.layer, s.no, JSON.stringify(s.data), actor, at));
  try { await d.batch([...sql, ...(o.extra || [])]); } catch (e) {
    const m = String(e instanceof Error ? e.message : e); if (o.mutation && /pp_receipts/.test(m)) return { replay: true };
    if (/UNIQUE|PRIMARY KEY/i.test(m)) throw new PricingError("Someone else changed this at the same time. Reload to see their version; your draft is kept.", 409);
    if (/FOREIGN KEY/i.test(m)) throw new PricingError("This is linked to a record that no longer exists.", 409); throw e;
  }
  return { replay: false };
}

export type LedgerRow = { id: string; source: string; sheet: string; range: string; label: string; vals: string; formula: string; record_id: string; destination: string; field: string; how: string; result: string; reason: string };
/** One bound value per 200 rows, so the 100-value limit is never reached. Rows already kept are left as they are. */
export function ledgerInserts(d: DB, rows: LedgerRow[], at: string) { const out: D1PreparedStatement[] = [], cols = ["id", "source", "sheet", "range", "label", "vals", "formula", "record_id", "destination", "field", "how", "result", "reason"]; for (let i = 0; i < rows.length; i += 200) out.push(d.prepare(`INSERT OR IGNORE INTO pp_ledger (${cols.join(",")},at) SELECT ${cols.map((c) => `json_extract(value,'$.${c}')`).join(",")},? FROM json_each(?)`).bind(at, JSON.stringify(rows.slice(i, i + 200)))); return out; }
export async function ledger(q: { source?: string; result?: string; search?: string; page?: number }, db?: DB) {
  const d = await pricingDb(db), where: string[] = [], v: unknown[] = []; if (q.source) { where.push("source=?"); v.push(q.source); } if (q.result) { where.push("result=?"); v.push(q.result); } if (q.search) { where.push("(instr(lower(destination),?)>0 OR instr(lower(label),?)>0 OR instr(lower(range),?)>0)"); const s = q.search.toLowerCase().slice(0, 80); v.push(s, s, s); }
  const w = where.length ? "WHERE " + where.join(" AND ") : "", size = 50, page = Math.max(0, q.page || 0), [rows, total, sums, runs] = await Promise.all([d.prepare(`SELECT * FROM pp_ledger ${w} ORDER BY source,sheet,rowid LIMIT ? OFFSET ?`).bind(...v, size, page * size).all<LedgerRow>(), d.prepare(`SELECT count(*) AS n FROM pp_ledger ${w}`).bind(...v).first<{ n: number }>(), d.prepare("SELECT source,sheet,result,count(*) AS n FROM pp_ledger GROUP BY source,sheet,result").all<{ source: string; sheet: string; result: string; n: number }>(), d.prepare("SELECT * FROM pp_imports ORDER BY at DESC LIMIT 20").all<{ id: string; files: string; counts: string; actor: string; at: string }>()]);
  return { rows: (rows.results || []).map((r) => ({ ...r, vals: JSON.parse(r.vals) as unknown[] })), total: total?.n || 0, page, size, sums: sums.results || [], runs: (runs.results || []).map((r) => ({ ...r, files: JSON.parse(r.files) as unknown, counts: JSON.parse(r.counts) as Record<string, number> })) };
}
