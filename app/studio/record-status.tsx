import {AlertCircle, Check, Circle, Clock, Lock, Play, Send, X} from 'lucide-react';
import {recordPresentation} from '@/lib/studio/record-presentation';
export {recordPresentation,isArchivedPresentation} from '@/lib/studio/record-presentation';

export function RecordStatus({status}: {status: ReturnType<typeof recordPresentation>}) {
 const Icon = status.tone === 'cancelled' ? X : status.tone === 'publish' ? Send : status.tone === 'done' ? Check : (status.tone === 'urgent' || status.tone === 'priority') ? AlertCircle : status.tone === 'blocked' ? Lock : status.tone === 'ready' ? Play : status.tone === 'active' ? Circle : Clock;
 return <span className={'studio-record-status tone-'+status.tone} title={status.label}><Icon aria-hidden="true"/><span>{status.label}</span></span>;
}

/** Shared compact workflow control; achievement and source approval remain separate. */
export function StudioStatusSelect({value,options,onChange,disabled=false,label}:{value:string;options:readonly string[];onChange:(next:string)=>void;disabled?:boolean;label:string}){
 const tone=/^(completed|success|done|posted|published)$/i.test(value)?'done':/^cancel/i.test(value)?'cancelled':/pending|review/i.test(value)?'urgent':/hold|blocked/i.test(value)?'blocked':/progress|active|ready/i.test(value)?'active':'normal';
 const Icon=tone==='done'?Check:tone==='cancelled'?X:tone==='blocked'?Lock:tone==='urgent'?AlertCircle:Clock;
 return <span className={'studio-status-select tone-'+tone} title={label+': '+value+(disabled?' (read-only)':'')} aria-disabled={disabled||undefined}><Icon aria-hidden="true"/><select aria-label={label} value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>{Array.from(new Set([value,...options])).map(o=><option key={o} value={o}>{o||'No status'}</option>)}</select></span>;
}
