'use client';
import {useEffect,useState} from 'react';
import {todayInBangkok} from '@/lib/studio/actions';
import type {StudioPreferences} from './view-preferences';
import {dateLabel,milestoneEntries,value,type Dataset,type Entry} from '@/lib/studio/model';
import {canMoveField} from '@/lib/studio/date-move';
import {calendarSections,monthVisibleRows,weekSpans} from '@/lib/studio/calendar-layout';
import type {StudioData} from './use-studio';
import type {EditTarget} from './record-editor';
import CalendarRecord from './calendar-record';
import CalendarOverflow from './calendar-overflow';
import CalendarWeek from './calendar-week';
import {isArchivedPresentation,recordPresentation} from './record-status';
type Props={mode?:'Month'|'Week'|'Timeline';projectData?:Dataset;preferences:StudioPreferences;days:string[];month:string;entries:Entry[];data:StudioData;sortedOn:(date:string)=>Entry[];expanded:string[];onExpand:(date:string)=>void;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void;onComplete:(entry:Entry)=>void;onDrag:(entry:Entry,date:string)=>void;onDrop:(date:string,before?:string)=>void;onReschedule?:(entry:Entry)=>void;canReschedule?:(entry:Entry)=>boolean|undefined;participantHeaderKey?:string};
export default function StudioCalendar(props:Props){
 const {days,month,entries,data,sortedOn,onDrag,onDrop,participantHeaderKey,onReschedule,canReschedule,preferences,mode='Month',...actions}=props;
 const [today,setToday]=useState(todayInBangkok);
 useEffect(()=>{const timer=window.setInterval(()=>setToday(todayInBangkok()),30000);return ()=>window.clearInterval(timer);},[]);
 const [short,setShort]=useState(false);
 const finished=(entry:Entry)=>isArchivedPresentation(recordPresentation(data,entry));
 const {active:activeEntries}=calendarSections(entries,finished);
 useEffect(()=>{
  const query=window.matchMedia('(max-height: 850px), (max-width: 1150px)');
  const update=()=>setShort(query.matches);
  update();query.addEventListener('change',update);
  return ()=>query.removeEventListener('change',update);
 },[]);
 const limit=preferences.density==='Expanded'?Infinity:mode==='Week'?(preferences.density==='Compact'?3:5):(short?1:2);
 const canDrag=(entry:Entry)=>canReschedule?.(entry)??(!value(data.tables[entry.source]!,entry.record,'Work key').startsWith('work.task:')&&!!data.permissions[entry.source]?.edit&&(entry.dateMarker?entry.milestones?.some(m=>canMoveField(data.tables[entry.source],m.field)):canMoveField(data.tables[entry.source],entry.dateField||'Start Date')&&(entry.end===entry.start||canMoveField(data.tables[entry.source],'End Date'))));
 const milestones=milestoneEntries(entries);
 const daily=(date:string)=>[...sortedOn(date).filter(e=>mode!=='Timeline'&&e.start===e.end&&!e.milestones?.length),...milestones.filter(e=>e.start===date)].sort((a,b)=>Number(finished(a))-Number(finished(b)));
 const weeks=Array.from({length:days.length/7},(_,index)=>days.slice(index*7,index*7+7));
 const activeCounts=weeks.map(week=>Math.max(0,...week.map(date=>calendarSections(daily(date),finished).active.length)));
 const monthRows=monthVisibleRows(activeCounts,short||preferences.density==='Compact');
 const record=(entry:Entry,compact=false,duration?:{continued:boolean;continues?:boolean;narrow:boolean})=><CalendarRecord entry={entry} data={data} {...actions} compact={compact} preferences={preferences} duration={duration} onReschedule={canDrag(entry)?onReschedule:undefined} hideParticipants={!!participantHeaderKey&&(entry.key===participantHeaderKey||entry.key.startsWith(participantHeaderKey+':milestone:'))}/>;
 return <section className={'panel studio-calendar studio-calendar-compact studio-calendar-mode-'+mode.toLowerCase()}><header>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=><span key={day}>{day}</span>)}</header><div className="studio-calendar-weeks">{weeks.map((week,index)=>{
  const spans=weekSpans(activeEntries,week);
  const weekLimit=mode==='Month'&&preferences.density!=='Expanded'?monthRows[index]:limit;
  const finishedSpans=entries.filter(e=>finished(e)&&e.start&&e.end>e.start&&e.start<=week[6]&&e.end>=week[0]);
  const laneLimit=preferences.density==='Expanded'?Infinity:mode==='Week'?3:1;
  const visibleLanes=Math.min(Math.max(0,...spans.map(s=>s.lane+1)),laneLimit);
  const hiddenSpans=spans.filter(span=>span.lane>=visibleLanes).map(s=>s.entry);
  const extras=hiddenSpans.length>0||finishedSpans.length>0;
  const spanHeight=visibleLanes*24+(extras?18:0);

  return <CalendarWeek initialHeight={spanHeight} className={'studio-calendar-week'+(activeCounts[index]===0?' is-quiet-week':' is-active-week')} key={week[0]}>
   <div className="studio-week-spans" style={{gridTemplateRows:visibleLanes?`repeat(${visibleLanes}, 22px)`:'none'}}>{spans.filter(span=>span.lane<visibleLanes).map(({entry,start,end,lane})=><div className={'studio-week-span category-'+entry.category.toLowerCase()} key={entry.key} style={{gridColumn:`${start+1} / ${end+2}`,gridRow:lane+1}} draggable={canDrag(entry)} onDragStart={e=>{e.dataTransfer.setData('text/plain',entry.key);onDrag(entry,week[start]);}}>{record(entry,false,{continued:entry.start<week[0],continues:entry.end>week[6],narrow:end-start<4})}</div>)}{extras&&<div className="studio-week-overflow" style={{gridRow:visibleLanes+1}}><CalendarOverflow items={hiddenSpans} label={`+${hiddenSpans.length} timelines`} context={dateLabel(week[0])+' – '+dateLabel(week[6])} record={e=>record(e,true)}/><CalendarOverflow items={finishedSpans} label={`Finished timelines · ${finishedSpans.length}`} context={dateLabel(week[0])+' – '+dateLabel(week[6])} finished record={e=>record(e,true)}/></div>}</div>
   <div className="studio-week-days">{week.map(date=>{const {active,finished:done}=calendarSections(daily(date),finished),shown=active.slice(0,weekLimit),remaining=active.slice(weekLimit);return <article key={date} className={[date.slice(0,7)!==month?'outside':'',date===today?'studio-today':''].join(' ')} style={{paddingTop:'calc(28px + var(--studio-span-height))'}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();onDrop(date);}}><time dateTime={date} aria-current={date===today?'date':undefined}>{Number(date.slice(8))}</time>{shown.map(entry=><div key={entry.key} draggable={canDrag(entry)} onDragStart={e=>{e.dataTransfer.setData('text/plain',entry.key);onDrag(entry,date);}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();e.stopPropagation();onDrop(date,entry.key);}}>{record(entry)}</div>)}<div className="studio-day-overflow"><CalendarOverflow items={remaining} label={`+${remaining.length} active`} context={dateLabel(date)} record={e=>record(e,true)}/><CalendarOverflow items={done} label={`Finished · ${done.length}`} context={dateLabel(date)} record={e=>record(e,true)} finished/></div></article>;})}</div>
  </CalendarWeek>;
 })}</div><div className="studio-calendar-agenda">{days.map(date=>{const items=[...sortedOn(date).filter(entry=>entry.end>entry.start&&(entry.start===date||(date===days[0]&&entry.start<date))),...daily(date)],{active,finished:done}=calendarSections(items,finished);return (items.length>0||date===today)&&<section key={date} className={date===today?'studio-today':undefined}><h3 aria-current={date===today?'date':undefined}>{dateLabel(date)}{date===today&&<span className="studio-today-label">Today</span>}</h3>{active.slice(0,limit).map(entry=><div key={entry.key}>{record(entry,true)}</div>)}<CalendarOverflow items={active.slice(limit)} label={`+${Math.max(0,active.length-limit)} active`} context={dateLabel(date)} record={e=>record(e,true)}/><CalendarOverflow items={done} label={`Finished · ${done.length}`} context={dateLabel(date)} record={e=>record(e,true)} finished/></section>;})}</div></section>;
}
