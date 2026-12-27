import { NextResponse } from 'next/server';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { OWNER_EMAIL } from '@/lib/access';
import { callStudio } from '@/lib/studio/server';
import { value, type Dataset } from '@/lib/studio/model';
import { projectAssignees } from '@/lib/projects/grant-studio';
import { recordAccess } from '@/lib/approvals/access';
import {
  APPROVAL_STAGE, cleanDeadline, cleanMode, cleanPurpose, deadlineConflict, dueAt, isFinalPublish, isPublishing, prerequisitesOf, readiness, validatePrerequisites, type Approval,
} from '@/lib/approvals/model';
import { addEvent, approvalEvents, getApproval, insertApproval, lastEvent, personApprovals, recordApprovals, updateApproval } from '@/lib/approvals/store';
import { agentName, aiTasks } from '@/lib/approvals/ai-sync';
import { isAgentRequest } from '@/lib/workforce/principal';
import { evaluateAfterWrite, evaluateRecord, peers, recordDeadline, reviewerRefusal, selfApprovalRefusal, setTaskStatus, studioHref, timeline } from '@/lib/approvals/engine';

const headers = { 'Cache-Control': 'no-store' };
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers });
const lower = (s: string) => String(s || '').trim().toLowerCase();
type Person = { name: string; email: string; status?: string };
const load = async () => callStudio({ action: 'v4.studio', sheets: ['Tracker', 'Planner', 'Project'] }) as unknown as Promise<Dataset>;
const directory = async () => (((await callStudio({ action: 'v4.teamDirectory' })) as unknown as { people: Person[] }).people || []).filter((p) => lower(p.status || 'active') === 'active');
function parseRecord(raw: string | null) {
  const m = /^(Content|Project):([\w-]{1,100})$/.exec(raw || '');
  return m ? { type: m[1] as Approval['recordType'], id: m[2] } : null;
}
function recordTitle(data: Dataset, type: Approval['recordType'], id: string) {
  const t = data.tables[type === 'Content' ? 'Planner' : 'Project']; const row = t?.rows.find((r) => r.id === id);
  return row && t ? value(t, row, type === 'Content' ? 'Content Title' : 'Project Name') || value(t, row, 'Topic / Campaign') || id : id;
}
/** People who may be chosen: staff see the active directory; project collaborators see their project team. */
async function candidates(email: string, scoped: boolean, project: string) {
  const people = await directory();
  if (!scoped) return people.map(({ name, email }) => ({ name, email }));
  const names = new Set(project ? await projectAssignees(project, people) : []);
  return people.filter((p) => names.has(p.name) || lower(p.email) === OWNER_EMAIL || lower(p.email) === lower(email)).map(({ name, email }) => ({ name, email }));
}
function withProgress(data: Dataset, a: Approval, all: Approval[], ai = aiTasks(data)) {
  const tasks = timeline(data, a.recordType, a.recordId, all);
  const r = readiness(a.task, a.mode === 'immediate' ? 'selected' : a.mode, a.prerequisites, tasks);
  const agent = ai.get(a.task);
  return { ...a, effectivePrerequisites: prerequisitesOf(a.task, a.mode, a.prerequisites, tasks), progress: r, href: studioHref(a), ...(agent ? { ai: agent.profile, aiHref: '/ai-workforce?task=' + encodeURIComponent(a.task) } : {}) };
}

export async function GET(request: Request) {
  try {
    const user = await getChatGPTUser(); if (!user) return fail('Sign in required', 401);
    const params = new URL(request.url).searchParams;
    if (params.get('mine')) {
      // Approver and requester tracking: the same approval steps the record timeline shows.
      const mine = await personApprovals(user.email), me = lower(user.email);
      const data = mine.length ? await load() : null;
      const shape = (a: Approval) => ({ ...a, recordTitle: data ? recordTitle(data, a.recordType, a.recordId) : a.recordId, href: studioHref(a) });
      return NextResponse.json({
        needsDecision: mine.filter((a) => lower(a.approver) === me && a.state === 'active').map(shape),
        upcoming: mine.filter((a) => lower(a.approver) === me && ['planned', 'changes'].includes(a.state)).map(shape),
        sent: mine.filter((a) => lower(a.requester) === me).map(shape),
      }, { headers });
    }
    const record = parseRecord(params.get('record')); if (!record) return fail('Choose a saved content or project record.');
    const data = await load(); const access = await recordAccess(user.email, data, record.type, record.id);
    if (!access.view) return fail('This record is not available for your account.', 403);
    await evaluateRecord(data, record.type, record.id, user.email).catch(() => null);
    const all = await recordApprovals(record.type, record.id);
    const events = await approvalEvents(all.map((a) => a.task));
    return NextResponse.json({
      approvals: ((ai) => all.map((a) => withProgress(data, a, all, ai)))(aiTasks(data)), events, canManage: access.manage, deadline: recordDeadline(data, record.type, record.id),
      people: access.manage && params.get('people') ? await candidates(user.email, access.scoped, access.project) : undefined,
    }, { headers });
  } catch (error) { return fail(error instanceof Error ? error.message : 'Approvals could not be loaded.', 502); }
}

type Body = {
  action: 'create' | 'convert' | 'update' | 'decide' | 'cancel' | 'reassign' | 'remind' | 'send' | 'upgrade_publish';
  record?: string; task?: string; title?: string; approver?: string; purpose?: string; mode?: string; prerequisites?: string[]; deadline?: unknown;
  blocking?: boolean; message?: string; destinations?: string[]; before?: string; after?: string; requestId?: string; expectedRevision?: number;
  decision?: 'approve' | 'changes' | 'reject'; reason?: string; revise?: string[];
  /** Final creative & auto-publish: the approver confirms media rights / allows a third post that day. */
  rightsConfirmed?: boolean; allowExtraPost?: boolean;
};

export async function POST(request: Request) {
  try {
    const user = await getChatGPTUser(); if (!user) return fail('Sign in required', 401);
    const body = await request.json() as Body;
    const actor = { email: user.email, name: user.fullName || user.displayName || user.email };
    let data = await load();
    if (body.action === 'create' || body.action === 'convert') {
      const record = parseRecord(body.record || null); if (!record) return fail('Choose a saved content or project record.');
      const access = await recordAccess(user.email, data, record.type, record.id);
      if (!access.manage) return fail('Task edit access is required to request approval on this record.', 403);
      const title = String(body.title || '').trim().slice(0, 200); if (!title) return fail('Add an approval title.');
      const people = await candidates(user.email, access.scoped, access.project);
      const approver = people.find((p) => lower(p.email) === lower(body.approver || ''));
      if (!approver) return fail('Choose an approver from the list.');
      const purpose = cleanPurpose(body.purpose), mode = cleanMode(body.mode), deadline = cleanDeadline(body.deadline);
      const refusal = await reviewerRefusal(approver.email, { recordType: record.type, recordId: record.id, purpose });
      if (refusal) return fail(approver.name + ': ' + refusal, 422);
      const own = await selfApprovalRefusal(approver.email, [actor.email], purpose);
      if (own) return fail(own, 422);
      const tracker = data.tables.Tracker; if (!tracker) return fail('Tasks are unavailable. Refresh and try again.', 503);
      let task = '';
      const existingApprovals = await recordApprovals(record.type, record.id);
      if (body.action === 'convert') {
        // Controlled conversion of one existing task the requester chose; history and the task ID are kept.
        task = String(body.task || '');
        if (!peers(data, record.type, record.id).some((r) => r.id === task)) return fail('Choose a task on this record.');
        if (existingApprovals.some((a) => a.task === task && a.state !== 'cancelled')) return fail('This task is already an approval step.', 409);
      }
      const prerequisites = Array.isArray(body.prerequisites) ? [...new Set(body.prerequisites.map(String))].slice(0, 50) : [];
      const tasks = timeline(data, record.type, record.id, existingApprovals);
      try { validatePrerequisites(task || '__new__', mode === 'selected' ? prerequisites : [], task ? tasks : [...tasks, { id: '__new__', row: 1e9, sequence: 0, done: false, cancelled: false }]); }
      catch (e) { return fail((e as Error).message, 422); }
      if (mode === 'selected' && !prerequisites.length) return fail('Select at least one prerequisite task, or choose Immediately.');
      if (!task) {
        const field = (name: string) => tracker.schema.fields.find((f) => f.name === name);
        const owner = field('Assigned To'), status = field('Status');
        const changes: Record<string, string> = {
          'Task Description': title, 'Workflow Stage': APPROVAL_STAGE, 'Related Record Type': record.type, 'Content Reference / Planner Row': record.id,
          Status: status?.options?.find((o) => /^not started$/i.test(o)) || status?.options?.find((o) => !/^(completed|done|cancell?ed)$/i.test(o)) || 'Not Started',
        };
        if (owner && (!owner.options?.length || owner.options.includes(approver.name))) changes['Assigned To'] = approver.name;
        if (field('Assigned Email')?.editable) changes['Assigned Email'] = approver.email;
        if (deadline.kind === 'fixed') changes.Deadline = new Date(Date.parse(deadline.at) + 7 * 3600_000).toISOString().slice(0, 10);
        const result = await callStudio({
          action: 'v4.insertWorkflowTask', sheet: 'Tracker', changes, placement: { type: record.type, id: record.id, before: body.before || undefined, after: body.after || undefined },
          requestId: String(body.requestId || crypto.randomUUID()), actorEmail: actor.email, actorName: actor.name,
        }) as unknown as { id?: string };
        task = String(result?.id || ''); if (!task) return fail('The approval step could not be added. Refresh and try again.', 502);
      }
      const now = new Date().toISOString();
      const approval: Approval = {
        task, recordType: record.type, recordId: record.id, title, purpose, approver: approver.email, approverName: approver.name, requester: actor.email,
        requesterName: actor.name, mode, prerequisites: mode === 'selected' ? prerequisites : [], deadline, blocking: body.blocking !== false,
        message: String(body.message || '').slice(0, 2000), destinations: Array.isArray(body.destinations) ? body.destinations.map(String).slice(0, 10) : [],
        state: 'planned', round: 1, revision: 1, activatedAt: null, dueAt: null, decidedBy: null, decidedAt: null, attention: null, createdAt: now, updatedAt: now,
      };
      // INSERT OR IGNORE on the task ID: a retried request never creates a second approval for the same step.
      if (await insertApproval(approval)) await addEvent({ task, round: 1, kind: 'created', actor: actor.email, summary: 'Approval step created by ' + actor.name + (body.action === 'convert' ? ' from an existing task' : '') });
      data = await load();
      await evaluateRecord(data, record.type, record.id, actor.email);
      const saved = await getApproval(task);
      const conflict = saved?.dueAt ? deadlineConflict(saved.dueAt, recordDeadline(data, record.type, record.id)) : false;
      return NextResponse.json({ ok: true, approval: saved, warning: conflict ? 'The approval deadline is after the record’s deadline. Nothing was changed; adjust one of them if needed.' : undefined }, { headers });
    }

    const a = body.task ? await getApproval(String(body.task)) : null;
    if (!a) return fail('Approval step not found. Refresh the record.', 404);
    const access = await recordAccess(user.email, data, a.recordType, a.recordId);
    const me = lower(user.email), isApprover = lower(a.approver) === me, isRequester = lower(a.requester) === me;
    const manager = access.manage && (isRequester || me === OWNER_EMAIL || !access.scoped);
    if (typeof body.expectedRevision === 'number' && body.expectedRevision !== a.revision) return fail('This approval changed since you opened it. Refresh to see the latest version.', 409);
    const done = async (summary: string, kind: string, detail?: Record<string, unknown>, round = a.round) => {
      await addEvent({ task: a.task, round, kind, actor: actor.email, summary, detail });
      await evaluateAfterWrite({ sheet: 'Tracker', id: a.task }, actor.email).catch(() => null);
      return NextResponse.json({ ok: true, approval: await getApproval(a.task) }, { headers });
    };

    // AI work sent for approval: same buttons and history, but the decision is saved through the AI workforce first,
    // which keeps its own rules (Marketing Lead only, blocking questions resolved, exact deliverable version).
    const aiTask = aiTasks(data).get(a.task);
    if (aiTask) {
      if (body.action === 'remind') { /* falls through to the shared reminder below */ }
      else if (body.action !== 'decide') return fail('This approval follows the AI task: it is sent again when ' + agentName(aiTask.profile) + ' returns revised work, and the AI task itself is cancelled from AI Workforce.', 409);
      else {
        if (!isApprover) return fail('Only the assigned approver can decide. AI work is approved by the Marketing Lead.', 403);
        if (a.state !== 'active') return fail('This approval is no longer pending.', 409);
        const reason = String(body.reason || '').trim().slice(0, 2000);
        if (body.decision !== 'approve' && body.decision !== 'changes' && body.decision !== 'reject') return fail('Choose Approve, Request changes or Reject.');
        if (body.decision !== 'approve' && !reason) return fail(body.decision === 'reject' ? 'Add a reason for rejecting.' : 'Describe the changes needed.');
        const { POST: workforce } = await import('@/app/api/workforce/route');
        const saved = await workforce(new Request(new URL('/api/workforce', request.url), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
          action: body.decision === 'approve' ? 'approve' : 'revise', id: a.task, expectedRemarks: aiTask.raw, requestId: 'approval-' + a.task + '-' + a.revision,
          text: body.decision === 'approve' ? reason || 'Approved through the approval step. Publication, spending and external actions remain separate.' : (body.decision === 'reject' ? 'Rejected: ' : '') + reason,
        }) }));
        if (!saved.ok) { const b = await saved.json().catch(() => ({})) as { error?: string }; return fail(b.error || 'The AI task could not record this decision.', saved.status === 409 ? 409 : 400); }
        const state = body.decision === 'approve' ? 'approved' : body.decision === 'changes' ? 'changes' : 'rejected';
        // The AI task has the decision; if this write loses a race, the next read re-syncs the step from the AI task.
        await updateApproval(a.task, { revision: a.revision, state: 'active' }, { state, decidedBy: user.email, decidedAt: new Date().toISOString(), attention: null });
        const verb = state === 'approved' ? 'Approved by ' : state === 'changes' ? 'Changes requested by ' : 'Rejected by ';
        await addEvent({ task: a.task, round: a.round, kind: state, actor: actor.email, summary: verb + actor.name + (reason ? ' · ' + reason : '') + (state === 'approved' ? '' : ' · sent back to ' + agentName(aiTask.profile)), detail: reason ? { feedback: reason } : undefined });
        return NextResponse.json({ ok: true, approval: await getApproval(a.task) }, { headers });
      }
    }

    if (body.action === 'decide') {
      // A human decision is never made by an AI agent, whatever identity it acts for.
      if (isAgentRequest(request)) return fail('Approval decisions are made by people. An AI agent can submit work but cannot approve it.', 403);
      if (!isApprover) return fail('Only the assigned approver can decide. Ask the requester to reassign it.', 403);
      if (a.state !== 'active') return fail(a.state === 'planned' ? 'This approval is still waiting for its prerequisites.' : 'This approval is no longer pending.', 409);
      const refusal = await reviewerRefusal(user.email, a); if (refusal) return fail(refusal, 403);
      const reason = String(body.reason || '').trim().slice(0, 2000);
      if (body.decision === 'approve') {
        // Requests made before this rule are checked here too, and so is a step its approver moved to themselves.
        const moved = await lastEvent(a.task, 'reassigned');
        const own = await selfApprovalRefusal(user.email, [a.requester, moved?.actor || ''], a.purpose);
        if (own) return fail('You cannot approve your own request. Ask for it to be reassigned to someone else.', 403);
        if (isPublishing(a.purpose)) return fail('Publishing approval is given with Save + Approve Auto-post in Creative, so each destination is checked. It completes this step automatically.', 409);
        if (isFinalPublish(a.purpose)) {
          // Approve & schedule: records approval of this exact package (media, caption, account, time, links, rights)
          // for each covered destination. Publication is queued only when every other requirement also passes.
          const { prepareFinalPublish, evaluateContentPlans } = await import('@/lib/studio/publishing/plan-service');
          let commit: () => Promise<string[]>;
          try { commit = await prepareFinalPublish(a, actor, { rightsConfirmed: body.rightsConfirmed === true, allowExtraPost: body.allowExtraPost === true }); }
          catch (e) { return fail(e instanceof Error ? e.message : 'This package cannot be approved yet.', 409); }
          if (!await updateApproval(a.task, { revision: a.revision, state: 'active' }, { state: 'approved', decidedBy: user.email, decidedAt: new Date().toISOString(), attention: null })) return fail('Someone else decided first. Refresh to see the result.', 409);
          let recorded: string[] = [];
          try { recorded = await commit(); }
          catch (e) {
            await updateApproval(a.task, { revision: a.revision + 1, state: 'approved' }, { state: 'active', decidedBy: null, decidedAt: null, attention: e instanceof Error ? e.message : 'Approval could not be recorded.' });
            return fail(e instanceof Error ? e.message : 'Approval could not be recorded. Try again.', 409);
          }
          try { await setTaskStatus(data, a.task, 'done', actor); }
          catch { await addEvent({ task: a.task, round: a.round, kind: 'attention', actor: actor.email, summary: 'Approved; the task status will be updated on the next refresh' }); }
          await addEvent({ task: a.task, round: a.round, kind: 'approved', actor: actor.email, summary: 'Approved & scheduled by ' + actor.name + ' · ' + recorded.join(' / ') + (reason ? ' · ' + reason : ''), detail: { destinations: recorded, ...(reason ? { feedback: reason } : {}) } });
          await evaluateContentPlans(a.recordId, actor.email).catch(() => null);
          return NextResponse.json({ ok: true, approval: await getApproval(a.task) }, { headers });
        }
        if (!await updateApproval(a.task, { revision: a.revision, state: 'active' }, { state: 'approved', decidedBy: user.email, decidedAt: new Date().toISOString(), attention: null })) return fail('Someone else decided first. Refresh to see the result.', 409);
        try { await setTaskStatus(data, a.task, 'done', actor); }
        catch { await addEvent({ task: a.task, round: a.round, kind: 'attention', actor: actor.email, summary: 'Approved; the task status will be updated on the next refresh' }); }
        return done('Approved by ' + actor.name + (reason ? ' · ' + reason : ''), 'approved', reason ? { feedback: reason } : undefined);
      }
      if (body.decision === 'changes' || body.decision === 'reject') {
        if (!reason) return fail(body.decision === 'reject' ? 'Add a reason for rejecting.' : 'Describe the changes needed.');
        const tasks = timeline(data, a.recordType, a.recordId, await recordApprovals(a.recordType, a.recordId));
        const eligible = prerequisitesOf(a.task, a.mode, a.prerequisites, tasks);
        const revise = body.decision === 'changes' ? [...new Set((body.revise || []).map(String))].filter((id) => eligible.includes(id)) : [];
        if (body.decision === 'changes' && eligible.length && !revise.length) return fail('Choose which tasks need revision.');
        const state = body.decision === 'changes' ? 'changes' : 'rejected';
        if (!await updateApproval(a.task, { revision: a.revision, state: 'active' }, { state, decidedBy: user.email, decidedAt: new Date().toISOString() })) return fail('Someone else decided first. Refresh to see the result.', 409);
        // Only the selected work reopens; unrelated completed tasks stay completed.
        for (const id of revise) await setTaskStatus(data, id, 'open', actor).catch(() => null);
        return done((state === 'changes' ? 'Changes requested by ' : 'Rejected by ') + actor.name + ' · ' + reason + (revise.length ? ' · returned: ' + revise.join(', ') : ''), state, { feedback: reason, revise });
      }
      return fail('Choose Approve, Request changes or Reject.');
    }
    if (body.action === 'upgrade_publish') {
      // Explicit, per-request upgrade of a pending creative review. Nothing decided is widened: only open requests qualify,
      // and the approver still sees and decides the full package, including the proposed publishing schedule.
      if (!manager && !isApprover) return fail('Only the requester, a task manager or the approver can upgrade this request.', 403);
      if (a.recordType !== 'Content' || a.purpose !== 'final_creative' || !['planned', 'active', 'changes', 'attention'].includes(a.state)) return fail('Only open Final creative requests on content can be upgraded.', 409);
      const { loadPlanContext, bangkok } = await import('@/lib/studio/publishing/plan-service');
      const { approvalTargets } = await import('@/lib/studio/publishing/plan');
      const ctx = await loadPlanContext(a.recordId);
      const proposed = approvalTargets(ctx.versions, a.destinations).map((d) => d.channel + ' · ' + (d.account || 'account not chosen') + ' · ' + bangkok(d.plannedAt!));
      if (!await updateApproval(a.task, { revision: a.revision, state: a.state }, { purpose: 'final_publish' })) return fail('This approval changed. Refresh and try again.', 409);
      return done('Upgraded to Final creative & auto-publish by ' + actor.name + '. ' + (proposed.length ? 'Proposed: ' + proposed.join(' / ') : 'No publishing time is planned yet') + '. The decision still has to be made on the full package.', 'upgraded', { proposed });
    }
    if (!manager) return fail('Only the requester or someone who manages this record’s tasks can change this request.', 403);
    if (body.action === 'cancel') {
      if (['approved', 'cancelled'].includes(a.state)) return fail('Decided or cancelled approvals stay in history and cannot be withdrawn.', 409);
      if (!await updateApproval(a.task, { revision: a.revision, state: a.state }, { state: 'cancelled' })) return fail('This approval changed. Refresh and try again.', 409);
      await setTaskStatus(data, a.task, 'cancelled', actor).catch(() => null);
      return done('Approval request cancelled by ' + actor.name, 'cancelled');
    }
    if (body.action === 'reassign') {
      if (!['planned', 'active', 'attention', 'changes'].includes(a.state)) return fail('Only open approvals can be reassigned.', 409);
      const people = await candidates(user.email, access.scoped, access.project);
      const next = people.find((p) => lower(p.email) === lower(body.approver || '')); if (!next) return fail('Choose an approver from the list.');
      const refusal = await reviewerRefusal(next.email, a); if (refusal) return fail(next.name + ': ' + refusal, 422);
      const own = await selfApprovalRefusal(next.email, [a.requester, actor.email], a.purpose);
      if (own) return fail(lower(next.email) === me ? own : next.name + ' made this request, so someone else must approve it.', 422);
      if (!await updateApproval(a.task, { revision: a.revision, state: a.state }, { approver: next.email, approverName: next.name, ...(a.state === 'attention' ? { state: 'planned', attention: null } : {}) })) return fail('This approval changed. Refresh and try again.', 409);
      const tracker = data.tables.Tracker!, row = tracker.rows.find((r) => r.id === a.task), owner = tracker.schema.fields.find((f) => f.name === 'Assigned To');
      if (row && owner && (!owner.options?.length || owner.options.includes(next.name)))
        await callStudio({ action: 'v4.writeRecord', sheet: 'Tracker', id: a.task, changes: { 'Assigned To': next.name }, expectedValues: { 'Assigned To': value(tracker, row, 'Assigned To') }, requestId: crypto.randomUUID(), actorEmail: actor.email, actorName: actor.name }).catch(() => null);
      return done('Reassigned from ' + a.approverName + ' to ' + next.name + ' by ' + actor.name, 'reassigned');
    }
    if (body.action === 'remind') {
      if (a.state !== 'active') return fail('Only pending approvals can be reminded.', 409);
      const last = await lastEvent(a.task, 'reminded');
      if (last && Date.now() - Date.parse(last.at) < 12 * 3600_000) return fail('A reminder was sent in the last 12 hours.', 429);
      await addEvent({ task: a.task, round: a.round, kind: 'reminded', actor: actor.email, summary: 'In-app reminder sent to ' + a.approverName + ' by ' + actor.name });
      return NextResponse.json({ ok: true, approval: a }, { headers });
    }
    if (body.action === 'send') {
      // Manual send, or resubmission after a rejection / changes without reopened tasks.
      if (!['planned', 'changes', 'rejected'].includes(a.state)) return fail('This approval is not waiting to be sent.', 409);
      const tasks = timeline(data, a.recordType, a.recordId, await recordApprovals(a.recordType, a.recordId));
      const r = readiness(a.task, 'selected', prerequisitesOf(a.task, a.mode, a.prerequisites, tasks), tasks);
      if (r.missing.length) return fail('A prerequisite was deleted or cancelled. Update the prerequisites first.', 409);
      if (a.state !== 'planned' && r.waiting.length) return fail('Waiting for revised tasks: ' + r.waiting.join(', '), 409);
      const refusal = await reviewerRefusal(a.approver, a); if (refusal) return fail(a.approverName + ': ' + refusal, 422);
      const now = new Date().toISOString(), round = a.state === 'planned' ? a.round : a.round + 1;
      if (!await updateApproval(a.task, { revision: a.revision, state: a.state }, { state: 'active', round, activatedAt: now, dueAt: dueAt(a.deadline, now, recordDeadline(data, a.recordType, a.recordId)), attention: null })) return fail('This approval changed. Refresh and try again.', 409);
      return done((round > 1 ? `Resubmitted for review round ${round}` : 'Sent for approval') + ' by ' + actor.name, 'activated', undefined, round);
    }
    if (body.action === 'update') {
      if (!['planned', 'attention'].includes(a.state)) return fail('Only approvals that have not been sent can be edited.', 409);
      const mode = body.mode ? cleanMode(body.mode) : a.mode;
      const prerequisites = Array.isArray(body.prerequisites) ? [...new Set(body.prerequisites.map(String))] : a.prerequisites;
      try { validatePrerequisites(a.task, mode === 'selected' ? prerequisites : [], timeline(data, a.recordType, a.recordId, await recordApprovals(a.recordType, a.recordId))); }
      catch (e) { return fail((e as Error).message, 422); }
      const patch: Partial<Approval> = { mode, prerequisites: mode === 'selected' ? prerequisites : [], state: 'planned', attention: null };
      if (body.title) patch.title = String(body.title).trim().slice(0, 200);
      if (body.deadline) patch.deadline = cleanDeadline(body.deadline);
      if (typeof body.blocking === 'boolean') patch.blocking = body.blocking;
      if (typeof body.message === 'string') patch.message = body.message.slice(0, 2000);
      if (!await updateApproval(a.task, { revision: a.revision, state: a.state }, patch)) return fail('This approval changed. Refresh and try again.', 409);
      return done('Approval settings updated by ' + actor.name, 'updated');
    }
    return fail('Unknown action.');
  } catch (error) {
    const status = (error as { status?: number })?.status;
    return fail(error instanceof Error ? error.message : 'The approval could not be saved.', status && status >= 400 && status < 600 ? status : 502);
  }
}
