import type { ApprovalMode, ApprovalPurpose, DeadlineRule } from './model';

/**
 * Reusable task sequence. Steps keep their kind, order, prerequisites (by step position), default owner,
 * deadline relative to the record's deadline and blocking rule. Completion states, decisions, evidence,
 * attachments and publication receipts are never part of a template.
 */
export type TemplateStep = {
  title: string; kind: 'task' | 'approval'; stage: string; role: string; offsetDays: number | null;
  approval?: { purpose: ApprovalPurpose; mode: ApprovalMode; prerequisites: number[]; deadline: DeadlineRule; blocking: boolean; approver?: string };
};
export type TemplateScope = 'personal' | 'project' | 'department' | 'organization';
export type WorkflowTemplate = { id: string; name: string; scope: TemplateScope | 'built-in'; scopeId: string; recordType: 'Content' | 'Project'; steps: TemplateStep[]; createdBy: string };

const task = (title: string, stage: string, offsetDays: number | null = null): TemplateStep => ({ title, kind: 'task', stage, role: '', offsetDays });
const approval = (title: string, purpose: ApprovalPurpose, prerequisites: number[], offsetDays: number | null = null): TemplateStep =>
  ({ title, kind: 'approval', stage: 'Approval', role: '', offsetDays, approval: { purpose, mode: 'selected', prerequisites, deadline: { kind: 'days', value: 1 }, blocking: true } });

export const BUILT_IN: WorkflowTemplate[] = [
  { id: 'builtin-video', name: 'Video production', scope: 'built-in', scopeId: '', recordType: 'Content', createdBy: '', steps: [
    task('Prepare creative brief', 'Planning', -10), approval('Approve concept', 'concept', [0], -9), task('Shortlist footage', 'Production', -6),
    task('Edit video', 'Production', -3), task('Write caption', 'Copywriting', -3), approval('Approve final creative', 'final_creative', [3, 4], -2), task('Prepare publication', 'Publishing prep', -1),
  ] },
  { id: 'builtin-artwork', name: 'Standard artwork', scope: 'built-in', scopeId: '', recordType: 'Content', createdBy: '', steps: [
    task('Write caption', 'Copywriting', -3), task('Design artwork', 'Design', -2), approval('Approve final creative', 'final_creative', [0, 1], -1),
  ] },
  { id: 'builtin-quotation', name: 'Corporate quotation', scope: 'built-in', scopeId: '', recordType: 'Project', createdBy: '', steps: [
    task('Prepare itinerary', 'Planning'), task('Calculate pricing', 'Pricing'), task('Review quotation', 'Review'), approval('Approve quotation', 'quotation', [0, 1, 2]),
  ] },
];

export function cleanSteps(raw: unknown): TemplateStep[] {
  if (!Array.isArray(raw)) throw Error('A template needs at least one step.');
  const steps = raw.slice(0, 40).map((s, i): TemplateStep => {
    const v = (s || {}) as Record<string, unknown>, a = (v.approval || null) as Record<string, unknown> | null;
    const title = String(v.title || '').trim().slice(0, 200); if (!title) throw Error(`Step ${i + 1} needs a title.`);
    const offset = v.offsetDays === null || v.offsetDays === undefined || v.offsetDays === '' ? null : Math.max(-365, Math.min(365, Math.round(Number(v.offsetDays))));
    const step: TemplateStep = { title, kind: v.kind === 'approval' ? 'approval' : 'task', stage: String(v.stage || '').slice(0, 80), role: String(v.role || '').slice(0, 120), offsetDays: Number.isFinite(offset as number) ? offset : null };
    if (step.kind === 'approval') {
      const prerequisites = Array.isArray(a?.prerequisites) ? [...new Set(a!.prerequisites.map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n < i) : [];
      step.stage = 'Approval';
      step.approval = { purpose: (a?.purpose as ApprovalPurpose) || 'general', mode: (a?.mode as ApprovalMode) || (prerequisites.length ? 'selected' : 'previous'), prerequisites,
        deadline: (a?.deadline as DeadlineRule) || { kind: 'none' }, blocking: a?.blocking !== false, ...(a?.approver ? { approver: String(a.approver) } : {}) };
    }
    return step;
  });
  if (!steps.length) throw Error('A template needs at least one step.');
  return steps;
}
/** Dates are whole Bangkok days relative to the record deadline. */
export function stepDate(recordDeadline: string | null, offsetDays: number | null) {
  if (!recordDeadline || offsetDays === null) return '';
  return new Date(Date.parse(recordDeadline) + 7 * 3600_000 + offsetDays * 24 * 3600_000).toISOString().slice(0, 10);
}
