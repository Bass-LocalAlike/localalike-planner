'use client';
import TaskPanel from './task-panel';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {ArrowUpRight} from 'lucide-react';
import {dateLabel} from '@/lib/studio/model';
import type {WorkItem} from '@/lib/work/model';
import './workspace.css';
export function WorkRecordDialog({item,onClose,onSaved,taskId}:{item:WorkItem|null;onClose:()=>void;onSaved?:()=>void;taskId?:string}){return ( <Dialog open={!!item||!!taskId} onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="work-detail"><DialogHeader><DialogTitle>{item?.title||'Task'}</DialogTitle><DialogDescription>{item?.label} · {item?.source.id}</DialogDescription></DialogHeader>{(taskId||item?.kind==='work.task')?<TaskPanel key={taskId||item?.source.id} id={taskId||item!.source.id} onSaved={onSaved}/>:item&&<><dl>{[['Status',item.status||'Not recorded'],['Owner',item.owner||'Not recorded'],['Date',item.start?dateLabel(item.start)+(item.end!==item.start?' – '+dateLabel(item.end):''):'Not scheduled'],['Source',item.source.system+' · '+item.source.table],...(item.parent?[['Related record',item.parent.table+' · '+item.parent.id]]:[])].map(([label,text])=><div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl><p>Open the original workspace to review or update this record.</p><a className="work-button work-primary" href={item.source.href}>Open source workspace<ArrowUpRight size={15}/></a></>}</DialogContent></Dialog>);}
