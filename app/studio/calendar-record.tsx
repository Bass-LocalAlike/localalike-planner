'use client';
import {useEffect,useState} from 'react';
import {contentReadiness} from '@/lib/studio/workflow';
import {bangkokTime,bangkokDay,calendarSignal,urgentWindow} from '@/lib/studio/content-plan';
import {RefreshCw,Check,Globe} from 'lucide-react';
import PostingMode from './posting-mode';
import CreatorIndicator from '@/app/ugc/creator-indicator';
import {RecordStatus,recordPresentation} from './record-status';
import {projectAccent,type StudioPreferences} from './view-preferences';
import {HoverCard} from 'radix-ui';
import {CalendarCheck,Flag,Plane,Ticket,ArrowRight,RotateCw,ClipboardCheck} from 'lucide-react';
import {dateLabel,value,type Dataset,type Entry} from '@/lib/studio/model';
import {attention,todayInBangkok} from '@/lib/studio/actions';
import type {StudioData} from './use-studio';
import type {EditTarget} from './record-editor';
import RecordActions from './record-actions';
import WorkflowNotice from './workflow-notice';
import TaskProgress from './task-progress';
import ParticipantProgress from './participant-progress';
import MilestoneTags from './milestone-tags';
export default function CalendarRecord({entry,data,onOpen,onPerformance,onComplete,compact=false,hideParticipants=false,duration,onReschedule,preferences,projectData=data}:{projectData?:Dataset;preferences?:StudioPreferences;compact?:boolean;hideParticipants?:boolean;duration?:{continued:boolean;continues?:boolean;narrow:boolean};entry:Entry;data:StudioData;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void;onComplete:(entry:Entry)=>void;onReschedule?:(entry:Entry)=>void}){
 const [hovered,setHovered]=useState(false);
 const duty=value(data.tables[entry.source]!,entry.record,'Responsibility');
 const notice=attention(data,entry);
 const status=recordPresentation(data,entry);
 const [now,setNow]=useState(Date.now);
 const alerts=entry.record.plan?.alerts;
 const posts=entry.record.plan?.posts??entry.record.unscheduledPosts;
 const daily=posts?.filter(p=>!p.at||bangkokDay(p.at)===entry.start).sort((a,b)=>a.at-b.at)||[];
 const tasks=entry.source==='Planner'?contentReadiness(data,entry):null;
 const signal=calendarSignal(tasks&&(!tasks.available||!tasks.ready)?daily.map(p=>({...p,ready:false,reason:'Production tasks incomplete'})):daily,now);
 const channels=entry.source==='Planner'?[...new Set(daily.length?daily.map(p=>p.channel):value(data.tables.Planner!,entry.record,'Platform').split(',').map(s=>s.split(/[:·]/).pop()!.trim()).filter(Boolean))]:[];
 useEffect(()=>{
  const at=[...(alerts||[]).map(a=>a.at),...(posts||[]).filter(p=>p.auto&&!p.posted).flatMap(p=>[p.at-urgentWindow,p.at])].filter(at=>at>now).sort((a,b)=>a-b)[0];
  if(!at)return;
  const timer=setTimeout(()=>setNow(Date.now()),Math.min(2147483000,Math.max(0,at-Date.now()+5)));
  return()=>clearTimeout(timer);
 },[alerts,posts,now]);
 const marker=entry.dateMarker,first=entry.milestones?.[0],Icon=first?.field==='Departure Date'?Plane:first?.field.includes('Deadline')?Ticket:first?.field==='End Date'?Flag:CalendarCheck;
 const title=<span className="studio-calendar-title"><i className="studio-category-dot"/>{duty==='followup'?<RotateCw size={12} aria-label="Follow-up"/>:duty==='review'?<ClipboardCheck size={12} aria-label="Review required"/>:null}{duration?.continued&&<ArrowRight className="studio-continues-icon" aria-label="Continues"/>}<strong>{!signal.tone&&alerts?.some(a=>a.at<=now&&new Date(a.at+25200000).toISOString().slice(0,10)===entry.start)&&<span className="studio-error" role="alert">⚠ Check post · </span>}{entry.title}</strong><CreatorIndicator entry={entry} data={data}/></span>;
 const times=daily.length?daily:channels.map(channel=>({channel,at:0}));
 const contentTitle=entry.source==='Planner'?<span className="post-copy">{title}
  {times.length>0&&<span className="post-networks">{times.map(({channel,at},index)=>{
   const label=channel+(at?' · '+bangkokTime(at)+' Bangkok':'');
   return <span key={index} title={label} aria-label={label} role="img"><Network channel={channel}/>{at>0&&<time dateTime={new Date(at).toISOString()}>{bangkokTime(at)}</time>}</span>;
  })}</span>}
 </span>:title;
 const progressBars=<div className="studio-card-progress"><TaskProgress data={data} entry={entry}/>{!hideParticipants&&<ParticipantProgress data={data} entry={entry}/>}</div>;
 return <HoverCard.Root onOpenChange={setHovered} openDelay={120} closeDelay={180}><HoverCard.Trigger asChild><button style={preferences?projectAccent(projectData,entry,preferences):undefined} className={'studio-calendar-item '+(duty==='followup'?'studio-duty-followup ':duty==='review'?'studio-duty-review ':'')+'category-'+entry.category.toLowerCase()+(duration?' studio-duration-card'+(duration.narrow?' is-narrow':''):'')+(marker?' studio-milestone-card':'')+(status.quiet?' studio-record-quiet':'')+' studio-record-item studio-state-'+status.tone+(status.label==='Overdue'?' studio-state-overdue':'')} onClick={()=>onOpen({source:entry.source,record:entry.record})}>
 {marker?<><span className="studio-milestone-header">{entry.milestones?.map(m=>{const I=m.field==='Departure Date'?Plane:m.field.includes('Deadline')?Ticket:m.field==='End Date'?Flag:CalendarCheck;return <span key={m.field}><I/>{m.label}</span>;})}</span><span className="studio-milestone-body">{title}<RecordStatus status={status}/><small>{entry.record.id} · {dateLabel(entry.start)}</small>{entry.start<todayInBangkok()&&entry.milestones?.some(m=>m.field.includes('Deadline')||m.field==='Departure Date')&&<small className="studio-milestone-notice">{first?.field==='Departure Date'?'Departure passed':first?.field==='Registration Deadline'?'Registration closed':'Booking closed'}</small>}{!entry.milestone&&entry.source!=='Tracker'&&progressBars}{notice.overdueTasks>0&&<small className="studio-overdue">{notice.overdueTasks} overdue tasks</small>}</span></>:duration?<>{title}{progressBars}<span className="studio-duration-meta"><RecordStatus status={status}/>{duration.continues&&<ArrowRight className="studio-continues-icon" aria-label="Continues into next week"/>}</span></>:<>{contentTitle}{entry.source==='Planner'?<span className="post-icons">
 {signal.tone?<span className={'auto-signal '+signal.tone} role="img" aria-label={'Auto-publish · '+signal.label} title={'Auto-publish · '+signal.label}><RefreshCw size={17}/>{signal.tone==='ready'?<Check size={9} strokeWidth={4}/>:signal.tone!=='pending'?<b>!</b>:null}</span>:<RecordStatus status={status}/>}
 </span>:<RecordStatus status={status}/>}{compact&&entry.end!==entry.start&&<small>{dateLabel(entry.start)} – {dateLabel(entry.end)}</small>}{entry.source!=='Tracker'&&progressBars}</>}

 </button></HoverCard.Trigger><HoverCard.Portal><HoverCard.Content sideOffset={6} collisionPadding={12} className={'studio-calendar-popover category-'+entry.category.toLowerCase()}><strong>{entry.title}</strong><div className="studio-hover-status"><RecordStatus status={status}/>{entry.source==='Planner'&&<PostingMode content={value(data.tables[entry.source]!,entry.record,'Original ID')||entry.record.id} enabled={hovered}/>}</div>{signal.tone&&<small>{signal.label}</small>}<WorkflowNotice entry={entry} data={data}/><MilestoneTags entry={entry} dates/><small>{dateLabel(entry.start)}{entry.end!==entry.start?' – '+dateLabel(entry.end):''}</small>{entry.source!=='Tracker'&&progressBars}{notice.overdueTasks>0&&<b className="studio-hover-delayed">{notice.overdueTasks} delayed tasks</b>}<RecordActions entry={entry} data={data} onOpen={onOpen} onPerformance={onPerformance} onComplete={onComplete}/>{onReschedule&&<button className="studio-reschedule" onClick={()=>onReschedule(entry)}><Icon/>Change date</button>}</HoverCard.Content></HoverCard.Portal></HoverCard.Root>;
}

function Network({channel}:{channel:string}){
 if(/facebook|^fb$/i.test(channel))return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1a11 11 0 0 0-1.7 21.87v-7.7H7.5V12h2.8V9.6c0-2.75 1.64-4.3 4.16-4.3l2.5.22v2.69h-1.41c-1.37 0-1.8.85-1.8 1.72V12h3.08l-.49 3.17h-2.59v7.7A11 11 0 0 0 12 1"/></svg>;
 if(/instagram|^ig$/i.test(channel))return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5"/><circle cx="12" cy="12" r="4.5"/><circle cx="17.6" cy="6.5" r=".6"/></svg>;
 return <Globe size={14}/>;
}
