'use client';
import {HoverCard} from 'radix-ui';
import {dateLabel,type Entry} from '@/lib/studio/model';
import {attention} from '@/lib/studio/actions';
import type {StudioData} from './use-studio';
import type {EditTarget} from './record-editor';
import RecordActions from './record-actions';
import WorkflowNotice from './workflow-notice';
import {contentReadiness} from '@/lib/studio/workflow';
import TaskProgress from './task-progress';
import ParticipantProgress from './participant-progress';
import MilestoneTags from './milestone-tags';
export default function CalendarRecord({entry,data,onOpen,onPerformance,onComplete,compact=false,hideParticipants=false}:{compact?:boolean;hideParticipants?:boolean;entry:Entry;data:StudioData;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void;onComplete:(entry:Entry)=>void}){
 const notice=attention(data,entry),readiness=contentReadiness(data,entry);
 return <HoverCard.Root openDelay={120} closeDelay={180}><HoverCard.Trigger asChild><button className={'studio-calendar-item category-'+entry.category.toLowerCase()+(notice.done?' is-completed':'')+(entry.source==='Planner'&&readiness.posted?' is-posted':readiness.ready?' is-ready-to-post':'')+((notice.overdueTasks>0||notice.ownLate)?' is-delayed':'')} onClick={()=>onOpen({source:entry.source,record:entry.record})}><span className="studio-calendar-title"><i className="studio-category-dot"/><strong>{entry.title}</strong></span><small>{compact&&entry.end!==entry.start?<>{dateLabel(entry.start)} – {dateLabel(entry.end)} · </>:null}{entry.record.id}{readiness.ready&&<b className="studio-ready-label"> · Ready to Post</b>}{notice.done&&<b className="studio-completed-text"> · {readiness.posted?'Posted':'Completed'}</b>}{(notice.overdueTasks>0||notice.ownLate)&&<b className="studio-overdue"> · Delayed</b>}</small><MilestoneTags dates={entry.end>entry.start} entry={entry.milestone?entry:{...entry,milestones:entry.milestones?.filter(m=>['Start Date','End Date'].includes(m.field))}}/>{!entry.milestone&&entry.source!=='Tracker'&&<div className="studio-card-progress"><TaskProgress data={data} entry={entry}/>{!hideParticipants&&<ParticipantProgress data={data} entry={entry}/>}</div>}<WorkflowNotice entry={entry} data={data}/></button></HoverCard.Trigger><HoverCard.Portal><HoverCard.Content sideOffset={6} collisionPadding={12} className={'studio-calendar-popover category-'+entry.category.toLowerCase()}><strong>{entry.title}</strong>{readiness.ready&&<b className="studio-ready-label">Ready to Post</b>}<WorkflowNotice entry={entry} data={data}/><MilestoneTags entry={entry} dates/><small>{dateLabel(entry.start)}{entry.end!==entry.start?" – "+dateLabel(entry.end):""}</small>{entry.source!=='Tracker'&&<TaskProgress data={data} entry={entry}/>} {notice.overdueTasks>0&&<b className="studio-hover-delayed">{notice.overdueTasks} delayed tasks</b>}<RecordActions entry={entry} data={data} onOpen={onOpen} onPerformance={onPerformance} onComplete={onComplete}/></HoverCard.Content></HoverCard.Portal></HoverCard.Root>;
}
