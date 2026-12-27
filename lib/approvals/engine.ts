import 'server-only';
import { callStudio } from '@/lib/studio/server';
import { value, type Dataset, type RecordRow, type Table } from '@/lib/studio/model';
/** Same rule as lib/studio/workflow-order.mjs completionStatus (kept local so every test loader can import this file). */
const completionStatus = (value: unknown) => /^(completed|done)$/i.test(String(value || '').trim());
import { OWNER_EMAIL, getRole, pageAccess } from '@/lib/access';
import { projectGrant } from '@/lib/projects/function-access-store';
import { studioAssetAccessFor } from '@/lib/studio/creative-access';
import { addEvent, approvalEvents, approvalsReferencing, liveApprovals, getApproval, mightAffect, recordApprovals, updateApproval } from './store';
import { aiTasks, syncAiApprovals } from './ai-sync';
import { SOURCE, dueAt, isFinalPublish, isPublishing, readiness, studioHref, type Approval, type ApprovalView, type TimelineTask } from './model';
export { SOURCE, studioHref };
const lower = (s: string) => s.trim().toLowerCase();

export function peers(data: Dataset, type: string, id: string) {
  const table = data.tables.Tracker;
  if (!table) return [];
  return table.rows.filter((row) => value(table, row, 'Related Record Type') === type && value(table, row, 'Content Reference / Planner Row') === id);
}
export function timeline(data: Dataset, type: string, id: string, approvals: Approval[] = []): TimelineTask[] {
  const table = data.tables.Tracker!;
  const byTask = new Map(approvals.map((a) => [a.task, a]));
  return peers(data, type, id).map((row) => {
    const status = value(table, row, 'Status'), a = byTask.get(row.id);
    return {
      id: row.id, row: row.row, sequence: Number(value(table, row, 'Sequence')) || 0, done: completionStatus(status), cancelled: /^cancell?ed$/i.test(status.trim()),
      ...(a ? { approval: { state: a.state, prerequisites: a.prerequisites, mode: a.mode } } : {}),
    };
  });
}
/** The record's own deadline (content Publish Date, project End Date): never changed by approvals. */
export function recordDeadline(data: Dataset, type: Approval['recordType'], id: string) {
  const table = data.tables[SOURCE[type]]; const row = table?.rows.find((r) => r.id === id);
  if (!table || !row) return null;
  const name = type === 'Content' ? 'Publish Date' : 'End Date';
  const raw = row.rawDates?.[name] || value(table, row, name);
  if (!raw || Number.isNaN(Date.parse(raw))) return null;
  // A date without a time counts as the end of that Bangkok day.
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(raw + 'T23:59:00+07:00').toISOString() : new Date(raw).toISOString();
}
/**
 * Someone else must approve: a request cannot be decided by the person who asked for it, or by the person who moved it
 * to themselves. The Owner and Admins may. Publishing steps have their own authority check on every decision, so they are left to it.
 */
export async function selfApprovalRefusal(approver: string, people: string[], purpose: Approval['purpose']): Promise<string | null> {
  if (isPublishing(purpose) || isFinalPublish(purpose) || !people.some((email) => lower(email) === lower(approver))) return null;
  const role = await getRole(approver);
  return role === 'owner' || role === 'admin' ? null : 'You cannot approve your own request. Choose someone else.';
}
/** Why this person cannot decide on this record; null when they can. Granting an approval never grants record access. */
export async function reviewerRefusal(email: string, a: Pick<Approval, 'recordType' | 'recordId' | 'purpose'>): Promise<string | null> {
  if (!email) return 'Choose an approver.';
  if (lower(email) === OWNER_EMAIL) return null;
  if (a.recordType === 'Content') {
    try {
      const access = await studioAssetAccessFor(a.recordId, email, false, true);
      if ((isPublishing(a.purpose) || isFinalPublish(a.purpose)) && !access.canApprove) return 'This person has no publishing approval authority for this content.';
      return null;
    } catch { return 'This person cannot open this content. Give them access first, or choose someone else.'; }
  }
  if ((await pageAccess(email, 'workspace.projects')).view || (await pageAccess(email, 'marketing.projects')).view) return null;
  const grant = await projectGrant(email, a.recordId).catch(() => null);
  if (grant && !grant.expired && grant.levels.details !== 'hide') return null;
  return 'This person cannot open this project. Give them access first, or choose someone else.';
}

function statusOption(table: Table, want: 'done' | 'open' | 'cancelled') {
  const options = table.schema.fields.find((f) => f.name === 'Status')?.options || [];
  const pattern = want === 'done' ? /^(completed|done)$/i : want === 'cancelled' ? /^cancell?ed$/i : /^(not started|in progress|to do)$/i;
  return options.find((o) => pattern.test(o.trim())) || (want === 'done' ? 'Completed' : want === 'cancelled' ? 'Cancelled' : 'Not Started');
}
/** One task status write through the existing Tracker path, guarded by the value the server last read. */
export async function setTaskStatus(data: Dataset, task: string, want: 'done' | 'open' | 'cancelled', actor: { email: string; name: string }) {
  const table = data.tables.Tracker; const row = table?.rows.find((r) => r.id === task);
  if (!table || !row) throw Error('The approval task is missing. Refresh the record.');
  const current = value(table, row, 'Status'), next = statusOption(table, want);
  if (current === next) return;
  await callStudio({ action: 'v4.writeRecord', sheet: 'Tracker', id: task, changes: { Status: next }, expectedValues: { Status: current }, requestId: crypto.randomUUID(), actorEmail: actor.email, actorName: actor.name });
}

/**
 * Re-evaluate every open approval on one record. Called after each task save (event driven) and when a
 * record's approvals are read (recovery after a failed follow-up). Activation is a compare-and-set, so a
 * refresh, a retry or two completions at once activate a planned step exactly once.
 */
export async function evaluateRecord(data: Dataset, type: Approval['recordType'], id: string, actor = 'system') {
  // Conditional auto-publishing reacts to the same saves: a finished task can queue an approved post, an edit can
  // invalidate its approval. It runs first so the approval steps below see any step it reopened.
  if (type === 'Content') {
    const plans = await import('@/lib/studio/publishing/plan-service');
    if (await plans.hasPlans(id).catch(() => false)) await plans.evaluateContentPlans(id, actor, { data }).catch(() => null);
  }
  // AI review steps follow their AI task (submitted, approved, sent back), never the timeline rules below.
  const ai = aiTasks(data), mine = [...ai.values()].filter((t) => t.recordType === type && t.recordId === id).map((t) => t.id);
  if (mine.length) await syncAiApprovals(data, mine).catch(() => null);
  const approvals = (await recordApprovals(type, id)).filter((a) => !ai.has(a.task));
  const tasks = timeline(data, type, id, approvals), activated: string[] = [];
  // Recovery: a decision is authoritative; if its task status write failed earlier, finish it now.
  for (const a of approvals) {
    const t = tasks.find((x) => x.id === a.task);
    if (a.state === 'approved' && t && !t.done && !t.cancelled) await setTaskStatus(data, a.task, 'done', { email: a.decidedBy || actor, name: 'Approval workflow' }).catch(() => null);
  }
  const open = approvals.filter((a) => ['planned', 'changes', 'active', 'attention'].includes(a.state));
  if (!open.length) return { activated };
  const now = new Date().toISOString(), deadline = recordDeadline(data, type, id);
  for (const a of open) {
    if (!tasks.some((t) => t.id === a.task)) {
      if (await updateApproval(a.task, { revision: a.revision, state: a.state }, { state: 'cancelled', attention: 'The approval task was deleted.' }))
        await addEvent({ task: a.task, round: a.round, kind: 'cancelled', actor, summary: 'Approval withdrawn because its task was deleted' });
      continue;
    }
    const own = tasks.find((t) => t.id === a.task)!;
    if (own.done || own.cancelled) {
      // Closed by another path (for example content marked posted): keep the history, record that no decision was made.
      const note = own.done ? 'The task was closed outside the approval (for example when the content was marked posted). No decision was recorded.' : 'The approval task was cancelled.';
      if (await updateApproval(a.task, { revision: a.revision, state: a.state }, { state: 'cancelled', attention: note }))
        await addEvent({ task: a.task, round: a.round, kind: 'cancelled', actor, summary: note });
      continue;
    }
    const r = readiness(a.task, a.mode === 'immediate' ? 'selected' : a.mode, a.prerequisites, tasks);
    if (r.missing.length) {
      const reason = 'Prerequisite ' + r.missing.join(', ') + ' was deleted or cancelled. Choose new prerequisites or cancel the request.';
      if (a.state !== 'attention' && a.state !== 'active' && await updateApproval(a.task, { revision: a.revision, state: a.state }, { state: 'attention', attention: reason }))
        await addEvent({ task: a.task, round: a.round, kind: 'attention', actor, summary: reason });
      continue;
    }
    if (a.state === 'attention' && a.attention?.startsWith('Prerequisite')) {
      if (await updateApproval(a.task, { revision: a.revision, state: 'attention' }, { state: 'planned', attention: null })) a.state = 'planned', a.revision++;
      else continue;
    }
    if (a.state === 'active' && r.waiting.length && a.mode !== 'immediate' && a.mode !== 'manual') {
      // A prerequisite was reopened: the request goes back to waiting; nothing is decided for anyone.
      if (await updateApproval(a.task, { revision: a.revision, state: 'active' }, { state: 'planned', dueAt: null }))
        await addEvent({ task: a.task, round: a.round, kind: 'waiting', actor, summary: 'Back to waiting: ' + r.waiting.join(', ') + ' reopened' });
      continue;
    }
    if ((a.state === 'planned' || a.state === 'changes') && r.met) {
      const refusal = await reviewerRefusal(a.approver, a);
      if (refusal) {
        if (await updateApproval(a.task, { revision: a.revision, state: a.state }, { state: 'attention', attention: a.approverName + ': ' + refusal }))
          await addEvent({ task: a.task, round: a.round, kind: 'attention', actor, summary: 'Not sent: ' + a.approverName + ' — ' + refusal });
        continue;
      }
      const round = a.state === 'changes' ? a.round + 1 : a.round;
      if (await updateApproval(a.task, { revision: a.revision, state: a.state }, { state: 'active', round, activatedAt: now, dueAt: dueAt(a.deadline, now, deadline), attention: null })) {
        activated.push(a.task);
        await addEvent({ task: a.task, round, kind: 'activated', actor, summary: (round > 1 ? `Revised work submitted · review round ${round} · ` : 'Approval activated · ') + 'assigned to ' + a.approverName });
      }
    }
  }
  return { activated };
}
/** Records touched by one Studio save: the parent of each saved task, or the saved record itself. */
export function touchedRecords(data: Dataset, body: { sheet?: string; id?: string; placement?: { type: string; id: string } }) {
  const out = new Map<string, { type: Approval['recordType']; id: string }>();
  const add = (type: string, id: string) => { if ((type === 'Content' || type === 'Project') && id) out.set(type + ':' + id, { type, id }); };
  if (body.sheet === 'Planner' && body.id) add('Content', body.id);
  if (body.sheet === 'Project' && body.id) add('Project', body.id);
  if (body.placement) add(body.placement.type, body.placement.id);
  const table = data.tables.Tracker;
  if (body.sheet === 'Tracker' && body.id && table) {
    const row = table.rows.find((r) => r.id === body.id);
    if (row) add(value(table, row, 'Related Record Type'), value(table, row, 'Content Reference / Planner Row'));
  }
  return [...out.values()];
}
export async function evaluateAfterWrite(body: { sheet?: string; id?: string; placement?: { type: string; id: string } }, actor: string) {
  if (!(await mightAffect(body))) return;
  const data = await callStudio({ action: 'v4.studio', sheets: ['Tracker', 'Planner', 'Project'] }) as unknown as Dataset;
  const records = touchedRecords(data, body);
  // A deleted task is gone from the data; the approvals that referenced it still name their record.
  if (body.sheet === 'Tracker' && body.id) for (const a of await approvalsReferencing(body.id)) if (!records.some((x) => x.type === a.recordType && x.id === a.recordId)) records.push({ type: a.recordType, id: a.recordId });
  for (const r of records) await evaluateRecord(data, r.type, r.id, actor);
}
export function view(a: Approval): ApprovalView {
  return {
    title: a.title, state: a.state, purpose: a.purpose, approver: a.approver, approverName: a.approverName, requester: a.requester, requesterName: a.requesterName,
    mode: a.mode, prerequisites: a.prerequisites, blocking: a.blocking, round: a.round, revision: a.revision, dueAt: a.dueAt, activatedAt: a.activatedAt,
    decidedBy: a.decidedBy, decidedAt: a.decidedAt, message: a.message, attention: a.attention, destinations: a.destinations, deadline: a.deadline,
  };
}
/** Attach approval details to approval task rows so every view (timeline, readiness, My Tasks) reads one step. */
export async function attachApprovals(data: Dataset, taskId: (row: RecordRow) => string = (row) => row.id) {
  const rows = data.tables?.Tracker?.rows as Array<RecordRow & { approval?: ApprovalView }> | undefined;
  if (!rows?.length) return data;
  try {
    const found = new Map((await liveApprovals()).map((a) => [a.task, a]));
    for (const row of rows) { const a = found.get(taskId(row)); if (a && a.state !== 'cancelled') row.approval = view(a); }
  } catch { /* Approvals are additive: a storage hiccup never hides the tasks themselves. */ }
  return data;
}
/**
 * Save + Approve Auto-post is the formal publishing approval. When it succeeds, the matching publishing
 * approval step on that content is satisfied by the same decision, so nobody approves twice. Only
 * publishing-purpose steps are touched; a concept or caption approval never authorizes publication.
 */
export async function satisfyPublishingApprovals(content: string, email: string, destination?: string) {
  const list = (await recordApprovals('Content', content)).filter((a) => isPublishing(a.purpose) && ['planned', 'active', 'changes', 'attention'].includes(a.state)
    && (!a.destinations.length || (!!destination && a.destinations.includes(destination))));
  if (!list.length) return;
  const data = await callStudio({ action: 'v4.studio', sheets: ['Tracker', 'Planner', 'Project'] }) as unknown as Dataset;
  const history = await approvalEvents(list.map((a) => a.task));
  let current: string[] | null = null;
  for (const a of list) {
    if (!a.destinations.length && destination) {
      // "All destinations": resolved at decision time from the content's current direct destinations.
      if (!current) current = await (async () => {
        try {
          const { destinationOverview } = await import('@/lib/studio/destination-store');
          const { directDestination } = await import('@/lib/studio/destinations');
          const overview = await destinationOverview(content);
          return overview.versions.filter((v) => directDestination(v)).map((v) => v.id);
        } catch { return []; }
      })();
      a.destinations = current.length > 1 ? current : [];
    }
    if (a.destinations.length > 1) {
      // Each listed destination is approved on its own; Instagram approval is never copied to Facebook.
      const covered = new Set(history.filter((e) => e.task === a.task && e.round === a.round && e.kind === 'destination_approved').map((e) => String(e.detail?.destination || '')));
      covered.add(destination!);
      if (a.destinations.some((d) => !covered.has(d))) {
        await addEvent({ task: a.task, round: a.round, kind: 'destination_approved', actor: email, summary: 'Destination ' + destination + ' approved for auto-post · ' + covered.size + ' of ' + a.destinations.length, detail: { destination } });
        continue;
      }
    }
    if (!await updateApproval(a.task, { revision: a.revision, state: a.state }, { state: 'approved', decidedBy: email, decidedAt: new Date().toISOString(), attention: null })) continue;
    await setTaskStatus(data, a.task, 'done', { email, name: email }).catch(() => null);
    await addEvent({ task: a.task, round: a.round, kind: 'approved', actor: email, summary: 'Publishing approved with Save + Approve Auto-post' + (destination ? ' · destination ' + destination : ''), detail: destination ? { destination } : undefined });
  }
  await evaluateRecord(data, 'Content', content, email).catch(() => null);
}
/** Generic completion never decides an approval: refuse direct completion of a live approval step. */
export async function assertNotApprovalCompletion(body: { sheet?: string; id?: string; changes?: Record<string, unknown> }) {
  if (body.sheet !== 'Tracker' || !body.id || !completionStatus(body.changes?.Status)) return;
  const a = await getApproval(body.id).catch(() => null);
  if (a && a.state !== 'cancelled' && a.state !== 'approved') throw Object.assign(Error('This is an approval step. Use Review to approve, request changes or reject.'), { status: 409 });
}
/** Group completion and "Posted" must not close open approval steps on the same record. */
export async function assertNoOpenApprovals(type: Approval['recordType'], id: string) {
  const open = (await recordApprovals(type, id).catch(() => [])).filter((a) => a.blocking && ['planned', 'active', 'changes', 'rejected', 'attention'].includes(a.state));
  if (open.length) throw Object.assign(Error('Decide or cancel the open approval steps first: ' + open.map((a) => a.title).join(', ')), { status: 409 });
}
