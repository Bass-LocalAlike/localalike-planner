import {AlertCircle, Check, Clock, Lock, Play} from 'lucide-react';
import {completed, taskLate, terminal, todayInBangkok} from '@/lib/studio/actions';
import {contentReadiness, taskWorkflow} from '@/lib/studio/workflow';
import type {Dataset, Entry} from '@/lib/studio/model';

export function recordPresentation(data: Dataset, entry: Entry) {

 const readiness = entry.source === 'Planner' ? contentReadiness(data, entry) : null;

 if (readiness?.posted || completed(data, entry.status, entry.source)) {
  return {label: readiness ? 'Published' : 'Done', tone: 'done', quiet: true};
 }
 if (terminal(data, entry.status, entry.source)) return {label: entry.status, tone: 'done', quiet: true};
 const workflow = entry.source === 'Tracker' ? taskWorkflow(data, entry) : null;
 if (entry.source === 'Tracker' && taskLate(data, entry.record)) return {label: 'Overdue', tone: 'urgent', quiet: false};
 if (workflow?.previous.length) return {label: 'Blocked', tone: 'blocked', quiet: false};
 if (workflow?.label === 'Linked record unavailable') return {label: 'Link Issue', tone: 'urgent', quiet: false};
 if (/^(awaiting approval|pending approval|needs approval|approval required|review required)$/i.test(entry.status.trim())) return {label: 'Needs Approval', tone: 'urgent', quiet: false};
 if (readiness?.ready) return {label: 'Ready to Post', tone: 'ready', quiet: false};
 if (workflow?.label === 'Ready to proceed') return {label: 'Ready', tone: 'ready', quiet: false};
 const today = todayInBangkok();
 const past = ['Exhibitions','Join-Tour'].includes(entry.category) && !!entry.end && entry.end < today && !entry.milestones?.some(milestone=>milestone.date>=today);
 return {label: entry.status || 'No status', tone: 'normal', quiet: past};
}

export function RecordStatus({status}: {status: ReturnType<typeof recordPresentation>}) {
 const Icon = status.tone === 'done' ? Check : status.tone === 'urgent' ? AlertCircle : status.tone === 'blocked' ? Lock : status.tone === 'ready' ? Play : Clock;
 return <span className={'studio-record-status tone-'+status.tone} title={status.label}><Icon aria-hidden="true"/><span>{status.label}</span></span>;
}
