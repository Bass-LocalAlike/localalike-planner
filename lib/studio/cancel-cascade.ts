// Cancelling content or a project cancels every task still open under it: ordinary, approval and AI tasks alike.
// The task statuses change inside the same database transaction as the parent (lib/marketing/cancel-plan.mjs), from
// every entry point. What lives outside that database (approval steps, the publishing queue) is settled right after
// the save, and again whenever the record is read or repaired, so a failed follow-up is never final.
import {cancelsParent as cancelsParentRule} from '../marketing/cancel-plan.mjs';
/** Same list as taskGroupFields in lib/marketing/task-group.mjs (tests/cancel-cascade.cjs keeps them equal). */
export const taskGroupFields = ['Status', 'Related Record Type', 'Content Reference / Planner Row', 'Workflow Stage', 'Sequence'];

type Table = { schema: { headers: string[] }; rows: Array<{ id: string; values: string[] }> };
type Book = { tables?: Record<string, Table | undefined> };

const CANCELLED = /^cancell?ed$/i;
const CLOSED = /^(completed|done|cancell?ed|superseded|archived)$/i;

/** True when this save puts a content record or a project into Cancelled. */
export function cancelsParent(body: { sheet?: string; id?: string; changes?: Record<string, unknown> }): boolean {
  return cancelsParentRule(body);
}

/** Open tasks linked directly to the record, with the values the group action compares. */
export function openLinkedTasks(tracker: Table | undefined, sheet: 'Planner' | 'Project', id: string) {
  if (!tracker) return { peers: [], open: [] as string[] };
  const at = (name: string) => tracker.schema.headers.indexOf(name);
  const read = (row: { values: string[] }, name: string) => String(row.values[at(name)] ?? '');
  const type = sheet === 'Planner' ? 'content' : 'project';
  const peers = tracker.rows
    .filter((row) => read(row, 'Related Record Type').trim().toLowerCase() === type && read(row, 'Content Reference / Planner Row').trim() === id)
    .map((row) => ({ id: row.id, values: Object.fromEntries(taskGroupFields.map((name: string) => [name, read(row, name)])) }));
  return { peers, open: peers.filter((p) => !CLOSED.test(String(p.values.Status || '').trim())).map((p) => p.id) };
}

export type SettleResult = { settled: string[]; failed: Array<{ id: string; error: string }> };
type Settlers = {
  approvals: (sheet: 'Planner' | 'Project', id: string) => Promise<unknown>;
  hasPlans: (content: string) => Promise<boolean>;
  plans: (content: string) => Promise<unknown>;
};

/**
 * After a cancellation (or a repair) has committed: re-check the approval steps and the publishing queue of the
 * cancelled record and of every content item whose tasks were cancelled. Each record is tried on its own; failures
 * are returned, never swallowed, and are safe to retry (both checks are compare-and-set).
 */
export async function settleCancellation(sheet: 'Planner' | 'Project', id: string, contentIds: string[], run: Settlers): Promise<SettleResult> {
  const out: SettleResult = { settled: [], failed: [] };
  const records: Array<['Planner' | 'Project', string]> = [[sheet, id], ...[...new Set(contentIds)].filter((c) => !(sheet === 'Planner' && c === id)).map((c): ['Planner', string] => ['Planner', c])];
  for (const [kind, record] of records) {
    try {
      if (kind === 'Planner' && await run.hasPlans(record)) await run.plans(record);
      await run.approvals(kind, record);
      out.settled.push(record);
    } catch (error) {
      out.failed.push({ id: record, error: error instanceof Error ? error.message : 'could not be checked' });
    }
  }
  return out;
}

export type ApprovalLite = { task: string; recordType: string; recordId: string; state: string; title: string };
export type JobLite = { contentId: string; status: string };
export type CancelledItem = {
  sheet: 'Planner' | 'Project'; id: string; title: string;
  openTasks: Array<{ id: string; title: string; status: string; stage: string; deadline: string; owner: string; overdue: boolean; ai: boolean; approval: boolean; content?: string }>;
  openApprovals: Array<{ task: string; title: string; state: string }>;
  pendingPublishing: number;
  needsRepair: boolean;
};

const today = (now: Date) => new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/**
 * Dry run: every cancelled content record and project, with what is still open under it (linked tasks, approval
 * steps, publishing jobs). Read-only. Items with nothing open are clean: if a screen still shows their tasks as open
 * or overdue, that screen is stale and a reload fixes it.
 */
export function cancelledReport(
  data: Book,
  contentProject: (row: { id: string; values: string[] }) => string,
  approvals: ApprovalLite[],
  jobs: JobLite[],
  aiTask: (taskId: string) => boolean,
  now = new Date(),
): CancelledItem[] {
  const planner = data.tables?.Planner, project = data.tables?.Project, tracker = data.tables?.Tracker;
  if (!tracker) throw Error('Task data is unavailable.');
  const col = (t: Table, name: string) => t.schema.headers.indexOf(name);
  const read = (t: Table, row: { values: string[] }, name: string) => String(row.values[col(t, name)] ?? '').trim();
  const day = today(now);
  const approvalTasks = new Set(approvals.map((a) => a.task));
  const tasksOf = (type: 'content' | 'project', id: string, content?: string) => tracker.rows
    .filter((row) => read(tracker, row, 'Related Record Type').toLowerCase() === type && read(tracker, row, 'Content Reference / Planner Row') === id && !CLOSED.test(read(tracker, row, 'Status')))
    .map((row) => {
      const deadline = read(tracker, row, 'Deadline').slice(0, 10);
      return { id: row.id, title: read(tracker, row, 'Task Description') || row.id, status: read(tracker, row, 'Status'), stage: read(tracker, row, 'Workflow Stage'), deadline, owner: read(tracker, row, 'Assigned To'), overdue: !!deadline && /^\d{4}-\d{2}-\d{2}$/.test(deadline) && deadline < day, ai: aiTask(row.id), approval: approvalTasks.has(row.id) || /approv/i.test(read(tracker, row, 'Workflow Stage')), ...(content ? { content } : {}) };
    });
  const live = (type: string, id: string) => approvals.filter((a) => a.recordType === type && a.recordId === id && ['planned', 'active', 'changes', 'attention'].includes(a.state)).map((a) => ({ task: a.task, title: a.title, state: a.state }));
  const pending = (content: string) => jobs.filter((j) => j.contentId === content && !['published', 'cancelled', 'failed'].includes(j.status)).length;
  const items: CancelledItem[] = [];
  for (const row of planner?.rows || []) {
    if (!row.id || !CANCELLED.test(read(planner!, row, 'Prior/Status'))) continue;
    const openTasks = tasksOf('content', row.id), openApprovals = live('Content', row.id), pendingPublishing = pending(row.id);
    items.push({ sheet: 'Planner', id: row.id, title: read(planner!, row, 'Topic / Campaign') || row.id, openTasks, openApprovals, pendingPublishing, needsRepair: !!(openTasks.length || openApprovals.length || pendingPublishing) });
  }
  for (const row of project?.rows || []) {
    if (!row.id || /^join[ -]?tours?$/i.test(read(project!,row,'Project Type').trim()) || !CANCELLED.test(read(project!, row, 'Status'))) continue;
    const content = (planner?.rows || []).filter((c) => c.id && contentProject(c) === row.id).map((c) => c.id);
    const openTasks = [...tasksOf('project', row.id), ...content.flatMap((c) => tasksOf('content', c, c))];
    const openApprovals = [...live('Project', row.id), ...content.flatMap((c) => live('Content', c))];
    // Content under a cancelled project keeps its own status and publishing plan; only its tasks follow the project.
    items.push({ sheet: 'Project', id: row.id, title: read(project!, row, 'Project Name') || row.id, openTasks, openApprovals, pendingPublishing: 0, needsRepair: !!(openTasks.length || openApprovals.length) });
  }
  return items;
}
