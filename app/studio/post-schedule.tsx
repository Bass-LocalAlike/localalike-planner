'use client';
import {DateInput} from '@/components/ui/date-input';
import {useState} from 'react';
import {CalendarClock} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {directDestination,type Destination} from '@/lib/studio/destinations';
import type {PublishingAccount,PublishingJob} from '@/lib/studio/publishing/model';
import {bangkokTime,scheduleStatus} from './schedule-status';

type Job=Omit<PublishingJob,'lease'|'leaseUntil'>;
export type Selection={destination:Destination;time:number;job?:Job};
type Props={
 current:string;versions:Destination[];jobs:Job[];accounts:PublishingAccount[];date:string;revision?:number;
 available:boolean;canPublish:boolean;dirty:boolean;busy:boolean;save:(items:Selection[])=>void;
 /** Destinations whose final approval (Approve & schedule) still covers the saved package. */
 approved?:Record<string,unknown>;
};
export default function PostSchedule(p:Props){
 const [day,setDay]=useState<string>(),[clock,setClock]=useState<string>();
 const [shared,setShared]=useState(false);
 const rows=p.versions.filter(directDestination).map(destination=>{
  const platform=destination.channel.toLowerCase() as 'facebook'|'instagram';
  const job=p.jobs.find(j=>j.status!=='cancelled'&&j.payload.platform===platform&&(j.payload.destinationId?j.payload.destinationId===destination.id:j.payload.pageId===destination.pageId));
  const reason=job&&job.status!=='ready'?'Locked':destination.liveUrl?'Posted':
   job&&job.payload.destinationId!==destination.id?'Review existing draft':
   !p.accounts.some(a=>a.pageId===destination.pageId&&a[platform])?'Check connection':
   !p.approved?.[destination.id]&&(p.revision===undefined||destination.approvedRevision!==p.revision)?'Approve media and destination':'';
  return {destination,job,reason};
 });
 const row=rows.find(r=>r.destination.id===p.current);
 if(!row){
  const planned=p.jobs.find(j=>j.status==='ready'&&j.payload.destinationId===p.current)?.payload.scheduledAt??p.versions.find(v=>v.id===p.current)?.plannedAt;
  return planned?<p>Manual · {bangkokTime(planned)} · {p.dirty?'Save to turn off auto-publishing':'Auto-publishing off'}</p>:null;
 }
 const {job,reason}=row;
 const saved=job?.payload.scheduledAt;
 const planned=saved??row.destination.plannedAt;
 const local=planned?new Date(planned+7*3600000).toISOString():'';
 const date=day??(local.slice(0,10)||p.date);
 const hour=clock??local.slice(11,16);
 const time=Date.parse(date+'T'+hour+'+07:00');
 const others=rows.filter(r=>r!==row&&!r.reason);
 const selected=(shared?[row,...others]:[row]).filter(r=>r.job?.payload.scheduledAt!==time);
 const editable=p.canPublish&&p.available&&!reason;
 const invalid=!Number.isFinite(time)||time<=Date.now();
 const status=reason==='Posted'&&!job?'Posted':scheduleStatus(job?.status,saved,job?.checkpoint.publishedAt);
 return <section className="post-schedule" aria-label={'Schedule for '+row.destination.channel}>
  <header><strong role={/Overdue|Check publishing/.test(status)?'alert':'status'}><CalendarClock size={17}/>{status}</strong>
   {editable&&<>
    <label>Date<DateInput type="date" value={date} onChange={e=>setDay(e.target.value)}/></label>
    <label>Bangkok<input aria-label="Time (Bangkok)" type="time" value={hour} onChange={e=>setClock(e.target.value)}/></label>
    <Button type="button" size="sm" disabled={p.busy||p.dirty||!selected.length||invalid} onClick={()=>p.save(selected.map(r=>({...r,time})))}>
     {saved?'Update schedule':'Schedule post'}
    </Button>
   </>}
  </header>
  {editable&&others.length>0&&<label className="schedule-share"><input type="checkbox" checked={shared} onChange={e=>setShared(e.target.checked)}/>Also apply to {others.map(r=>r.destination.channel+' · '+r.destination.account).join(', ')}</label>}
  {reason&&reason!=='Locked'&&reason!=='Posted'?<small>{reason}</small>:editable?(p.dirty?<small>Save changes first</small>:invalid&&hour&&time!==saved?<small>Choose a future time</small>:null):!p.available&&!reason?<small>Scheduling unavailable</small>:null}
 </section>;
}
