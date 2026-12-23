import 'server-only';
import type { TaskNotice } from '@/lib/workforce/notices';
import { personApprovals, lastEvent } from './store';
import { bangkok, overdue, studioHref } from './model';

const DAY = 24 * 3600_000;
/**
 * In-app notices for the shared approval step (no email). The approver hears about an approval only once it
 * is active; planned steps that still wait for work stay quiet. Ids carry round, approver and reminder time,
 * so the existing inbox shows each event once and a refresh never duplicates it.
 */
export async function approvalNotices(email: string, now = Date.now()): Promise<TaskNotice[]> {
  const me = email.trim().toLowerCase(), out: TaskNotice[] = [];
  for (const a of await personApprovals(email)) {
    if (a.state === 'active' && a.approver.toLowerCase() === me) {
      const reminded = await lastEvent(a.task, 'reminded').catch(() => null);
      out.push({
        id: `${a.task}:approval:${a.round}:${me}:${reminded?.at || ''}`, threadId: 'approval:' + a.task, taskId: a.task, kind: 'approval', category: 'needs', tone: 'approval',
        title: 'Approval needed: ' + a.title,
        detail: `${a.recordId} · requested by ${a.requesterName}${a.round > 1 ? ` · review round ${a.round}` : ''}${a.dueAt ? ' · due ' + bangkok(a.dueAt) + ' ICT' : ''}`,
        href: studioHref(a), overdue: overdue(a, now), deadline: a.dueAt || undefined,
      });
    }
    if (a.requester.toLowerCase() === me && a.approver.toLowerCase() !== me && a.decidedAt && now - Date.parse(a.decidedAt) < 14 * DAY && ['approved', 'changes', 'rejected'].includes(a.state)) {
      out.push({
        id: `${a.task}:decision:${a.round}:${a.state}`, threadId: 'approval:' + a.task, taskId: a.task, kind: 'result', category: a.state === 'approved' ? 'updates' : 'needs',
        tone: a.state === 'approved' ? 'update' : 'blocker', title: (a.state === 'approved' ? 'Approved: ' : a.state === 'changes' ? 'Changes requested: ' : 'Rejected: ') + a.title,
        detail: `${a.recordId} · ${a.approverName}`, href: studioHref(a), overdue: false,
      });
    }
    if (a.state === 'attention' && a.requester.toLowerCase() === me) {
      out.push({ id: `${a.task}:attention:${a.revision}`, threadId: 'approval:' + a.task, taskId: a.task, kind: 'result', category: 'needs', tone: 'blocker', title: 'Approval needs action: ' + a.title, detail: a.attention || 'Open the record to fix this approval.', href: studioHref(a), overdue: false });
    }
  }
  return out;
}
