
'use client';
import {AlertCircle} from 'lucide-react';
import {dateLabel,value,type Entry} from '@/lib/studio/model';
import {attention} from '@/lib/studio/actions';
import type {StudioData} from './use-studio';
import type {EditTarget} from './record-editor';
import {defaultPreferences,projectAccent,type StudioPreferences} from './view-preferences';
import {usePostCard} from './post-card';
import './publishing-schedule.css';
import TaskProgress from './task-progress';
import ParticipantProgress from './participant-progress';
import MilestoneTags from './milestone-tags';
import RecordActions from './record-actions';
import {TaskKindMark,taskKind} from './task-kind';
export default function RecordCard({entry,data,onOpen,onPerformance,onComplete,onReschedule,hideParticipants=false,preferences=defaultPreferences,projectData=data}:{onReschedule?:(entry:Entry)=>void;projectData?:StudioData;preferences?:StudioPreferences;hideParticipants?:boolean;entry:Entry;data:StudioData;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void;onComplete:(entry:Entry)=>void}){
 const table=data.tables[entry.source]!,get=(name:string)=>value(table,entry.record,name),notice=attention(data,entry);
 const owner=get('Owner')||get('Assigned To')||'Unassigned';
 const type=entry.source==='Project'?get('Project Type')||entry.category:entry.source==='Planner'?get('Content Type')||'Content':entry.source==='Tracker'?get('Workflow Stage')||'Task':get('Event Type')||'Exhibition';
 const {status,copy,indicator}=usePostCard(data,entry,true);
 return <article data-task-kind={taskKind(entry.record)||undefined} className={'studio-list-row studio-record-item category-'+entry.category.toLowerCase()+(status.quiet?' studio-record-quiet':'')+' studio-state-'+status.tone+(status.label==='Overdue'?' studio-state-overdue':'')} style={projectAccent(projectData,entry,preferences)} tabIndex={0}>
 <div className="studio-row-date"><span className="studio-category-dot"/>{entry.start?dateLabel(entry.start).replace(/ \d{4}$/,''):'Unscheduled'}</div>
 <div className="studio-row-status">{indicator}</div>
 <div className="studio-row-title">{copy(<h3><span><TaskKindMark row={entry.record}/>{data.projectOnly?<button className="text-left hover:underline" onClick={()=>onOpen({source:entry.source,record:entry.record})}>{entry.title}</button>:entry.title}</span><small> · {get('Original ID')||entry.record.id}</small></h3>,destination=>onOpen({source:entry.source,record:entry.record,tab:'Creative',destination}))}<MilestoneTags entry={entry} dates/>{notice.overdueTasks>0&&<span className="studio-overdue"><AlertCircle/>{notice.overdueTasks} delayed {notice.overdueTasks===1?'task':'tasks'}</span>}</div>
 <div className="studio-row-type" title={type}>{type}</div><div className="studio-row-owner" title={owner}>{owner}</div>
 <div className="studio-row-end"><div className="studio-row-metrics">{entry.source!=='Tracker'&&<><TaskProgress data={data} entry={entry}/>{!hideParticipants&&<ParticipantProgress data={data} entry={entry}/>}</>}</div><div className="studio-row-actions"><RecordActions entry={entry} data={data} onOpen={onOpen} onPerformance={onPerformance} onComplete={onComplete}/>{onReschedule&&<button className="studio-reschedule" onClick={()=>onReschedule(entry)}>Change date</button>}</div></div>
 </article>;
}
