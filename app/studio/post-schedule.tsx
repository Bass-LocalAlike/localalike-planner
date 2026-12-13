'use client';
import {useState} from 'react';
import {CalendarClock} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {directDestination,type Destination} from '@/lib/studio/destinations';
import type {PublishingAccount,PublishingJob} from '@/lib/studio/publishing/model';
import {scheduleStatus} from './schedule-status';

type Job=Omit<PublishingJob,'lease'|'leaseUntil'>;
export type Selection={destination:Destination;time:number;job?:Job};
type Props={
 versions:Destination[];jobs:Job[];accounts:PublishingAccount[];date:string;revision?:number;
 available:boolean;canPublish:boolean;dirty:boolean;busy:boolean;save:(items:Selection[])=>void;
};
export default function PostSchedule(p:Props){
 const [day,setDay]=useState<string>(),[clock,setClock]=useState('');
 const [overrides,setOverrides]=useState<Record<string,string>>({});
 const [skip,setSkip]=useState<Record<string,boolean>>({});
 const date=day??p.date;
 const rows=p.versions.filter(directDestination).map(destination=>{
  const platform=destination.channel.toLowerCase() as 'facebook'|'instagram';
  const job=p.jobs.find(j=>j.status!=='cancelled'&&j.payload.platform===platform&&j.payload.pageId===destination.pageId);
  const reason=job&&job.status!=='ready'?'Locked':destination.liveUrl?'Posted':
   job&&job.payload.destinationId!==destination.id?'Review existing draft':
   !p.accounts.some(a=>a.pageId===destination.pageId&&a[platform])?'Check connection':
   p.revision===undefined||destination.approvedRevision!==p.revision?'Approve media and destination':'';
  const time=Date.parse(date+'T'+(overrides[destination.id]||clock)+'+07:00');
  const checked=!(skip[destination.id]??!!job?.payload.scheduledAt);
  return {destination,job,reason,time,checked};
 });
 if(!rows.length)return null;
 const selected=rows.filter(r=>!r.reason&&r.checked);
 const editable=p.canPublish&&p.available&&rows.some(r=>!r.reason);
 const invalid=selected.some(r=>!Number.isFinite(r.time)||r.time<=Date.now());
 return <section className="post-schedule" aria-label="Publishing schedule">
  <header><strong><CalendarClock size={17}/>Publishing schedule · Bangkok</strong>
   {editable&&<><label>Date<input type="date" value={date} onChange={e=>setDay(e.target.value)}/></label>
   <label>Time (Bangkok)<input type="time" value={clock} onChange={e=>setClock(e.target.value)}/></label>
   <Button type="button" disabled={p.busy||p.dirty||!selected.length||invalid} onClick={()=>p.save(selected)}>
    {selected.some(r=>r.job?.payload.scheduledAt)?'Update schedule':'Schedule post'} ({selected.length})
   </Button></>}
  </header>
  {rows.map(({destination:d,job,reason,checked})=>{
   const name=d.channel+' · '+d.account;
   const status=scheduleStatus(job?.status,job?.payload.scheduledAt,job?.checkpoint.publishedAt);
   const warning=/Overdue|Check publishing/.test(status);
   return <div key={d.id}>
    <label>{editable&&!reason&&<input type="checkbox" checked={checked} disabled={p.busy} onChange={e=>setSkip({...skip,[d.id]:!e.target.checked})}/>}{name}</label>
    <span role={warning?'alert':'status'}>{reason==='Posted'&&!job?'Posted':status}</span>
    {reason&&reason!=='Locked'&&reason!=='Posted'&&<small>{reason}</small>}
    {editable&&!reason&&checked&&<label>Override<input type="time" aria-label={'Override time for '+name} value={overrides[d.id]||''} onChange={e=>setOverrides({...overrides,[d.id]:e.target.value})}/></label>}
   </div>;
  })}
  {!p.available?<small>Scheduling unavailable</small>:!p.canPublish?<small>Publishing access required to schedule</small>:editable&&<small>
   {p.dirty?'Save changes before scheduling.':!selected.length?'Select a destination to change its schedule.':invalid?'Choose a future time for each selected destination.':'Only checked destinations will change.'}
  </small>}
 </section>;
}
