'use client';
import type {ReactNode} from 'react';
import type {Entry} from '@/lib/studio/model';
import {weekSpans} from '@/lib/studio/calendar-layout';
type Span=ReturnType<typeof weekSpans<Entry>>[number];
/** The same seven-day lanes for initially visible and expanded duration records. */
export default function CalendarTimelineBars({spans,week,record,canDrag,onDrag}:{spans:Span[];week:string[];record:(entry:Entry,compact:boolean,duration:{continued:boolean;continues:boolean;narrow:boolean})=>ReactNode;canDrag:(entry:Entry)=>boolean|undefined;onDrag:(entry:Entry,date:string)=>void}){
 const lanes=Math.max(0,...spans.map(span=>span.lane+1));
 return <div className="studio-calendar-timeline-bars" style={{gridTemplateRows:lanes?`repeat(${lanes},var(--studio-timeline-lane-height,22px))`:'none'}}>{spans.map(({entry,start,end,lane})=><div className={'studio-week-span category-'+entry.category.toLowerCase()} key={entry.key} style={{gridColumn:`${start+1} / ${end+2}`,gridRow:lane+1}} draggable={canDrag(entry)} onDragStart={event=>{event.dataTransfer.setData('text/plain',entry.key);onDrag(entry,week[start]);}}>{record(entry,false,{continued:entry.start<week[0],continues:entry.end>week[6],narrow:end-start<4})}</div>)}</div>;
}
