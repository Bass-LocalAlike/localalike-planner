'use client';
import {useEffect,useState,type ReactNode} from 'react';
import {RefreshCw,Check,Globe} from 'lucide-react';
import {value,type Dataset,type Entry} from '@/lib/studio/model';
import {bangkokTime,bangkokDay,calendarSignal,urgentWindow} from '@/lib/studio/content-plan';
import {contentReadiness} from '@/lib/studio/workflow';
import {RecordStatus,recordPresentation} from './record-status';

// Keep one source for calendar, list and permission-filtered workspace cards.
export function usePostCard(data:Dataset,entry:Entry,allDays=false){
 const status=recordPresentation(data,entry);
 const [now,setNow]=useState(Date.now);
 const alerts=entry.record.plan?.alerts;
 const posts=entry.record.plan?.posts??entry.record.unscheduledPosts;
 const daily=posts?.filter(p=>allDays||!p.at||bangkokDay(p.at)===entry.start).sort((a,b)=>a.at-b.at)||[];
 const tasks=entry.source==='Planner'?contentReadiness(data,entry):null;
 const signal=calendarSignal(tasks&&(!tasks.available||!tasks.ready)?daily.map(p=>({...p,ready:false,reason:'Production tasks incomplete'})):daily,now);
 const channels=entry.source==='Planner'?[...new Set(daily.length?daily.map(p=>p.channel):value(data.tables.Planner!,entry.record,'Platform').split(',').map(s=>s.split(/[:·]/).pop()!.trim()).filter(Boolean))]:[];
 useEffect(()=>{
  const at=[...(alerts||[]).map(a=>a.at),...(posts||[]).filter(p=>p.auto&&!p.posted).flatMap(p=>[p.at-urgentWindow,p.at])].filter(at=>at>now).sort((a,b)=>a-b)[0];
  if(!at)return;
  const timer=setTimeout(()=>setNow(Date.now()),Math.min(2147483000,Math.max(0,at-Date.now()+5)));
  return()=>clearTimeout(timer);
 },[alerts,posts,now]);
 const times=daily.length?daily:channels.map(channel=>({channel,at:0}));
 const copy=(title:ReactNode)=>entry.source==='Planner'?<span className="post-copy">{title}
  {times.length>0&&<span className="post-networks">{times.map(({channel,at},index)=>{
   const label=channel+(at?' · '+bangkokTime(at)+' Bangkok':'');
   return <span key={index} title={label} aria-label={label} role="img"><Network channel={channel}/>{at>0&&<time dateTime={new Date(at).toISOString()}>{allDays&&entry.record.plan&&entry.record.plan.dates.length>1?bangkokDay(at).slice(5).split('-').reverse().join('/')+' ':''}{bangkokTime(at)}</time>}</span>;
  })}</span>}
 </span>:title;
 const indicator=signal.tone?<span className={'auto-signal '+signal.tone} role="img" aria-label={'Auto-publish · '+signal.label} title={'Auto-publish · '+signal.label}><RefreshCw size={17}/>{signal.tone==='ready'?<Check size={9} strokeWidth={4}/>:signal.tone!=='pending'?<b>!</b>:null}</span>:<RecordStatus status={status}/>;
 return {indicator,copy,status,now,alerts,signal};
}

function Network({channel}:{channel:string}){
 if(/facebook|^fb$/i.test(channel))return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1a11 11 0 0 0-1.7 21.87v-7.7H7.5V12h2.8V9.6c0-2.75 1.64-4.3 4.16-4.3l2.5.22v2.69h-1.41c-1.37 0-1.8.85-1.8 1.72V12h3.08l-.49 3.17h-2.59v7.7A11 11 0 0 0 12 1"/></svg>;
 if(/instagram|^ig$/i.test(channel))return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5"/><circle cx="12" cy="12" r="4.5"/><circle cx="17.6" cy="6.5" r=".6"/></svg>;
 return <Globe size={14}/>;
}
