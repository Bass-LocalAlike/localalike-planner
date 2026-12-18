'use client';
import {useEffect,useState} from 'react';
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
 useEffect(()=>{
  const at=alerts?.map(a=>a.at).filter(at=>at>now).sort((a,b)=>a-b)[0];
  if(!at)return;
  const timer=setTimeout(()=>setNow(Date.now()),Math.min(2147483000,Math.max(0,at-Date.now()+5)));
  return()=>clearTimeout(timer);
 },[alerts,now]);
 const marker=entry.dateMarker,first=entry.milestones?.[0],Icon=first?.field==='Departure Date'?Plane:first?.field.includes('Deadline')?Ticket:first?.field==='End Date'?Flag:CalendarCheck;
 const title=<span className="studio-calendar-title"><i className="studio-category-dot"/>{duty==='followup'?<RotateCw size={12} aria-label="Follow-up"/>:duty==='review'?<ClipboardCheck size={12} aria-label="Review required"/>:null}{duration?.continued&&<ArrowRight className="studio-continues-icon" aria-label="Continues"/>}<strong>{alerts?.some(a=>a.at<=now&&new Date(a.at+25200000).toISOString().slice(0,10)===entry.start)&&<span className="studio-error" role="alert">⚠ Check post · </span>}{entry.title}</strong><CreatorIndicator entry={entry} data={data}/></span>;
 const progressBars=<div className="studio-card-progress"><TaskProgress data={data} entry={entry}/>{!hideParticipants&&<ParticipantProgress data={data} entry={entry}/>}</div>;
 return <HoverCard.Root onOpenChange={setHovered} openDelay={120} closeDelay={180}><HoverCard.Trigger asChild><button style={preferences?projectAccent(projectData,entry,preferences):undefined} className={'studio-calendar-item '+(duty==='followup'?'studio-duty-followup ':duty==='review'?'studio-duty-review ':'')+'category-'+entry.category.toLowerCase()+(duration?' studio-duration-card'+(duration.narrow?' is-narrow':''):'')+(marker?' studio-milestone-card':'')+(status.quiet?' studio-record-quiet':'')+' studio-record-item studio-state-'+status.tone+(status.label==='Overdue'?' studio-state-overdue':'')} onClick={()=>onOpen({source:entry.source,record:entry.record})}>
 {marker?<><span className="studio-milestone-header">{entry.milestones?.map(m=>{const I=m.field==='Departure Date'?Plane:m.field.includes('Deadline')?Ticket:m.field==='End Date'?Flag:CalendarCheck;return <span key={m.field}><I/>{m.label}</span>;})}</span><span className="studio-milestone-body">{title}<RecordStatus status={status}/><small>{entry.record.id} · {dateLabel(entry.start)}</small>{entry.start<todayInBangkok()&&entry.milestones?.some(m=>m.field.includes('Deadline')||m.field==='Departure Date')&&<small className="studio-milestone-notice">{first?.field==='Departure Date'?'Departure passed':first?.field==='Registration Deadline'?'Registration closed':'Booking closed'}</small>}{!entry.milestone&&entry.source!=='Tracker'&&progressBars}{notice.overdueTasks>0&&<small className="studio-overdue">{notice.overdueTasks} overdue tasks</small>}</span></>:duration?<>{title}{progressBars}<span className="studio-duration-meta"><RecordStatus status={status}/>{duration.continues&&<ArrowRight className="studio-continues-icon" aria-label="Continues into next week"/>}</span></>:<>{title}<RecordStatus status={status}/>{compact&&entry.end!==entry.start&&<small>{dateLabel(entry.start)} – {dateLabel(entry.end)}</small>}{entry.source!=='Tracker'&&progressBars}</>}

 </button></HoverCard.Trigger><HoverCard.Portal><HoverCard.Content sideOffset={6} collisionPadding={12} className={'studio-calendar-popover category-'+entry.category.toLowerCase()}><strong>{entry.title}</strong><div className="studio-hover-status"><RecordStatus status={status}/>{entry.source==='Planner'&&<PostingMode content={value(data.tables[entry.source]!,entry.record,'Original ID')||entry.record.id} enabled={hovered}/>}</div><WorkflowNotice entry={entry} data={data}/><MilestoneTags entry={entry} dates/><small>{dateLabel(entry.start)}{entry.end!==entry.start?' – '+dateLabel(entry.end):''}</small>{entry.source!=='Tracker'&&progressBars}{notice.overdueTasks>0&&<b className="studio-hover-delayed">{notice.overdueTasks} delayed tasks</b>}<RecordActions entry={entry} data={data} onOpen={onOpen} onPerformance={onPerformance} onComplete={onComplete}/>{onReschedule&&<button className="studio-reschedule" onClick={()=>onReschedule(entry)}><Icon/>Change date</button>}</HoverCard.Content></HoverCard.Portal></HoverCard.Root>;
}
