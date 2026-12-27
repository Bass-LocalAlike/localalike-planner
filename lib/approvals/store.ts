import 'server-only';
import { env } from 'cloudflare:workers';
import { oncePerDatabase } from '@/lib/once-per-database';
import { cleanDeadline, type Approval, type ApprovalEvent, type ApprovalState } from './model';

type Db = NonNullable<typeof env.DB>;
type Row = {
  task_id: string; record_type: string; record_id: string; title: string; purpose: string; approver: string; approver_name: string;
  requester: string; requester_name: string; mode: string; prerequisites_json: string; deadline_json: string; blocking: number;
  message: string; destinations_json: string; state: string; round: number; revision: number; activated_at: string | null;
  due_at: string | null; decided_by: string | null; decided_at: string | null; attention: string | null; created_at: string; updated_at: string;
};
export function approvalDb(): Db {
  if (!env.DB) throw Error('Approval storage is unavailable.');
  return env.DB;
}
/** Additive tables only (migration id task_approvals_v1): existing tasks keep working untouched. */
export function ensureApprovals(db: Db = approvalDb()) {
  return oncePerDatabase(db, 'task_approvals_v1', () =>
    db.batch([
      db.prepare(`CREATE TABLE IF NOT EXISTS task_approvals (task_id TEXT PRIMARY KEY, record_type TEXT NOT NULL, record_id TEXT NOT NULL, title TEXT NOT NULL,
        purpose TEXT NOT NULL, approver TEXT NOT NULL, approver_name TEXT NOT NULL, requester TEXT NOT NULL, requester_name TEXT NOT NULL, mode TEXT NOT NULL,
        prerequisites_json TEXT NOT NULL, deadline_json TEXT NOT NULL, blocking INTEGER NOT NULL DEFAULT 1, message TEXT NOT NULL DEFAULT '',
        destinations_json TEXT NOT NULL DEFAULT '[]', state TEXT NOT NULL, round INTEGER NOT NULL DEFAULT 1, revision INTEGER NOT NULL DEFAULT 1,
        activated_at TEXT, due_at TEXT, decided_by TEXT, decided_at TEXT, attention TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
      db.prepare('CREATE INDEX IF NOT EXISTS task_approvals_record ON task_approvals(record_type,record_id)'),
      db.prepare('CREATE INDEX IF NOT EXISTS task_approvals_approver ON task_approvals(approver,state)'),
      db.prepare(`CREATE TABLE IF NOT EXISTS task_approval_events (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT NOT NULL, round INTEGER NOT NULL,
        kind TEXT NOT NULL, actor TEXT NOT NULL, summary TEXT NOT NULL, detail_json TEXT, at TEXT NOT NULL)`),
      db.prepare('CREATE INDEX IF NOT EXISTS task_approval_events_task ON task_approval_events(task_id,id)'),
      db.prepare(`CREATE TABLE IF NOT EXISTS workflow_templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, scope TEXT NOT NULL, scope_id TEXT NOT NULL DEFAULT '',
        record_type TEXT NOT NULL, steps_json TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    ]),
  );
}
function parse<T>(raw: string | null, fallback: T): T { try { return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; } }
function toApproval(r: Row): Approval {
  return {
    task: r.task_id, recordType: r.record_type as Approval['recordType'], recordId: r.record_id, title: r.title, purpose: r.purpose as Approval['purpose'],
    approver: r.approver, approverName: r.approver_name, requester: r.requester, requesterName: r.requester_name, mode: r.mode as Approval['mode'],
    prerequisites: parse<string[]>(r.prerequisites_json, []), deadline: cleanDeadline(parse(r.deadline_json, null)), blocking: !!r.blocking, message: r.message,
    destinations: parse<string[]>(r.destinations_json, []), state: r.state as ApprovalState, round: r.round, revision: r.revision, activatedAt: r.activated_at,
    dueAt: r.due_at, decidedBy: r.decided_by, decidedAt: r.decided_at, attention: r.attention, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}
export async function getApproval(task: string) {
  const db = approvalDb(); await ensureApprovals(db);
  const row = await db.prepare('SELECT * FROM task_approvals WHERE task_id=?').bind(task).first<Row>();
  return row ? toApproval(row) : null;
}
export async function recordApprovals(recordType: string, recordId: string) {
  const db = approvalDb(); await ensureApprovals(db);
  return (await db.prepare('SELECT * FROM task_approvals WHERE record_type=? AND record_id=? ORDER BY created_at').bind(recordType, recordId).all<Row>()).results.map(toApproval);
}
export async function approvalsFor(tasks: string[]) {
  if (!tasks.length) return [];
  const db = approvalDb(); await ensureApprovals(db);
  const out: Approval[] = [];
  for (let i = 0; i < tasks.length; i += 80) {
    const slice = tasks.slice(i, i + 80);
    out.push(...(await db.prepare(`SELECT * FROM task_approvals WHERE task_id IN (${slice.map(() => '?').join(',')})`).bind(...slice).all<Row>()).results.map(toApproval));
  }
  return out;
}
/** All live approval steps in one query: the table holds approval steps only, so it stays small. */
export async function liveApprovals() {
  const db = approvalDb(); await ensureApprovals(db);
  return (await db.prepare("SELECT * FROM task_approvals WHERE state<>'cancelled'").all<Row>()).results.map(toApproval);
}
export async function personApprovals(email: string) {
  const db = approvalDb(); await ensureApprovals(db);
  const who = email.trim().toLowerCase();
  return (await db.prepare("SELECT * FROM task_approvals WHERE (lower(approver)=? OR lower(requester)=?) AND state<>'cancelled' ORDER BY updated_at DESC LIMIT 200").bind(who, who).all<Row>()).results.map(toApproval);
}
export async function insertApproval(a: Approval) {
  const db = approvalDb(); await ensureApprovals(db);
  const result = await db.prepare(`INSERT OR IGNORE INTO task_approvals (task_id,record_type,record_id,title,purpose,approver,approver_name,requester,requester_name,mode,
    prerequisites_json,deadline_json,blocking,message,destinations_json,state,round,revision,activated_at,due_at,decided_by,decided_at,attention,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(a.task, a.recordType, a.recordId, a.title, a.purpose, a.approver, a.approverName, a.requester,
    a.requesterName, a.mode, JSON.stringify(a.prerequisites), JSON.stringify(a.deadline), a.blocking ? 1 : 0, a.message, JSON.stringify(a.destinations), a.state,
    a.round, a.revision, a.activatedAt, a.dueAt, a.decidedBy, a.decidedAt, a.attention, a.createdAt, a.updatedAt).run();
  return result.meta.changes === 1;
}
const COLUMNS: Record<string, string> = {
  title: 'title', approver: 'approver', approverName: 'approver_name', mode: 'mode', prerequisites: 'prerequisites_json', deadline: 'deadline_json',
  blocking: 'blocking', message: 'message', destinations: 'destinations_json', state: 'state', round: 'round', activatedAt: 'activated_at', dueAt: 'due_at',
  decidedBy: 'decided_by', decidedAt: 'decided_at', attention: 'attention', purpose: 'purpose',
};
/**
 * Compare-and-set on revision (and state, when given): two tabs, a retry or simultaneous completions
 * cannot both activate or decide the same step. Returns false when another change won.
 */
export async function updateApproval(task: string, expected: { revision: number; state?: ApprovalState }, patch: Partial<Approval>) {
  const db = approvalDb(); await ensureApprovals(db);
  const sets: string[] = [], values: unknown[] = [];
  for (const [key, raw] of Object.entries(patch)) {
    const column = COLUMNS[key]; if (!column) continue;
    sets.push(column + '=?');
    values.push(key === 'prerequisites' || key === 'deadline' || key === 'destinations' ? JSON.stringify(raw) : key === 'blocking' ? (raw ? 1 : 0) : raw ?? null);
  }
  const now = new Date().toISOString();
  const sql = `UPDATE task_approvals SET ${[...sets, 'revision=revision+1', 'updated_at=?'].join(',')} WHERE task_id=? AND revision=?${expected.state ? ' AND state=?' : ''}`;
  const result = await db.prepare(sql).bind(...values, now, task, expected.revision, ...(expected.state ? [expected.state] : [])).run();
  return result.meta.changes === 1;
}
export async function addEvent(e: Omit<ApprovalEvent, 'at'> & { at?: string }) {
  const db = approvalDb(); await ensureApprovals(db);
  await db.prepare('INSERT INTO task_approval_events (task_id,round,kind,actor,summary,detail_json,at) VALUES (?,?,?,?,?,?,?)')
    .bind(e.task, e.round, e.kind, e.actor, e.summary.slice(0, 2000), e.detail ? JSON.stringify(e.detail) : null, e.at || new Date().toISOString()).run();
}
export async function approvalEvents(tasks: string[]) {
  if (!tasks.length) return [] as ApprovalEvent[];
  const db = approvalDb(); await ensureApprovals(db);
  const rows = (await db.prepare(`SELECT task_id,round,kind,actor,summary,detail_json,at FROM task_approval_events WHERE task_id IN (${tasks.map(() => '?').join(',')}) ORDER BY id`)
    .bind(...tasks).all<{ task_id: string; round: number; kind: string; actor: string; summary: string; detail_json: string | null; at: string }>()).results;
  return rows.map((r) => ({ task: r.task_id, round: r.round, kind: r.kind, actor: r.actor, summary: r.summary, detail: parse(r.detail_json, undefined), at: r.at }));
}
/** Cheap pre-check so ordinary saves on records without approval steps never pay for re-evaluation. */
export async function mightAffect(body: { sheet?: string; id?: string; placement?: { id: string } }) {
  const db = approvalDb(); await ensureApprovals(db);
  const open = "state IN ('planned','active','changes','attention','approved')";
  const ids = [body.id, body.placement?.id].filter(Boolean) as string[];
  if (!ids.length) return false;
  for (const id of ids) {
    const hit = await db.prepare(`SELECT 1 AS hit FROM task_approvals WHERE ${open} AND (task_id=? OR record_id=? OR prerequisites_json LIKE ? OR mode='previous') LIMIT 1`)
      .bind(id, id, '%"' + id.replace(/[%_"]/g, '') + '"%').first();
    if (hit) return true;
  }
  return false;
}
export async function approvalsReferencing(task: string) {
  const db = approvalDb(); await ensureApprovals(db);
  return (await db.prepare("SELECT * FROM task_approvals WHERE task_id=? OR prerequisites_json LIKE ?").bind(task, '%"' + task.replace(/[%_"]/g, '') + '"%').all<Row>()).results.map(toApproval);
}
export async function lastEvent(task: string, kind: string) {
  const db = approvalDb(); await ensureApprovals(db);
  return db.prepare('SELECT at,actor FROM task_approval_events WHERE task_id=? AND kind=? ORDER BY id DESC LIMIT 1').bind(task, kind).first<{ at: string; actor: string }>();
}
