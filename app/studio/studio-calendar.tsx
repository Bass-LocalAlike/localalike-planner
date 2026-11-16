'use client';
import {useEffect,useState} from 'react';
import {terminal,todayInBangkok} from '@/lib/studio/actions';
import type {StudioPreferences} from './view-preferences';
import {dateLabel,milestoneEntries,type Dataset,type Entry} from '@/lib/studio/model';
import {canMoveField} from '@/lib/studio/date-move';
import {weekSpans} from '@/lib/studio/calendar-layout';
import type {StudioData} from './use-studio';
import type {EditTarget} from './record-editor';
import CalendarRecord from './calendar-record';
type Props={mode?:'Month'|'Week'|'Timeline';projectData?:Dataset;preferences:StudioPreferences;days:string[];month:string;entries:Entry[];data:StudioData;sortedOn:(date:string)=>Entry[];expanded:string[];onExpand:(date:string)=>void;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void;onComplete:(entry:Entry)=>void;onDrag:(entry:Entry,date:string)=>void;onDrop:(date:string,before?:string)=>void;onReschedule?:(entry:Entry)=>void;participantHeaderKey?:string};
export default function StudioCalendar(props:Props){
 const {days,month,entries,data,sortedOn,expanded,onExpand,onDrag,onDrop,participantHeaderKey,onReschedule,preferences,mode='Month',...actions}=props;
 const [today,setToday]=useState(todayInBangkok);
 useEffect(()=>{const timer=window.setInterval(()=>setToday(todayInBangkok()),30000);return ()=>window.clearInterval(timer);},[]);
 const [short,setShort]=useState(false);
 const [expandedWeeks,setExpandedWeeks]=useState<string[]>([]);
 useEffect(()=>{
  const query=window.matchMedia('(max-height: 850px), (max-width: 1150px)');
  const update=()=>setShort(query.matches);
  update();query.addEventListener('change',update);
  return ()=>query.removeEventListener('change',update);
 },[]);
 const limit=preferences.density==='Expanded'?Infinity:preferences.density==='Compact'?(short?1:2):(mode==='Week'?(short?5:6):(short?3:4));
 const canDrag=(entry:Entry)=>!!data.permissions[entry.source]?.edit&&(entry.dateMarker?entry.milestones?.some(m=>canMoveField(data.tables[entry.source],m.field)):canMoveField(data.tables[entry.source],entry.dateField||'Start Date')&&(entry.end===entry.start||canMoveField(data.tables[entry.source],'End Date')));
 const milestones=milestoneEntries(entries);
 const daily=(date:string)=>[...sortedOn(date).filter(e=>mode!=='Timeline'&&e.start===e.end&&!e.milestones?.length),...milestones.filter(e=>e.start===date)].sort((a,b)=>Number(terminal(data,a.status,a.source))-Number(terminal(data,b.status,b.source)));
 const record=(entry:Entry,compact=false,duration?:{continued:boolean;continues?:boolean;narrow:boolean})=><CalendarRecord entry={entry} data={data} {...actions} compact={compact} preferences={preferences} duration={duration} onReschedule={canDrag(entry)?onReschedule:undefined} hideParticipants={!!participantHeaderKey&&(entry.key===participantHeaderKey||entry.key.startsWith(participantHeaderKey+':milestone:'))}/>;
 return <section className={'panel studio-calendar studio-calendar-compact studio-calendar-mode-'+mode.toLowerCase()}><header>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=><span key={day}>{day}</span>)}</header><div className="studio-calendar-weeks">{Array.from({length:days.length/7},(_,index)=>{
  const week=days.slice(index*7,index*7+7),spans=weekSpans(entries,week),laneCount=Math.max(0,...spans.map(s=>s.lane+1));
  const weekKey=week[0],weekOpen=expandedWeeks.includes(weekKey);
  const visibleLanes=weekOpen?laneCount:Math.min(laneCount,limit);
  const hiddenSpans=spans.filter(span=>span.lane>=visibleLanes).length;
  const laneHeights=Array.from({length:visibleLanes},()=>36),spanHeight=visibleLanes*38+(hiddenSpans||weekOpen?28:0);
  return <section className="studio-calendar-week" key={week[0]}>
   <div className="studio-week-spans" style={{gridTemplateRows:laneHeights.map(h=>h+'px').join(' ')}}>{spans.filter(span=>span.lane<visibleLanes).map(({entry,start,end,lane})=><div className={'studio-week-span category-'+entry.category.toLowerCase()} key={entry.key} style={{gridColumn:`${start+1} / ${end+2}`,gridRow:lane+1}} draggable={canDrag(entry)} onDragStart={e=>{e.dataTransfer.setData('text/plain',entry.key);onDrag(entry,week[start]);}}>{record(entry,false,{continued:entry.start<week[0],continues:entry.end>week[6],narrow:end-start<4})}</div>)}{(hiddenSpans>0||weekOpen)&&<button type="button" className="studio-more studio-more-timelines" style={{gridRow:visibleLanes+1}} aria-expanded={weekOpen} onClick={()=>setExpandedWeeks(current=>weekOpen?current.filter(key=>key!==weekKey):[...current,weekKey])}>{weekOpen?'Fewer timelines':`+${hiddenSpans} more timelines`}</button>}</div>
   <div className="studio-week-days">{week.map(date=>{const items=daily(date),shown=expanded.includes(date)?items:items.slice(0,limit);return <article key={date} className={[date.slice(0,7)!==month?'outside':'',date===today?'studio-today':''].join(' ')} style={{paddingTop:36+spanHeight}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();onDrop(date);}}><time dateTime={date} aria-current={date===today?'date':undefined}>{Number(date.slice(8))}</time>{shown.map(entry=><div key={entry.key} draggable={canDrag(entry)} onDragStart={e=>{e.dataTransfer.setData('text/plain',entry.key);onDrag(entry,date);}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();e.stopPropagation();onDrop(date,entry.key);}}>{record(entry)}</div>)}{items.length>limit&&<button className="studio-more" aria-expanded={expanded.includes(date)} onClick={()=>onExpand(date)}>{expanded.includes(date)?'Show less':`+${items.length-limit} more`}</button>}</article>;})}</div>
  </section>;
 })}</div><div className="studio-calendar-agenda">{days.map(date=>{const items=[...sortedOn(date).filter(entry=>entry.end>entry.start&&(entry.start===date||(date===days[0]&&entry.start<date))),...daily(date)];return (items.length>0||date===today)&&<section key={date} className={date===today?'studio-today':undefined}><h3 aria-current={date===today?'date':undefined}>{dateLabel(date)}{date===today&&<span className="studio-today-label">Today</span>}</h3>{(expanded.includes(date)?items:items.slice(0,limit)).map(entry=><div key={entry.key}>{record(entry,true)}</div>)}{items.length>limit&&<button type="button" className="studio-more" aria-expanded={expanded.includes(date)} onClick={()=>onExpand(date)}>{expanded.includes(date)?'Show less':`+${items.length-limit} more`}</button>}</section>;})}</div></section>;
}
