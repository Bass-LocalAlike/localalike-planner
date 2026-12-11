import {AlertCircle, Check, Circle, Clock, Lock, Play, Send, X} from 'lucide-react';
import {completed, taskLate, terminal, todayInBangkok} from '@/lib/studio/actions';
import {contentReadiness, taskWorkflow} from '@/lib/studio/workflow';
import {value,type Dataset,type Entry} from '@/lib/studio/model';

export function recordPresentation(data: Dataset, entry: Entry) {

 if (/^cancell?ed$/i.test(entry.status.trim())) return {label:'Cancelled',tone:'cancelled',quiet:true};
 const projected=!!value(data.tables[entry.source]!,entry.record,'Work key');
 const readiness = !projected&&entry.source === 'Planner' ? contentReadiness(data, entry) : null;

 if (readiness?.posted || (readiness && /^published$/i.test(entry.status.trim())) || completed(data, entry.status, entry.source)) {
  return {label: readiness ? 'Published' : 'Done', tone: 'done', quiet: true};
 }
 if (terminal(data, entry.status, entry.source)) return {label: entry.status, tone: 'done', quiet: true};
 const workflow = !data.sharedView&&!projected&&entry.source === 'Tracker' ? taskWorkflow(data, entry) : null;
 if (entry.source === 'Tracker' && taskLate(data, entry.record)) return {label: 'Overdue', tone: 'urgent', quiet: false};
 if (workflow?.previous.length) return {label: 'Blocked', tone: 'blocked', quiet: false};
 if (/^urgent$/i.test(entry.status.trim())) return {label:'Urgent',tone:'priority',quiet:false};
 if (workflow?.label === 'Linked record unavailable'||workflow?.label==='Linked record duplicated') return {label: 'Link Issue', tone: 'urgent', quiet: false};
 if (/^(submitted for review|awaiting approval|pending approval|needs approval|approval required|review required)$/i.test(entry.status.trim())) return {label: 'Needs Approval', tone: 'urgent', quiet: false};
 if (readiness && (readiness.ready || /^ready to post$/i.test(entry.status.trim()))) return {label: 'Ready to Post', tone: 'publish', quiet: false};
 if (workflow?.label === 'Ready to proceed') return {label: 'Ready', tone: 'ready', quiet: false};
 const active = /^active$/i.test(entry.status.trim());
 const today = todayInBangkok();
 const past = ['Exhibitions','Join-Tour'].includes(entry.category) && !!entry.end && entry.end < today && !entry.milestones?.some(milestone=>milestone.date>=today);
 return {label: entry.status || 'No status', tone: active && !past ? 'active' : 'normal', quiet: past};
}

export function isArchivedPresentation(status:ReturnType<typeof recordPresentation>){return status.tone==='done'||status.tone==='cancelled';}

export function RecordStatus({status}: {status: ReturnType<typeof recordPresentation>}) {
 const Icon = status.tone === 'cancelled' ? X : status.tone === 'publish' ? Send : status.tone === 'done' ? Check : (status.tone === 'urgent' || status.tone === 'priority') ? AlertCircle : status.tone === 'blocked' ? Lock : status.tone === 'ready' ? Play : status.tone === 'active' ? Circle : Clock;
 return <span className={'studio-record-status tone-'+status.tone} title={status.label}><Icon aria-hidden="true"/><span>{status.label}</span></span>;
}

/** Shared compact workflow control; achievement and source approval remain separate. */
export function StudioStatusSelect({value,options,onChange,disabled=false,label}:{value:string;options:readonly string[];onChange:(next:string)=>void;disabled?:boolean;label:string}){
 const tone=/^(completed|success|done|posted|published)$/i.test(value)?'done':/^cancel/i.test(value)?'cancelled':/pending|review/i.test(value)?'urgent':/hold|blocked/i.test(value)?'blocked':/progress|active|ready/i.test(value)?'active':'normal';
 const Icon=tone==='done'?Check:tone==='cancelled'?X:tone==='blocked'?Lock:tone==='urgent'?AlertCircle:Clock;
 return <span className={'studio-status-select tone-'+tone}><Icon aria-hidden="true"/><select aria-label={label} value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>{Array.from(new Set([value,...options])).map(o=><option key={o} value={o}>{o||'No status'}</option>)}</select></span>;
}
