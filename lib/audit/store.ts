// The audit log's table. Rows are only ever added: there is no function here that changes or deletes one.
import { oncePerDatabase } from "../once-per-database";
import type { Category } from "./routes";

/** The part of D1 used here, so the worker entry, the application and the tests can each hand over their own. */
export type Database = Pick<D1Database, "prepare" | "batch">;
export type Outcome = "ok" | "refused" | "failed";
export type Entry = {
  at: string; email: string; name: string; department: string; category: Category; label: string; labelTh: string;
  action: string; method: string; path: string; recordId: string; recordName: string; fields: string[]; status: number; outcome: Outcome;
};
export type Row = Entry & { id: number };

/** Kept as the department of people who are not on our team, and of a colleague whose profile has none. */
export const OUTSIDE = "Outside collaborators", UNASSIGNED = "Unassigned";
export const PAGE_SIZE = 50;
const QUIET_MINUTES = 10;

export const ready = (db: Database) => oncePerDatabase(db, "audit_log_v1", () => db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT,at TEXT NOT NULL,email TEXT NOT NULL,name TEXT NOT NULL,department TEXT NOT NULL,category TEXT NOT NULL,label TEXT NOT NULL,label_th TEXT NOT NULL,action TEXT NOT NULL,method TEXT NOT NULL,path TEXT NOT NULL,record_id TEXT NOT NULL,record_name TEXT NOT NULL,fields TEXT NOT NULL,status INTEGER NOT NULL,outcome TEXT NOT NULL)"),
  // One for the whole list and one for each filter, every one in time order, so a page is read without sorting.
  db.prepare("CREATE INDEX IF NOT EXISTS audit_log_at ON audit_log(at)"),
  db.prepare("CREATE INDEX IF NOT EXISTS audit_log_email ON audit_log(email,at)"),
  db.prepare("CREATE INDEX IF NOT EXISTS audit_log_department ON audit_log(department,at)"),
  db.prepare("CREATE INDEX IF NOT EXISTS audit_log_category ON audit_log(category,at)"),
]));

/** `quiet` is for work that saves itself while someone types: the same save again within ten minutes adds nothing. */
export async function add(db: Database, entry: Entry, quiet = false): Promise<void> {
  await ready(db);
  const values = [entry.at, entry.email, entry.name, entry.department, entry.category, entry.label, entry.labelTh, entry.action, entry.method, entry.path, entry.recordId, entry.recordName, entry.fields.join(", "), entry.status, entry.outcome];
  const insert = `INSERT INTO audit_log (at,email,name,department,category,label,label_th,action,method,path,record_id,record_name,fields,status,outcome) SELECT ${values.map(() => "?").join(",")}`;
  if (!quiet) { await db.prepare(insert).bind(...values).run(); return; }
  const since = new Date(Date.parse(entry.at) - QUIET_MINUTES * 60_000).toISOString();
  await db.prepare(insert + " WHERE NOT EXISTS (SELECT 1 FROM audit_log WHERE email=? AND at>? AND path=? AND action=? AND record_id=? AND outcome=?)")
    .bind(...values, entry.email, since, entry.path, entry.action, entry.recordId, entry.outcome).run();
}

export type Filters = { person: string; department: string; category: string; from: string; to: string; q: string; page: number };
/** A day in Bangkok as the moment it starts, `plus` days later. */
function startOf(value: string, plus = 0): string {
  const at = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value + "T00:00:00+07:00") : NaN;
  return Number.isNaN(at) ? "" : new Date(at + plus * 86_400_000).toISOString();
}
const SEARCHED = "(label||' '||label_th||' '||action||' '||path||' '||record_id||' '||record_name||' '||name||' '||email||' '||fields)";

export function conditions(f: Omit<Filters, "page">): { where: string; values: string[] } {
  const parts: string[] = [], values: string[] = [];
  const when = (sql: string, value: string) => { if (value) { parts.push(sql); values.push(value); } };
  when("email=?", f.person.trim().toLowerCase());
  when("department=?", f.department);
  when("category=?", f.category);
  when("at>=?", startOf(f.from));
  when("at<?", startOf(f.to, 1));
  for (const term of f.q.trim().split(/\s+/).filter(Boolean).slice(0, 5)) when(SEARCHED + " LIKE ? ESCAPE '\\'", "%" + term.slice(0, 40).replace(/[\\%_]/g, "\\$&") + "%");
  return { where: parts.length ? " WHERE " + parts.join(" AND ") : "", values };
}

const COLUMNS = "id,at,email,name,department,category,label,label_th AS labelTh,action,method,path,record_id AS recordId,record_name AS recordName,fields,status,outcome";
export const listSql = (where: string) => `SELECT ${COLUMNS} FROM audit_log${where} ORDER BY at DESC,id DESC LIMIT ? OFFSET ?`;

export async function list(db: Database, f: Filters): Promise<{ rows: Row[]; total: number; page: number }> {
  await ready(db);
  const { where, values } = conditions(f);
  const total = (await db.prepare("SELECT COUNT(*) AS n FROM audit_log" + where).bind(...values).first<{ n: number }>())?.n ?? 0;
  const page = Math.min(Math.max(0, Math.trunc(f.page) || 0), Math.max(0, Math.ceil(total / PAGE_SIZE) - 1));
  const found = total ? (await db.prepare(listSql(where)).bind(...values, PAGE_SIZE, page * PAGE_SIZE).all<Omit<Row, "fields"> & { fields: string }>()).results : [];
  return { rows: found.map((row) => ({ ...row, fields: row.fields ? row.fields.split(", ") : [] })), total, page };
}

/** The people and departments that appear in the log. Each step jumps to the next value in the index, so a long log is not read through. */
export async function choices(db: Database): Promise<{ people: { email: string; name: string }[]; departments: string[] }> {
  await ready(db);
  const each = (column: "email" | "department") => `WITH RECURSIVE seen(v) AS (SELECT MIN(${column}) FROM audit_log UNION ALL SELECT (SELECT MIN(${column}) FROM audit_log WHERE ${column}>v) FROM seen WHERE v IS NOT NULL) `;
  const [people, departments] = await Promise.all([
    db.prepare(each("email") + "SELECT v AS email,(SELECT name FROM audit_log WHERE email=v ORDER BY at DESC LIMIT 1) AS name FROM seen WHERE v IS NOT NULL").all<{ email: string; name: string }>(),
    db.prepare(each("department") + "SELECT v FROM seen WHERE v IS NOT NULL").all<{ v: string }>(),
  ]);
  return { people: people.results.sort((a, b) => a.name.localeCompare(b.name)), departments: departments.results.map((row) => row.v) };
}
