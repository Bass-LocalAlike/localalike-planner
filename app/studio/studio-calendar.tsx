'use client';
import {dateLabel,milestoneEntries,type Entry} from '@/lib/studio/model';
import {canMoveField} from '@/lib/studio/date-move';
import {weekSpans} from '@/lib/studio/calendar-layout';
import type {StudioData} from './use-studio';
import type {EditTarget} from './record-editor';
import CalendarRecord from './calendar-record';
type Props={days:string[];month:string;entries:Entry[];data:StudioData;sortedOn:(date:string)=>Entry[];expanded:string[];onExpand:(date:string)=>void;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void;onComplete:(entry:Entry)=>void;onDrag:(entry:Entry,date:string)=>void;onDrop:(date:string,before?:string)=>void;onReschedule?:(entry:Entry)=>void;participantHeaderKey?:string};
export default function StudioCalendar(props:Props){
 const {days,month,entries,data,sortedOn,expanded,onExpand,onDrag,onDrop,participantHeaderKey,onReschedule,...actions}=props;
 const canDrag=(entry:Entry)=>!!data.permissions[entry.source]?.edit&&(entry.dateMarker?entry.milestones?.some(m=>canMoveField(data.tables[entry.source],m.field)):canMoveField(data.tables[entry.source],entry.dateField||'Start Date')&&(entry.end===entry.start||canMoveField(data.tables[entry.source],'End Date')));
 const milestones=milestoneEntries(entries);
 const daily=(date:string)=>[...sortedOn(date).filter(e=>e.start===e.end&&!e.milestones?.length),...milestones.filter(e=>e.start===date)];
 const record=(entry:Entry,compact=false,duration?:{continued:boolean;narrow:boolean})=><CalendarRecord entry={entry} data={data} {...actions} compact={compact} duration={duration} onReschedule={canDrag(entry)?onReschedule:undefined} hideParticipants={!!participantHeaderKey&&(entry.key===participantHeaderKey||entry.key.startsWith(participantHeaderKey+':milestone:'))}/>;
 return <section className="panel studio-calendar studio-calendar-compact"><header>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=><span key={day}>{day}</span>)}</header><div className="studio-calendar-weeks">{Array.from({length:6},(_,index)=>{
  const week=days.slice(index*7,index*7+7),spans=weekSpans(entries,week),laneCount=Math.max(0,...spans.map(s=>s.lane+1)),laneHeights=Array.from({length:laneCount},()=>52),spanHeight=laneCount*56;
  return <section className="studio-calendar-week" key={week[0]}>
   <div className="studio-week-spans" style={{gridTemplateRows:laneHeights.map(h=>h+'px').join(' ')}}>{spans.map(({entry,start,end,lane})=><div className={'studio-week-span category-'+entry.category.toLowerCase()} key={entry.key} style={{gridColumn:`${start+1} / ${end+2}`,gridRow:lane+1}} draggable={canDrag(entry)} onDragStart={e=>{e.dataTransfer.setData('text/plain',entry.key);onDrag(entry,week[start]);}}>{record(entry,false,{continued:entry.start<week[0]&&index>0,narrow:end-start<4})}</div>)}</div>
   <div className="studio-week-days">{week.map(date=>{const items=daily(date),shown=expanded.includes(date)?items:items.slice(0,3);return <article key={date} className={date.slice(0,7)!==month?'outside':''} style={{paddingTop:36+spanHeight}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();onDrop(date);}}><time dateTime={date}>{Number(date.slice(8))}</time>{shown.map(entry=><div key={entry.key} draggable={canDrag(entry)} onDragStart={e=>{e.dataTransfer.setData('text/plain',entry.key);onDrag(entry,date);}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();e.stopPropagation();onDrop(date,entry.key);}}>{record(entry)}</div>)}{items.length>3&&<button className="studio-more" onClick={()=>onExpand(date)}>{expanded.includes(date)?'Show less':`+${items.length-3} more`}</button>}</article>;})}</div>
  </section>;
 })}</div><div className="studio-calendar-agenda">{days.map(date=>{const items=[...sortedOn(date).filter(entry=>entry.end>entry.start&&(entry.start===date||(date===days[0]&&entry.start<date))),...daily(date)];return items.length>0&&<section key={date}><h3>{dateLabel(date)}</h3>{items.map(entry=><div key={entry.key}>{record(entry,true)}</div>)}</section>;})}</div></section>;
}
