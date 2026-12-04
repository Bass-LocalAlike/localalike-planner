'use client';
import {useEffect,useState} from 'react';
import type {EditTarget} from '@/app/studio/record-editor';
import RecordEditor from '@/app/studio/record-editor';
import {useStudio} from '@/app/studio/use-studio';
import type {Source} from '@/lib/studio/model';
import OwnershipPanel from './ownership-panel';
import FollowupPanel from './followup-panel';
import TaskPanel from './task-panel';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {ArrowUpRight} from 'lucide-react';
import {dateLabel} from '@/lib/studio/model';
import type {WorkItem} from '@/lib/work/model';
import './workspace.css';
export function WorkRecordDialog({item,onClose,onSaved,taskId}:{item:WorkItem|null;onClose:()=>void;onSaved?:()=>void;taskId?:string}){const [linkedTarget,setLinkedTarget]=useState<EditTarget|null>(null);useEffect(()=>setLinkedTarget(null),[item?.key]);const marketing=item?.source.system==='Marketing'&&['Tracker','Planner','Project'].includes(item.source.table),source=item?.source.table as Source;const {data}=useStudio('/api/studio',!!marketing);const original=marketing&&data?.tables[source]?.rows.find(r=>r.id===item?.source.id);if(marketing&&data&&original)return <RecordEditor key={(linkedTarget?.source||source)+':'+(linkedTarget?.record?.id||original.id)} target={linkedTarget||{source,record:original,followup:item?.responsibility==='followup'}} data={data} onOpen={setLinkedTarget} onClose={()=>{if(linkedTarget)setLinkedTarget(null);else onClose();}} onSaved={async()=>{onSaved?.();}}/>;return ( <Dialog open={!!item||!!taskId} onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="work-detail"><DialogHeader><DialogTitle>{item?.title||'Task'}</DialogTitle><DialogDescription>{item?.label} · {item?.source.id}</DialogDescription></DialogHeader>{(taskId||(item?.kind==='work.task'||item?.source.system==='Local Alike'&&item?.source.table==='Tasks'))?<TaskPanel key={taskId||item?.source.id} id={taskId||item!.source.id} onSaved={onSaved}/>:item&&<><dl>{[['Status',item.status||'Not recorded'],['Owner',item.owner||'Not recorded'],['Date',item.start?dateLabel(item.start)+(item.end!==item.start?' – '+dateLabel(item.end):''):'Not scheduled'],['Source',item.source.system+' · '+item.source.table],...(item.parent?[['Related record',item.parent.table+' · '+item.parent.id]]:[])].map(([label,text])=><div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl><p>Open the original workspace to review or update this record.</p><a className="work-button work-primary" href={item.source.href}>Open source workspace<ArrowUpRight size={15}/></a></>}{item&&item.source.system!=='Local Alike'&&<OwnershipPanel reference={item.originalRef||item.key}/>} {item&&item.source.system!=='Local Alike'&&<FollowupPanel reference={item.originalRef||item.key} onSaved={onSaved}/>}</DialogContent></Dialog>);}
