/**
 * Shared approval step: an ordinary timeline task (Tracker row, Workflow Stage "Approval") plus one
 * approval record keyed by the task's stable ID. Display order stays the task Sequence; dependencies
 * use task IDs, so renumbering never changes what an approval waits for.
 */
export type ApprovalMode = 'selected' | 'previous' | 'immediate' | 'manual';
export type ApprovalState = 'planned' | 'active' | 'approved' | 'changes' | 'rejected' | 'cancelled' | 'attention';
export type ApprovalPurpose = 'general' | 'concept' | 'caption' | 'artwork' | 'final_creative' | 'final_publish' | 'publishing' | 'milestone' | 'deliverable' | 'quotation' | 'document';
export type DeadlineRule =
  | { kind: 'none' }
  | { kind: 'fixed'; at: string }
  | { kind: 'hours'; value: number }
  | { kind: 'days'; value: number }
  | { kind: 'before_deadline'; value: number };
export type Approval = {
  task: string; recordType: 'Content' | 'Project'; recordId: string; title: string; purpose: ApprovalPurpose;
  approver: string; approverName: string; requester: string; requesterName: string;
  mode: ApprovalMode; prerequisites: string[]; deadline: DeadlineRule; blocking: boolean; message: string;
  destinations: string[]; state: ApprovalState; round: number; revision: number;
  activatedAt: string | null; dueAt: string | null; decidedBy: string | null; decidedAt: string | null;
  attention: string | null; createdAt: string; updatedAt: string;
};
export type ApprovalEvent = { task: string; round: number; kind: string; actor: string; summary: string; detail?: Record<string, unknown>; at: string };
/** What the timeline and readiness rules need, attached to the approval's own task row. */
export type ApprovalView = Pick<Approval, 'state' | 'purpose' | 'approver' | 'approverName' | 'requester' | 'requesterName' | 'mode' | 'prerequisites' | 'blocking' | 'round' | 'revision' | 'dueAt' | 'activatedAt' | 'decidedBy' | 'decidedAt' | 'message' | 'attention' | 'destinations' | 'deadline'> & { title: string };

export const PURPOSES: Array<{ id: ApprovalPurpose; label: string; publishing?: true }> = [
  { id: 'general', label: 'General approval' },
  { id: 'concept', label: 'Creative concept' },
  { id: 'caption', label: 'Caption' },
  { id: 'artwork', label: 'Artwork' },
  { id: 'final_creative', label: 'Final creative' },
  { id: 'final_publish', label: 'Final creative & auto-publish', publishing: true },
  { id: 'publishing', label: 'Publishing / auto-post', publishing: true },
  { id: 'milestone', label: 'Project milestone' },
  { id: 'deliverable', label: 'Deliverable' },
  { id: 'quotation', label: 'Quotation' },
  { id: 'document', label: 'Document' },
];
export const MODES: Array<{ id: ApprovalMode; label: string }> = [
  { id: 'selected', label: 'Selected tasks are completed' },
  { id: 'previous', label: 'All previous tasks are completed' },
  { id: 'immediate', label: 'Immediately' },
  { id: 'manual', label: 'Manually' },
];
export const APPROVAL_STAGE = 'Approval';
export const SOURCE: Record<Approval['recordType'], 'Planner' | 'Project'> = { Content: 'Planner', Project: 'Project' };
/** Notices, My Tasks and the original record all open the same approval step through this link. */
export const studioHref = (a: Pick<Approval, 'recordType' | 'recordId' | 'task'>) =>
  '/studio?item=' + encodeURIComponent(SOURCE[a.recordType] + ':' + a.recordId) + '&tab=Tasks&approval=' + encodeURIComponent(a.task);
/** Open decisions block the steps after them; decided or withdrawn ones do not. */
export const OPEN_STATES: ApprovalState[] = ['planned', 'active', 'changes', 'rejected', 'attention'];
export const isPublishing = (purpose: string) => purpose === 'publishing';
/** One decision covers final artwork, caption, destination and the planned time; it schedules once everything is ready. */
export const isFinalPublish = (purpose: string) => purpose === 'final_publish';

export function cleanPurpose(value: unknown): ApprovalPurpose {
  return PURPOSES.some((p) => p.id === value) ? (value as ApprovalPurpose) : 'general';
}
export function cleanMode(value: unknown): ApprovalMode {
  return MODES.some((m) => m.id === value) ? (value as ApprovalMode) : 'selected';
}
export function cleanDeadline(value: unknown): DeadlineRule {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const n = Math.round(Number(v.value));
  if (v.kind === 'fixed' && typeof v.at === 'string' && !Number.isNaN(Date.parse(v.at))) return { kind: 'fixed', at: new Date(v.at).toISOString() };
  if (v.kind === 'hours' && n >= 1 && n <= 720) return { kind: 'hours', value: n };
  if (v.kind === 'days' && n >= 1 && n <= 60) return { kind: 'days', value: n };
  if (v.kind === 'before_deadline' && n >= 0 && n <= 720) return { kind: 'before_deadline', value: n };
  return { kind: 'none' };
}

export type TimelineTask = { id: string; sequence: number; row: number; done: boolean; cancelled: boolean; approval?: { state: ApprovalState; prerequisites: string[]; mode: ApprovalMode } };
export function ordered(tasks: TimelineTask[]) {
  return [...tasks].sort((a, b) => (a.sequence > 0 ? a.sequence : Infinity) - (b.sequence > 0 ? b.sequence : Infinity) || a.row - b.row);
}
/** Prerequisites the approval actually waits for. "All previous" is resolved from the current order. */
export function prerequisitesOf(task: string, mode: ApprovalMode, selected: string[], tasks: TimelineTask[]) {
  if (mode !== 'previous') return selected.filter((id) => id !== task);
  const list = ordered(tasks), at = list.findIndex((t) => t.id === task);
  return (at < 0 ? [] : list.slice(0, at)).filter((t) => !t.cancelled).map((t) => t.id);
}
export type Readiness = { met: boolean; done: number; total: number; waiting: string[]; missing: string[] };
export function readiness(task: string, mode: ApprovalMode, selected: string[], tasks: TimelineTask[]): Readiness {
  const ids = prerequisitesOf(task, mode, selected, tasks), byId = new Map(tasks.map((t) => [t.id, t]));
  const missing = ids.filter((id) => !byId.get(id) || byId.get(id)!.cancelled);
  const waiting = ids.filter((id) => byId.get(id) && !byId.get(id)!.cancelled && !byId.get(id)!.done);
  const done = ids.length - missing.length - waiting.length;
  // A deleted or cancelled prerequisite is never treated as completed.
  // Manual approvals wait for "Send for approval"; the others activate once every prerequisite is done.
  return { met: mode !== 'manual' && !missing.length && !waiting.length, done, total: ids.length, waiting, missing };
}
/** Refuse self-reference, unknown tasks and cycles through other approvals' prerequisites. */
export function validatePrerequisites(task: string, prerequisites: string[], tasks: TimelineTask[]) {
  const known = new Set(tasks.map((t) => t.id));
  if (prerequisites.includes(task)) throw Error('An approval cannot depend on itself.');
  const unknown = prerequisites.filter((id) => !known.has(id));
  if (unknown.length) throw Error('Choose prerequisites from this record’s tasks: ' + unknown.join(', '));
  const graph = new Map(tasks.filter((t) => t.approval).map((t) => [t.id, t.approval!.mode === 'previous' ? prerequisitesOf(t.id, 'previous', [], tasks) : t.approval!.prerequisites]));
  graph.set(task, prerequisites);
  const seen = new Set<string>(), stack = new Set<string>();
  const visit = (id: string): boolean => {
    if (stack.has(id)) return true;
    if (seen.has(id)) return false;
    seen.add(id); stack.add(id);
    const loop = (graph.get(id) || []).some(visit);
    stack.delete(id);
    return loop;
  };
  if (visit(task)) throw Error('These prerequisites would create a circular dependency.');
}

const HOUR = 3600_000;
/** Relative deadlines start when the approval activates; planned approvals are never overdue. */
export function dueAt(rule: DeadlineRule, activatedAt: string, recordDeadline?: string | null) {
  const start = Date.parse(activatedAt);
  if (rule.kind === 'fixed') return rule.at;
  if (rule.kind === 'hours') return new Date(start + rule.value * HOUR).toISOString();
  if (rule.kind === 'days') return new Date(start + rule.value * 24 * HOUR).toISOString();
  if (rule.kind === 'before_deadline' && recordDeadline && !Number.isNaN(Date.parse(recordDeadline))) return new Date(Date.parse(recordDeadline) - rule.value * HOUR).toISOString();
  return null;
}
export function overdue(view: Pick<Approval, 'state' | 'dueAt'>, now = Date.now()) {
  return view.state === 'active' && !!view.dueAt && Date.parse(view.dueAt) < now;
}
/** A deadline later than the downstream milestone deserves a warning; it is never changed silently. */
export function deadlineConflict(due: string | null, recordDeadline?: string | null) {
  return !!due && !!recordDeadline && !Number.isNaN(Date.parse(recordDeadline)) && Date.parse(due) > Date.parse(recordDeadline);
}
export function stateLabel(view: Pick<Approval, 'state' | 'approverName'>, progress?: Readiness) {
  switch (view.state) {
    case 'planned': return progress && progress.total ? `Waiting for ${progress.total - progress.done} of ${progress.total} tasks` : 'Planned';
    case 'active': return 'Pending approval';
    case 'approved': return 'Approved';
    case 'changes': return 'Changes requested';
    case 'rejected': return 'Rejected';
    case 'cancelled': return 'Cancelled';
    case 'attention': return 'Action required';
  }
}
export const bangkok = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '';
