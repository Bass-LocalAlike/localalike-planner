'use client';
import {AlertCircle,Mail,ArrowUpRight,CheckCircle2} from 'lucide-react';
import {taskWorkflow} from '@/lib/studio/workflow';
import {taskLate} from '@/lib/studio/actions';
import {dateLabel,value,type Entry} from '@/lib/studio/model';
import type {StudioData} from './use-studio';
export default function WorkflowNotice({entry,data,detail=false,compactDetails=false,onView,onNotify}:{entry:Entry;data:StudioData;detail?:boolean;compactDetails?:boolean;onView?:(entry:Entry)=>void;onNotify?:(task:Entry,waiting?:Entry)=>void}){
 if(entry.source!=='Tracker')return null;const flow=taskWorkflow(data,entry),late=flow.label==='Previous task overdue',warning=late||flow.label==='Set workflow order'||flow.label==='Linked record unavailable';
 return <div className={'studio-workflow-notice '+(warning?'is-warning':'')}><span className="studio-workflow-label">{warning?<AlertCircle/>:<CheckCircle2/>}{flow.label}</span>{flow.conflicts.length>0&&<span className="studio-conflict-label"><AlertCircle/>Date conflict</span>}
 {detail&&<details className="studio-workflow-details" open={compactDetails?undefined:true}><summary className="site-native-chevron">Workflow details</summary><div><p>{flow.label==='Set workflow order'?'Set known workflow stages or a Sequence for every related task. Row order and task titles are not used.':flow.label==='Linked record unavailable'?'Check the saved related record type and ID, or your access to that record.':''}</p>{flow.previous.map(previous=><div className="studio-predecessor" key={previous.key}><strong>{previous.title}</strong><small>{value(data.tables.Tracker!,previous.record,'Assigned To')||'Unassigned'} · Due {dateLabel(previous.end)}{taskLate(data,previous.record)?' · Overdue':''}</small><div>{onView&&<button type="button" onClick={()=>onView(previous)}><ArrowUpRight/>View previous task</button>}{taskLate(data,previous.record)&&onNotify&&<button type="button" onClick={()=>onNotify(previous,entry)}><Mail/>Notify previous task owner</button>}</div></div>)}{flow.conflicts.map((c,i)=><p className="studio-conflict-detail" key={i}><AlertCircle/>Date conflict: “{c.next.title}” is scheduled {dateLabel(c.laterDate)}, before “{c.previous.title}” finishes on {dateLabel(c.earlierDate)}.</p>)}<small className="studio-workflow-help">Workflow notices do not block completion or change dates.</small></div></details>}
 </div>;
}
