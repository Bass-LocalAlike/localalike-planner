'use client';
import TaskSummary from './task-summary';
import {controlTask} from '@/lib/workforce/controls';
import QuestionCards from './question-cards';
import {useEffect,useState} from 'react';
import {reviewPackets} from '@/lib/workforce/review';
import {pendingQuestions} from '@/lib/workforce/controls';
import type {Assignment} from '@/lib/workforce/model';
import type {Command} from '@/lib/workforce/service';
import ApprovalCards from './approval-cards';
import ReviewDocument from './review-document';
import {QuickReview} from './agent-brief';
type Task={assignee?:string;deadline?:string;id:string;title:string;raw:string;parentId?:string;parentSource?:string;assignment:Assignment};
export default function ChatTaskDetail({task,tasks,focusRef,canEdit,canControl,actorEmail,locked,onSave}:{task:Task;tasks:Task[];focusRef?:string;canEdit:boolean;canControl:boolean;actorEmail?:string;locked:boolean;onSave:(action:string,extra?:Partial<Command>)=>Promise<boolean>}){
 const packet=reviewPackets(tasks).find(p=>p.primary.id===task.id||p.support.some(t=>t.id===task.id));
 return <div className="office-chat-detail"><h3>{task.title}</h3><TaskSummary task={task} supervision={controlTask(tasks)?.assignment.supervision?.[task.assignment.profile]}/><QuestionCards tasks={[task]} canEdit={canEdit} canControl={canControl} actorEmail={actorEmail} locked={locked} onSave={onSave} focusRef={focusRef}/>{task.assignment.deliverable&&<ApprovalCards packets={[packet||{primary:task,support:[]}]} focusTaskId={task.id} actorEmail={actorEmail} canEdit={canEdit} canControl={canControl} locked={locked} onSave={onSave} onSelect={()=>{}}/>}</div>;
}
