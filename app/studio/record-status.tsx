import {AlertCircle, Check, Circle, Clock, Hourglass, Lock, Play, Send, X} from 'lucide-react';
import {recordPresentation} from '@/lib/studio/record-presentation';
export {recordPresentation,isArchivedPresentation} from '@/lib/studio/record-presentation';

/** A record waiting for approval keeps its place among the things needing attention, and is shown as a wait; a stop typed by a team is shown as a stop. */
export function statusKind(status: ReturnType<typeof recordPresentation>) {
 const review = (status.tone === 'urgent' || status.tone === 'normal') && /approv|review|awaiting|submitted/i.test(status.label);
 const stopped = status.tone === 'normal' && /^(blocked|on hold|failed)$/i.test(status.label.trim());
 return {review, stopped, className: 'tone-' + status.tone + (review ? ' is-review' : stopped ? ' is-stopped' : '')};
}

export function RecordStatus({status}: {status: ReturnType<typeof recordPresentation>}) {
 const {review, stopped, className} = statusKind(status);
 const Icon = review ? Hourglass : stopped ? Lock : status.tone === 'cancelled' ? X : status.tone === 'publish' ? Send : status.tone === 'done' ? Check : (status.tone === 'urgent' || status.tone === 'priority') ? AlertCircle : status.tone === 'blocked' ? Lock : status.tone === 'ready' ? Play : status.tone === 'active' ? Circle : Clock;
 return <span className={'studio-record-status '+className} title={status.label}><Icon aria-hidden="true"/><span>{status.label}</span></span>;
}

/** Shared compact workflow control; achievement and source approval remain separate. */
export function StudioStatusSelect({value,options,onChange,disabled=false,label}:{value:string;options:readonly string[];onChange:(next:string)=>void;disabled?:boolean;label:string}){
 const tone=/^(completed|success|done|posted|published)$/i.test(value)?'done':/^cancel/i.test(value)?'cancelled':/pending|review|approval/i.test(value)?'review':/hold|blocked|overdue|failed/i.test(value)?'blocked':/progress|active|ready/i.test(value)?'active':'normal';
 const Icon=tone==='done'?Check:tone==='cancelled'?X:tone==='blocked'?Lock:tone==='review'?Hourglass:Clock;
 return <span className={'studio-status-select tone-'+tone} title={label+': '+value+(disabled?' (read-only)':'')} aria-disabled={disabled||undefined}><Icon aria-hidden="true"/><select aria-label={label} value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>{Array.from(new Set([value,...options])).map(o=><option key={o} value={o}>{o||'No status'}</option>)}</select></span>;
}
