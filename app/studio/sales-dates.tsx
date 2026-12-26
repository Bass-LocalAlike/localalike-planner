'use client';
import {useEffect,useState} from 'react';

type DateRow={slug:string;title:string;date:string;deadline:string;stage:string;decision:string};

export default function SalesDates({start,end}:{start:string;end:string}){
 const [rows,setRows]=useState<DateRow[]>([]),[trip,setTrip]=useState(''),[day,setDay]=useState(''),[error,setError]=useState(false);
 useEffect(()=>{
   const c=new AbortController();
   fetch('/api/studio/departures',{signal:c.signal}).then(async r=>{
     if(r.status===403)return;
     if(!r.ok)throw Error();
     const result:DateRow[]=await r.json();
     const params=new URLSearchParams(location.search);
     const chosen=result.find(x=>x.slug===params.get('tour')&&x.date===params.get('departure'));
     if(chosen){setTrip(chosen.slug);setDay(chosen.date)}
     setRows(result);
   }).catch(()=>{if(!c.signal.aborted)setError(true)});
   return ()=>c.abort();
 },[]);
 if(error)return <small role="status">Sales dates unavailable. Refresh to retry.</small>;
 if(!rows.length)return null;
 const dates=rows.filter(r=>!trip||trip===r.slug);
 const events=dates.filter(r=>!day||day===r.date).flatMap(r=>[
   {r,label:'Booking deadline',when:r.deadline},{r,label:'Departure',when:r.date}
 ]).filter(e=>e.when&&(day||e.when>=start&&e.when<=end)).sort((a,b)=>a.when.localeCompare(b.when));
 return <details className="my-2 rounded-lg border p-2 text-sm" open={new URLSearchParams(location.search).has('departures')}>
   <summary className="cursor-pointer">Join tour dates · {events.length} events</summary>
   <div className="my-2 flex flex-wrap gap-2">
    <select aria-label="Trip" className="max-w-full rounded border bg-background p-1" value={trip} onChange={e=>{setTrip(e.target.value);setDay('')}}>
     <option value="">All trips</option>{Array.from(new Map(rows.map(r=>[r.slug,r.title])),([k,v])=><option key={k} value={k}>{v}</option>)}
    </select>
    <select aria-label="Departure date" className="rounded border bg-background p-1" value={day} onChange={e=>setDay(e.target.value)}>
     <option value="">Calendar range</option>{Array.from(new Set(dates.map(r=>r.date)),d=><option key={d}>{d}</option>)}
    </select>
   </div>
   {events.map(({r,label,when})=><p key={r.slug+r.date+label}><strong>{when} · {label}</strong> · {r.title} · {r.stage}{r.decision!=='open'?' · '+r.decision:''}</p>)}
   {!events.length&&<p>No dates in this range.</p>}
 </details>
}
