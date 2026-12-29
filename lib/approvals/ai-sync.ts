// AI work sent to a person for approval uses the same approval steps as everything else: it appears in Approvals and
// under Needs approval in My Tasks, gets Approve / Request changes / Reject, and is logged in the same history.
// The AI task stays the source of truth for its own state: this module keeps its approval step in line with it.
// Authority is unchanged: AI work is approved by the Marketing Lead, as the workforce service already enforces.
import { OWNER_EMAIL } from '../access';
import { value, type Dataset, type RecordRow, type Table } from '../studio/model';
import { decode, type Assignment, type ProfileId } from '../workforce/model';
import type { Approval } from './model';
import { addEvent, approvalsFor, insertApproval, updateApproval } from './store';

const AGENT_NAMES: Record<string, string> = { pipeline:'Leo',costing:'Finn',reconciliation:'Felix',creative:'Pixel',product_design:'Terra',tour_ops:'Kai',web_growth:'Webby',partner_crm:'Ivy',knowledge:'Echo',coordinator: 'Ari', social: 'Milo', quality: 'Clara', research: 'Atlas', ads: 'Max', join_tour: 'Luna', marketing_project: 'Nova', fund_outreach: 'Theo', proposal_fund: 'Sage', video: 'Video archive' };
export const agentName = (profile: string) => AGENT_NAMES[profile] || 'AI agent';
const lower = (s: string | null | undefined) => String(s || '').trim().toLowerCase();

export type AiTask = { id: string; profile: ProfileId; assignment: Assignment; raw: string; title: string; recordType: Approval['recordType'] | ''; recordId: string; status: string };
function read(table: Table, row: RecordRow): AiTask | null {
  const raw = value(table, row, 'Remarks');
  if (!raw.startsWith('[AI-WORKFORCE:')) return null;
  let assignment: Assignment | null = null;
  try { assignment = decode(raw); } catch { return null; }
  if (!assignment?.profile) return null;
  const type = value(table, row, 'Related Record Type');
  return { id: row.id, profile: assignment.profile, assignment, raw, title: value(table, row, 'Task Description') || row.id, recordType: type === 'Content' || type === 'Project' ? type : '', recordId: value(table, row, 'Content Reference / Planner Row'), status: value(table, row, 'Status') };
}
/** Every AI task in the Tracker, keyed by task ID. */
export function aiTasks(data: Dataset): Map<string, AiTask> {
  const table = data.tables?.Tracker, out = new Map<string, AiTask>();
  if (!table) return out;
  for (const row of table.rows) { const t = read(table, row); if (t) out.set(t.id, t); }
  return out;
}

/** What the approval step should be, given the AI task. null = no step is needed. */
export function wantedState(t: AiTask): 'active' | 'approved' | 'changes' | 'cancelled' | null {
  if (/^(cancelled|canceled|superseded|archived)$/i.test(t.status)) return 'cancelled';
  const s = t.assignment.state;
  if (s === 'review' && t.assignment.deliverable) return 'active';
  if (s === 'approved') return 'approved';
  if (s === 'revision' || s === 'working' || s === 'queued' || s === 'blocked') return 'changes';
  return null;
}

function newStep(t: AiTask, now: string): Approval {
  const assigner = t.assignment.events.find((e) => e.action === 'assign')?.actor || OWNER_EMAIL;
  const d = t.assignment.deliverable!;
  const summary = (d.brief?.request || d.text || '').trim();
  return {
    task: t.id, recordType: t.recordType as Approval['recordType'], recordId: t.recordId, title: 'Review ' + agentName(t.profile) + '’s work · ' + t.title, purpose: 'deliverable',
    approver: OWNER_EMAIL, approverName: 'Marketing Lead', requester: lower(assigner), requesterName: agentName(t.profile) + ' (AI)',
    mode: 'immediate', prerequisites: [], deadline: { kind: 'none' }, blocking: false, message: summary.slice(0, 2000), destinations: [],
    state: 'active', round: 1, revision: 1, activatedAt: now, dueAt: null, decidedBy: null, decidedAt: null, attention: null, createdAt: now, updatedAt: now,
  };
}

/**
 * Bring AI tasks' approval steps in line with the AI work. Event driven after each workforce save, and run again on
 * reads as recovery. Every change is a compare-and-set on the step's revision, so retries and parallel reads are safe.
 * Returns the AI tasks it looked at, so callers can show the agent on the approval card.
 */
export async function syncAiApprovals(data: Dataset, only?: string[], now = new Date().toISOString()) {
  const all = aiTasks(data);
  const tasks = [...all.values()].filter((t) => t.recordType && t.recordId && (!only || only.includes(t.id)));
  const existing = new Map((await approvalsFor(tasks.map((t) => t.id))).map((a) => [a.task, a]));
  for (const t of tasks) {
    const want = wantedState(t), a = existing.get(t.id), agent = agentName(t.profile);
    if (!a) {
      if (want !== 'active') continue;
      if (await insertApproval(newStep(t, now))) await addEvent({ task: t.id, round: 1, kind: 'activated', actor: OWNER_EMAIL, summary: agent + ' (AI) submitted work for review · assigned to Marketing Lead', at: now });
      continue;
    }
    if (!want || want === a.state) continue;
    if (want === 'active' && ['changes', 'rejected', 'cancelled'].includes(a.state)) {
      const round = a.round + 1, d = t.assignment.deliverable!;
      if (await updateApproval(t.id, { revision: a.revision, state: a.state }, { state: 'active', round, activatedAt: now, decidedBy: null, decidedAt: null, attention: null, message: (d.brief?.request || d.text || '').trim().slice(0, 2000) }))
        await addEvent({ task: t.id, round, kind: 'activated', actor: OWNER_EMAIL, summary: 'Revised work submitted by ' + agent + ' (AI) · review round ' + round, at: now });
      continue;
    }
    if (a.state !== 'active') continue; // Decided steps keep their decision; only a pending one follows the AI task.
    if (want === 'approved') {
      const by = t.assignment.approvalDecision?.actor || OWNER_EMAIL, at = t.assignment.approvalDecision?.at || now;
      if (await updateApproval(t.id, { revision: a.revision, state: 'active' }, { state: 'approved', decidedBy: by, decidedAt: at }))
        await addEvent({ task: t.id, round: a.round, kind: 'approved', actor: by, summary: 'Approved by ' + by + ' in AI Workforce', at: now });
    } else if (want === 'changes') {
      if (await updateApproval(t.id, { revision: a.revision, state: 'active' }, { state: 'changes', decidedBy: OWNER_EMAIL, decidedAt: now }))
        await addEvent({ task: t.id, round: a.round, kind: 'changes', actor: OWNER_EMAIL, summary: 'Changes requested in AI Workforce', at: now });
    } else if (want === 'cancelled') {
      if (await updateApproval(t.id, { revision: a.revision, state: 'active' }, { state: 'cancelled', attention: 'The AI task was cancelled.' }))
        await addEvent({ task: t.id, round: a.round, kind: 'cancelled', actor: OWNER_EMAIL, summary: 'Approval withdrawn because the AI task was cancelled', at: now });
    }
  }
  return all;
}
