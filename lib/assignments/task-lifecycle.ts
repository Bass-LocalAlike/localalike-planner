import {createHash} from 'node:crypto';
import {assignmentOptions} from './followup-policy';
import type {ExecutionTask} from './execution';
export type Priority='Low'|'Normal'|'High'|'Urgent';
export type TaskCommand={action?:string;status?:string;note?:string;progress?:number;blocker?:string;evidence?:string[];dueDate?:string;ownerEmail?:string;priority?:Priority;approvalRequired?:boolean;reviewer?:string;monitoring?:ExecutionTask['monitoring']};
export type TaskAuthority={actor:string;head:boolean;monitor?:boolean;canOwn?:(email:string)=>boolean};
const submissionDigest=(task:ExecutionTask)=>createHash('sha256').update(JSON.stringify({title:task.title,scope:task.scope,owner:task.ownerEmail,due:task.dueDate,progress:task.progress||0,blocker:task.blocker||'',evidence:task.evidence||[],submissionNote:task.approval?.submissionNote||''})).digest('hex');
export function evolveTask(task:ExecutionTask,command:TaskCommand,auth:TaskAuthority,now:string):ExecutionTask{
 const actor=auth.actor.trim().toLowerCase(),owner=task.ownerEmail===actor,sender=task.origin.submittedBy===actor,reviewer=(task.approval?.reviewer||task.origin.submittedBy)===actor,manage=sender||auth.head,action=command.action||'status',next={...task,revision:task.revision+1,updatedAt:now};
 const text=(v:unknown,max=12000)=>{if(typeof v!=='string'||v.length>max)throw Error('Check the task details.');return v.trim();};
 if(action==='comment'||action==='request_update'||action==='remind'){
  if(!owner&&!manage&&!reviewer&&!auth.monitor)throw Error('Task access is required.');if(action!=='comment'&&!manage&&!reviewer&&!auth.monitor)throw Error('Only the assigner, reviewer or receiving head can request an update.');text(command.note||'');
 }else if(action==='configure'){
  if(!manage)throw Error('Only the assigner or receiving head can change task terms.');
  if(command.dueDate!==undefined){if(!/^\d{4}-\d{2}-\d{2}$/.test(command.dueDate)||new Date(command.dueDate+'T12:00:00Z').toISOString().slice(0,10)!==command.dueDate)throw Error('Choose a valid execution deadline.');next.dueDate=command.dueDate;}
  if(command.ownerEmail!==undefined){const email=text(command.ownerEmail,200).toLowerCase();if(email&&!auth.canOwn?.(email))throw Error('Choose an authorized active department member.');next.ownerEmail=email;}
  if(command.monitoring!==undefined){const validated=assignmentOptions({priority:task.priority||'Normal',approvalRequired:!!task.approval?.required,reviewer:task.approval?.reviewer||task.origin.submittedBy,...command.monitoring},task.origin.submittedBy)!;next.monitoring={progressHours:validated.progressHours,unassignedHours:validated.unassignedHours,allowAgentReminders:validated.allowAgentReminders,coordinatorReminderHours:validated.coordinatorReminderHours};}
  if(command.priority!==undefined){if(!['Low','Normal','High','Urgent'].includes(command.priority))throw Error('Choose a valid priority.');next.priority=command.priority;}
  if(command.approvalRequired!==undefined){if(typeof command.approvalRequired!=='boolean')throw Error('Choose an approval requirement.');if(task.approval?.submittedAt&&task.approval.required&&!command.approvalRequired)throw Error('Submitted work must retain its designated approval requirement.');if(task.approval?.state==='submitted')throw Error('Resolve the submitted review before changing approval terms.');const email=text(command.reviewer||task.approval?.reviewer||task.origin.submittedBy,200).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Choose a reviewer.');next.approval={required:command.approvalRequired,reviewer:email,state:'not_submitted'};}
 }else if(action==='approve'||action==='revise'){
  if(!reviewer||!task.approval?.required||task.approval.state!=='submitted'||(task.approval.submissionFingerprint?task.approval.submissionFingerprint!==submissionDigest(task):task.approval.submissionRevision!==task.revision))throw Error('Only the designated reviewer can decide the current submitted version.');
  if(action==='revise'&&!text(command.note||''))throw Error('Explain the requested revision.');
  next.approval={...task.approval,state:action==='approve'?'approved':'revision',decidedBy:actor,decidedAt:now};next.status=action==='approve'?'Done':'Revision required';
 }else if(action==='extension'){
  if(!owner)throw Error('Only the responsible person can request a deadline extension.');if(!text(command.note||''))throw Error('Explain the extension request.');if(command.dueDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(command.dueDate)||Number.isNaN(Date.parse(command.dueDate))))throw Error('Choose a valid requested deadline.');next.extensionRequest={requestedBy:actor,at:now,reason:command.note!.trim(),requestedDate:command.dueDate||''};
 }else{
  if(!owner&&!auth.head)throw Error('Only the owner or receiving head can update execution.');
  if(action==='evidence'){next.status=task.status;}
  else if(action==='progress'){if(!Number.isInteger(command.progress)||command.progress!<0||command.progress!>100)throw Error('Progress must be from 0 to 100.');next.progress=command.progress;next.status='In progress';}
  else if(action==='block'){next.blocker=text(command.blocker||command.note||'');if(!next.blocker)throw Error('Describe the blocker.');next.status='Blocked';}
  else if(action==='submit'){if(task.approval?.required){next.status='Submitted for review';next.approval={...task.approval,state:'submitted',submissionRevision:next.revision,submittedAt:now,submissionNote:command.note?.trim()||''};}else next.status='Done';}
  else if(action==='reopen'){next.status='In progress';}
  else{if(!['Pending','In progress','Blocked','Done','Cancelled'].includes(command.status||''))throw Error('Choose an execution status.');if(command.status==='Done'&&task.approval?.required)throw Error('Submit this work for its designated reviewer before completion.');next.status=command.status as ExecutionTask['status'];}
  if(command.evidence!==undefined){if(!Array.isArray(command.evidence)||command.evidence.length>30||command.evidence.some(v=>typeof v!=='string'||v.length>1000||!(/^(https:\/\/|\/api\/)/.test(v))))throw Error('Use saved file or HTTPS evidence links.');next.evidence=command.evidence;}
 }
 // Any shared change after submission invalidates that exact review packet.
 if(action==='submit'&&next.approval?.state==='submitted')next.approval={...next.approval,submissionFingerprint:submissionDigest(next)};
 if(task.approval?.state==='submitted'&&!['approve','revise','submit'].includes(action)&&submissionDigest(next)!==submissionDigest(task)){next.approval={...task.approval,state:'not_submitted',submissionRevision:undefined};if(next.status==='Submitted for review')next.status='In progress';}
 if(['progress','block','submit','status'].includes(action))next.progressUpdatedAt=now;
 if((action==='reopen'||next.status==='Cancelled')&&next.approval?.required)next.approval={...next.approval,state:'not_submitted',submissionRevision:undefined,submissionFingerprint:undefined,submittedAt:undefined};
 if(next.status==='Done'){next.progress=100;next.blocker='';}return next;
}
