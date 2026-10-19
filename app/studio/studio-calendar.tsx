'use client';
import {dateLabel,type Entry} from '@/lib/studio/model';
import {weekSpans} from '@/lib/studio/calendar-layout';
import type {StudioData} from './use-studio';
import type {EditTarget} from './record-editor';
import CalendarRecord from './calendar-record';
type Props={days:string[];month:string;entries:Entry[];data:StudioData;sortedOn:(date:string)=>Entry[];expanded:string[];onExpand:(date:string)=>void;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void;onComplete:(entry:Entry)=>void;onDrag:(entry:Entry,date:string)=>void;onDrop:(date:string,before?:string)=>void};
export default function StudioCalendar(props:Props){
 const {days,month,entries,data,sortedOn,expanded,onExpand,onDrag,onDrop,...actions}=props;
 const record=(entry:Entry,compact=false)=><CalendarRecord entry={entry} data={data} {...actions} compact={compact}/>;
 return <section className="panel studio-calendar studio-calendar-compact"><header>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=><span key={day}>{day}</span>)}</header><div className="studio-calendar-weeks">{Array.from({length:6},(_,index)=>{
  const week=days.slice(index*7,index*7+7),spans=weekSpans(entries,week),laneCount=Math.max(0,...spans.map(s=>s.lane+1));
  return <section className="studio-calendar-week" key={week[0]}>
   <div className="studio-week-spans" style={{gridTemplateRows:`repeat(${laneCount},28px)`}}>{spans.map(({entry,start,end,lane})=><div className={'studio-week-span category-'+entry.category.toLowerCase()} key={entry.key} style={{gridColumn:`${start+1} / ${end+2}`,gridRow:lane+1}} draggable={!!data.permissions[entry.source]?.edit} onDragStart={()=>onDrag(entry,entry.start)}>{record(entry)}</div>)}</div>
   <div className="studio-week-days">{week.map(date=>{const items=sortedOn(date).filter(entry=>entry.start===entry.end),shown=expanded.includes(date)?items:items.slice(0,3);return <article key={date} className={date.slice(0,7)!==month?'outside':''} style={{paddingTop:36+laneCount*30}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();onDrop(date);}}><time dateTime={date}>{Number(date.slice(8))}</time>{shown.map(entry=><div key={entry.key} draggable={!!data.permissions[entry.source]?.edit} onDragStart={()=>onDrag(entry,date)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();e.stopPropagation();onDrop(date,entry.key);}}>{record(entry)}</div>)}{items.length>3&&<button className="studio-more" onClick={()=>onExpand(date)}>{expanded.includes(date)?'Show less':`+${items.length-3} more`}</button>}</article>;})}</div>
  </section>;
 })}</div><div className="studio-calendar-agenda">{days.map(date=>{const items=sortedOn(date).filter(entry=>entry.start===date||(date===days[0]&&entry.start<date));return items.length>0&&<section key={date}><h3>{dateLabel(date)}</h3>{items.map(entry=><div key={entry.key}>{record(entry,true)}</div>)}</section>;})}</div></section>;
}
