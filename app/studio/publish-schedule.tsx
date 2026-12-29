'use client';
import { askConfirm } from '@/components/ui/ask';
import {DateInput} from '@/components/ui/date-input';
// Publishing schedule at the top of a content item's Tasks tab, and the system-run Auto-publish step at the end of
// its task flow. Both read one plan evaluation from /api/studio/publish-plans; the server makes every decision.
import {useCallback,useEffect,useState} from 'react';
import {AlertTriangle,CalendarClock,Check,CircleDashed,Pencil,Plus,Rocket,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Network} from './post-card';
import './publish-schedule.css';

export type PlanBlocker={kind:'task'|'cancelled_task'|'approval'|'check'|'mode';label:string;owner?:string;taskId?:string};
export type PlanCheck={id:string;label:string;ok:boolean;detail?:string};
export type PlanRow={
 id:string;channel:string;account:string;pageId:string;format:string;at:number;autoPublish:boolean;status:string|null;label:string;tone:string;
 blockers:PlanBlocker[];checks:PlanCheck[];progress:{done:number;total:number};approval:{by:string;at:string}|null;
 approvalStep:{task:string;state:string;approver:string}|null;job:{status:string;scheduledAt?:number;error?:string;permalink?:string}|null;
 ctaUrl:string;promoEndsAt:string;rightsConfirmed:boolean;rightsNote:string;optionalTasks:string[];resolvedTasks:string[];
 dayLimitOverride:boolean;missedAt:string;planCancelled:boolean;liveUrl:string;caption:string;assets:string[];
};
export type PlanMedia={id:string;name:string;width:number;height:number;video:boolean;preview:string;version:string};
export type PlanOverview={
 content:string;title:string;project:string;cta:string;revision:number;writable:boolean;canApprove:boolean;rows:PlanRow[];
 events:Array<{destination:string;kind:string;actor:string;summary:string;at:string}>;
 tasks:Array<{id:string;title:string;owner:string;done:boolean;cancelled:boolean;approval:boolean}>;
 steps:Array<{task:string;state:string;approver:string;destinations:string[]}>;media?:Record<string,PlanMedia[]>;
};
export const PLAN_CHANGE='la-publish-plans-change';

const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const local=(at:number)=>new Date(at+25200000).toISOString();
export const planDate=(at:number)=>{if(!at)return 'No time set';const s=local(at);return Number(s.slice(8,10))+' '+months[Number(s.slice(5,7))-1]+' '+s.slice(0,4)+' · '+s.slice(11,16);};

/** One plan read per content; refreshed after any plan save or approval decision on the page. */
export function usePublishPlans(content:string,enabled:boolean,version?:unknown,withPackage=false){
 const [data,setData]=useState<PlanOverview|null>(null),[error,setError]=useState('');
 const load=useCallback(async()=>{
  if(!enabled||!content)return;
  try{const r=await fetch('/api/studio/publish-plans?content='+encodeURIComponent(content)+(withPackage?'&package=1':''),{cache:'no-store'});const j=await r.json() as PlanOverview&{error?:string};if(!r.ok)throw Error(j.error||'The schedule could not be loaded.');setData(j);setError('');}
  catch(e){setError(e instanceof Error?e.message:'The schedule could not be loaded.');}
 },[content,enabled,withPackage]);
 useEffect(()=>{void load();},[load,version]);
 useEffect(()=>{const again=()=>void load();window.addEventListener(PLAN_CHANGE,again);return()=>window.removeEventListener(PLAN_CHANGE,again);},[load]);
 return {data,error,reload:load,setData};
}

async function savePlan(body:Record<string,unknown>){
 const r=await fetch('/api/studio/publish-plans',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const j=await r.json() as PlanOverview&{error?:string};if(!r.ok)throw Error(j.error||'The schedule could not be saved.');
 window.dispatchEvent(new Event(PLAN_CHANGE));return j;
}

function StatusChip({row}:{row:PlanRow}){
 return <b className="pub-chip" data-tone={row.tone}>{row.label}</b>;
}
function stepsLeft(row:PlanRow){const n=row.blockers.filter(b=>b.kind==='task'||b.kind==='cancelled_task'||b.kind==='approval').length;return n?'Waiting for '+n+(n===1?' step':' steps'):'';}

export default function PublishSchedule({content,version,onOpenTask}:{content:string;version?:unknown;onOpenTask:(task:string)=>void}){
 const {data,error,setData}=usePublishPlans(content,!!content,version);
 const [editing,setEditing]=useState(''),[adding,setAdding]=useState(false),[busy,setBusy]=useState(''),[message,setMessage]=useState('');
 if(!content)return null;
 if(error&&!data)return <section className="pub-schedule" aria-label="Publishing schedule"><p className="pub-note" role="alert">{error}</p></section>;
 if(!data)return <section className="pub-schedule" aria-label="Publishing schedule" aria-busy="true"><header><h3>Publishing schedule</h3></header><p className="pub-note">Loading…</p></section>;
 const rows=data.rows.filter(r=>r.pageId||r.at);
 const run=async(key:string,body:Record<string,unknown>)=>{setBusy(key);setMessage('');try{setData(await savePlan({content,revision:data.revision,...body}));setEditing('');setAdding(false);}catch(e){setMessage(e instanceof Error?e.message:'Could not save.');}finally{setBusy('');}};
 return <section className="pub-schedule" aria-labelledby="pub-schedule-title">
  <header><h3 id="pub-schedule-title">Publishing schedule</h3>{data.writable&&!adding&&<Button type="button" size="sm" variant="ghost" onClick={()=>setAdding(true)}><Plus size={14}/>Add platform</Button>}</header>
  {adding&&<AddPlatform busy={busy==='add'} existing={rows} onCancel={()=>setAdding(false)} onAdd={add=>void run('add',{add})}/>}
  {!rows.length&&!adding&&<p className="pub-note">No publishing time yet. Plan one now; it publishes only when production and approval are complete.</p>}
  {rows.map(row=><article key={row.id} className="pub-row" data-tone={row.tone}>
   <div className="pub-line">
    <span className="pub-dest"><span className="pub-net"><Network channel={row.channel}/></span><strong>{row.channel}</strong><span>· {row.account||'Choose account'}</span></span>
    <StatusChip row={row}/>
    {data.writable&&editing!==row.id&&!['published','publishing'].includes(row.status||'')&&<Button type="button" size="sm" variant="ghost" aria-label={'Edit '+row.channel+' schedule'} onClick={()=>setEditing(row.id)}><Pencil size={14}/>Edit</Button>}
   </div>
   <p className="pub-when"><CalendarClock size={14} aria-hidden="true"/>{planDate(row.at)} Bangkok<span>· {row.autoPublish?'Auto-publish':'Manual'}</span></p>
   {row.progress.total>0&&!['published','cancelled'].includes(row.status||'')&&<div className="pub-progress">
    <span>{stepsLeft(row)||'All steps complete'}</span>
    <div role="progressbar" aria-label={'Steps completed for '+row.channel} aria-valuemin={0} aria-valuemax={row.progress.total} aria-valuenow={row.progress.done}><i style={{width:(row.progress.total?row.progress.done/row.progress.total*100:0)+'%'}}/></div>
    <small>{row.progress.done}/{row.progress.total} completed</small>
   </div>}
   {data.writable&&row.pageId&&!['published','publishing','cancelled'].includes(row.status||'')&&<label className="pub-auto"><input type="checkbox" checked={row.autoPublish} disabled={!!busy} onChange={e=>void run('auto:'+row.id,{destination:row.id,changes:{autoPublish:e.target.checked}})}/>Auto-publish when requirements are met</label>}
   {row.blockers.length>0&&!['published'].includes(row.status||'')&&<ul className="pub-blockers" aria-label={'What is blocking '+row.channel}>
    {row.blockers.filter(b=>b.kind!=='mode').slice(0,6).map((b,i)=><li key={i} data-kind={b.kind}>
     {b.kind==='check'||b.kind==='cancelled_task'?<AlertTriangle size={14} aria-hidden="true"/>:<CircleDashed size={14} aria-hidden="true"/>}
     <span>{b.label}{b.owner&&<small> · {b.owner}</small>}</span>
     {b.taskId&&<button type="button" onClick={()=>onOpenTask(b.taskId!)}>Open</button>}
     {b.kind==='cancelled_task'&&b.taskId&&data.writable&&<button type="button" disabled={!!busy} onClick={()=>void run('resolve:'+b.taskId,{destination:row.id,changes:{resolvedTasks:[...row.resolvedTasks,b.taskId]}})}>Resolve</button>}
    </li>)}
   </ul>}
   {row.job?.error&&<p className="pub-note" role="alert">{row.job.error}</p>}
   {(row.liveUrl||row.job?.permalink)&&<p className="pub-note"><a href={row.liveUrl||row.job?.permalink} target="_blank" rel="noreferrer">Open live post</a></p>}
   {editing===row.id&&<PlanEditor row={row} tasks={data.tasks} busy={busy===row.id} onCancel={()=>setEditing('')} onSave={changes=>void run(row.id,{destination:row.id,changes})}/>}
  </article>)}
  {message&&<p className="pub-note" role="alert">{message}</p>}
  {data.events.length>0&&<details className="pub-history"><summary>Schedule history · {data.events.length}</summary><ol>{data.events.map((e,i)=><li key={i}><time>{new Date(e.at).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</time><span>{e.summary}</span></li>)}</ol></details>}
 </section>;
}

function AddPlatform({busy,existing,onAdd,onCancel}:{busy:boolean;existing:PlanRow[];onAdd:(add:{channel:string;pageId:string;account:string;format:string})=>void;onCancel:()=>void}){
 const [accounts,setAccounts]=useState<Array<{pageId:string;name:string;instagramName?:string;facebook:boolean;instagram:boolean}>|null>(null),[pick,setPick]=useState(''),[format,setFormat]=useState('Photo'),[error,setError]=useState('');
 useEffect(()=>{fetch('/api/studio/publishing/accounts',{cache:'no-store'}).then(async r=>{const j=await r.json() as {accounts?:typeof accounts;error?:string};if(!r.ok)throw Error(j.error||'Connected accounts are unavailable.');setAccounts(j.accounts||[]);}).catch(e=>setError(e.message));},[]);
 const options=(accounts||[]).flatMap(a=>[...(a.facebook?[{key:'Facebook:'+a.pageId,channel:'Facebook',pageId:a.pageId,account:a.name}]:[]),...(a.instagram?[{key:'Instagram:'+a.pageId,channel:'Instagram',pageId:a.pageId,account:'@'+(a.instagramName||a.name)}]:[])]).filter(o=>!existing.some(r=>r.channel===o.channel&&r.pageId===o.pageId));
 const chosen=options.find(o=>o.key===pick);
 return <div className="pub-editor">
  {error?<p className="pub-note" role="alert">{error}</p>:!accounts?<p className="pub-note">Loading connected accounts…</p>:
   <div className="pub-fields"><label>Platform and account<select data-plain value={pick} onChange={e=>setPick(e.target.value)}><option value="">Choose</option>{options.map(o=><option key={o.key} value={o.key}>{o.channel} · {o.account}</option>)}</select></label>
    <label>Format<select data-plain value={format} onChange={e=>setFormat(e.target.value)}>{(chosen?.channel==='Instagram'?['Photo','Carousel','Reel']:['Photo','Carousel','Video']).map(f=><option key={f}>{f}</option>)}</select></label></div>}
  <div className="pub-actions"><Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button><Button type="button" size="sm" disabled={!chosen||busy} onClick={()=>chosen&&onAdd({channel:chosen.channel,pageId:chosen.pageId,account:chosen.account,format})}>{busy?'Adding…':'Add'}</Button></div>
 </div>;
}

function PlanEditor({row,tasks,busy,onSave,onCancel}:{row:PlanRow;tasks:PlanOverview['tasks'];busy:boolean;onSave:(changes:Record<string,unknown>)=>void;onCancel:()=>void}){
 const start=row.at?local(row.at):'';
 const [day,setDay]=useState(start.slice(0,10)),[time,setTime]=useState(start.slice(11,16)||'18:00'),[auto,setAuto]=useState(row.autoPublish||!row.at);
 const [cta,setCta]=useState(row.ctaUrl),[promo,setPromo]=useState(row.promoEndsAt),[rights,setRights]=useState(row.rightsConfirmed),[note,setNote]=useState(row.rightsNote);
 const [optional,setOptional]=useState<string[]>(row.optionalTasks);
 const at=day&&time?Date.parse(day+'T'+time+':00+07:00'):0,past=!!at&&at<=Date.now();
 const work=tasks.filter(t=>!t.approval);
 return <form className="pub-editor" onSubmit={e=>{e.preventDefault();onSave({plannedAt:at||null,autoPublish:auto,ctaUrl:cta.trim(),promoEndsAt:promo,rightsConfirmed:rights,rightsNote:note.trim(),optionalTasks:optional});}}>
  <div className="pub-fields">
   <label>Date<DateInput data-plain type="date" value={day} required onChange={e=>setDay(e.target.value)}/></label>
   <label>Time (Bangkok)<input data-plain type="time" value={time} required onChange={e=>setTime(e.target.value)}/></label>
   <label className="pub-wide">CTA or booking link<input data-plain type="url" inputMode="url" placeholder="https://" value={cta} onChange={e=>setCta(e.target.value)}/></label>
   <label>Promotion ends<DateInput data-plain type="date" value={promo} onChange={e=>setPromo(e.target.value)}/></label>
  </div>
  <label className="pub-auto"><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/>Auto-publish when requirements are met</label>
  <label className="pub-auto"><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/>Media usage rights confirmed</label>
  {rights&&<label className="pub-wide-label">Rights note<input data-plain type="text" maxLength={500} value={note} placeholder="Source or licence" onChange={e=>setNote(e.target.value)}/></label>}
  {work.length>0&&<fieldset className="pub-optional"><legend>Optional tasks <small>(do not block publishing)</small></legend>{work.map(t=><label key={t.id}><input type="checkbox" checked={optional.includes(t.id)} onChange={e=>setOptional(e.target.checked?[...optional,t.id]:optional.filter(id=>id!==t.id))}/>{t.title}</label>)}</fieldset>}
  {past&&<p className="pub-note" role="alert">Choose a future time.</p>}
  {row.approval&&<p className="pub-note">Changing the time, links or rights needs a new approval.</p>}
  <div className="pub-actions">
   {!row.planCancelled&&row.at>0&&<Button type="button" variant="ghost" size="sm" className="pub-cancel" disabled={busy} onClick={async()=>{if(await askConfirm('Cancel this publication? The plan and its history are kept.','Cancel publication',true))onSave({planCancelled:true});}}><X size={14}/>Cancel publication</Button>}
   {row.planCancelled&&<Button type="button" variant="ghost" size="sm" disabled={busy} onClick={()=>onSave({planCancelled:null})}>Restore</Button>}
   <span/>
   <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Close</Button>
   <Button type="submit" size="sm" disabled={busy||!at||past}>{busy?'Saving…':'Save schedule'}</Button>
  </div>
 </form>;
}

/** The system-run last step of the task flow, one line per destination. */
export function AutoPublishSteps({content,version}:{content:string;version?:unknown}){
 const {data}=usePublishPlans(content,!!content,version);
 const rows=(data?.rows||[]).filter(r=>r.at&&r.autoPublish);
 if(!rows.length)return null;
 return <ol className="pub-steps" aria-label="Auto-publish">{rows.map(r=><li key={r.id} data-tone={r.tone}>
  <span className="pub-step-icon">{r.status==='published'?<Check size={15} aria-label="Published"/>:<Rocket size={15} aria-hidden="true"/>}</span>
  <span className="pub-step-main"><strong>Auto-publish · {r.channel}</strong><small>{planDate(r.at)}</small></span>
  <span className="pub-step-owner">System</span><StatusChip row={r}/>
 </li>)}</ol>;
}
