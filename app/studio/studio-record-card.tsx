
'use client';
import {AlertCircle} from 'lucide-react';
import {dateLabel,value,progress,type Entry} from '@/lib/studio/model';
import {attention} from '@/lib/studio/actions';
import {contentReadiness} from '@/lib/studio/workflow';
import type {StudioData} from './use-studio';
import type {EditTarget} from './record-editor';
import {defaultPreferences,projectAccent,type StudioPreferences} from './view-preferences';
import {RecordStatus,recordPresentation} from './record-status';
import TaskProgress from './task-progress';
import ParticipantProgress from './participant-progress';
import MilestoneTags from './milestone-tags';
import WorkflowNotice from './workflow-notice';
import RecordActions from './record-actions';
export default function RecordCard({entry,data,onOpen,onPerformance,onComplete,onReschedule,hideParticipants=false,preferences=defaultPreferences,projectData=data}:{onReschedule?:(entry:Entry)=>void;projectData?:StudioData;preferences?:StudioPreferences;hideParticipants?:boolean;entry:Entry;data:StudioData;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void;onComplete:(entry:Entry)=>void}){
 const table=data.tables[entry.source]!,get=(name:string)=>value(table,entry.record,name),tasks=entry.source==='Tracker'?null:entry.source==='Planner'?contentReadiness(data,entry):progress(data,entry),notice=attention(data,entry);
 const status=recordPresentation(data,entry);
 const metadata=entry.source==='Planner'?['Project','Platform','Content Type']:entry.source==='Project'?['Project Type','Owner']:entry.source==='Exhibition'?['Event Type','Organizer','Venue / Location']:['Workflow Stage','Assigned To'];
 return <article className={'studio-list-row studio-record-item category-'+entry.category.toLowerCase()+(status.quiet?' studio-record-quiet':'')+' studio-state-'+status.tone+(status.label==='Overdue'?' studio-state-overdue':'')} style={projectAccent(projectData,entry,preferences)} tabIndex={0}>
 <div className="studio-row-date"><span className="studio-category-dot"/>{entry.start?dateLabel(entry.start).replace(/ \d{4}$/,''):'Unscheduled'}<small>{get('Responsibility')==='followup'?'↻ Follow-up':get('Responsibility')==='review'?'Review required':entry.category}</small></div>
 <div className="studio-row-status"><RecordStatus status={status}/></div>
 <div className="studio-row-title"><h3>{entry.title}</h3><small>{get('Original ID')||entry.record.id}</small><MilestoneTags entry={entry} dates/>{notice.overdueTasks>0&&<span className="studio-overdue"><AlertCircle/>{notice.overdueTasks} delayed {notice.overdueTasks===1?'task':'tasks'}</span>}</div>
 <div className="studio-row-details">{metadata.map(name=>get(name)&&<span key={name} title={name}>{/date|deadline/i.test(name)?dateLabel(get(name)):get(name)}</span>)}</div>
 {tasks&&<div className="studio-row-progress"><TaskProgress data={data} entry={entry}/>{!hideParticipants&&<ParticipantProgress data={data} entry={entry}/>}</div>}<div className="studio-row-hover"><div className="studio-hover-title"><div className="studio-hover-meta"><time>{entry.start?dateLabel(entry.start)+(entry.end!==entry.start?" → "+dateLabel(entry.end):""):"Unscheduled"}</time><WorkflowNotice entry={entry} data={data}/></div><h3>{entry.title}</h3></div>{tasks&&<div className="studio-row-progress"><TaskProgress data={data} entry={entry}/>{!hideParticipants&&<ParticipantProgress data={data} entry={entry}/>}</div>} {notice.overdueTasks>0&&<b>{notice.overdueTasks} delayed tasks</b>}<RecordActions entry={entry} data={data} onOpen={onOpen} onPerformance={onPerformance} onComplete={onComplete}/>{onReschedule&&<button className="studio-reschedule" onClick={()=>onReschedule(entry)}>Change date</button>}</div>
 </article>;
}
