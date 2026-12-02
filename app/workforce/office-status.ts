import type {Assignment} from '../../lib/workforce/model';
import {pendingQuestions} from '../../lib/workforce/controls';
import {activeSession,controlStamp,openMeeting} from '../../lib/workforce/activity';
import {isRoutineTask} from '../../lib/workforce/review';
export type OfficeStatus={kind:'idle'|'offline'|'waiting'|'blocked'|'saving'|'working'|'thinking'|'meeting'|'unknown'|'error';count:number;taskId?:string;attentionTaskId?:string;title:string;detail:string;waitingSince?:string;urgent:boolean;completion?:string;heartbeatAt?:string;expiresAt?:string;meetingId?:string};
export type StatusTask={id:string;title:string;brief?:string;deadline?:string;assignment:Assignment};
type Context={sourceAvailable?:boolean;control?:Assignment;allTasks?:StatusTask[]};
/** A live pose requires a fresh worker-reported lease, never historical state=working. */
export function officeStatus(tasks:StatusTask[],enabled:boolean,saving=false,now=Date.now(),context:Context={}):OfficeStatus{
 const work=tasks.filter(t=>!isRoutineTask(t)),questions=tasks.flatMap(t=>pendingQuestions(t.assignment).map(q=>({task:t,at:q.at}))),reviews=work.filter(t=>t.assignment.state==='review'),blocked=work.find(t=>t.assignment.state==='blocked'),count=questions.length+reviews.length;
 const attention=reviews[0]||questions[0]?.task||blocked,since=reviews[0]?.assignment.deliverable?.at||questions[0]?.at;
 const liveTask=context.sourceAvailable===false?undefined:tasks.find(t=>{const s=activeSession(t.assignment,now,controlStamp(context.control,t.assignment.profile));if(!s)return false;if(s.phase!=='meeting')return t.assignment.state==='working';const invitation=context.allTasks?.find(m=>m.id===s.meetingTaskId),m=invitation&&openMeeting(invitation.assignment,now);return !!m&&m.id===s.meetingId&&m.participants.includes(t.assignment.profile);});
 const live=liveTask&&activeSession(liveTask.assignment,now),unconfirmed=tasks.find(t=>t.assignment.activity&&!t.assignment.activity.endedAt),picked=liveTask||attention||unconfirmed||work.find(t=>t.assignment.state!=='approved');
 const deadline=attention?.deadline,parsed=deadline&&/^\d{4}-\d{2}-\d{2}$/.test(deadline)?Date.parse(deadline+'T23:59:59+07:00'):NaN;
 const kind=saving?'saving':!enabled?'offline':live?live.phase:count?'waiting':blocked?'blocked':unconfirmed?'unknown':'idle';
 const detail=kind==='offline'?'Paused by your team settings':kind==='saving'?'Saving your command':live?`${live.phase==='meeting'?'In a confirmed meeting':live.phase==='thinking'?'Analysing this task':'Working on this task'} · worker heartbeat ${Math.max(0,Math.floor((now-Date.parse(live.heartbeatAt))/1000))}s ago${count?' · '+count+' requests pending':''}`:reviews.length?'Saved work needs your review':questions.length?'A saved question needs your answer':blocked?blocked.assignment.events.at(-1)?.text||'Blocked task — open its details':unconfirmed?context.sourceAvailable===false?'Activity source unavailable — live status unknown':'Heartbeat expired, meeting closed or session invalidated — live status unknown':picked?.assignment.state==='working'?'Work recorded; no active worker heartbeat':'Available · no active execution session';
 return {kind,count,taskId:picked?.id,attentionTaskId:attention?.id,title:picked?.title||'Available',detail,waitingSince:since,urgent:!!count&&Number.isFinite(parsed)&&parsed<now,completion:work.filter(t=>t.assignment.deliverable).map(t=>t.id+':'+t.assignment.deliverable!.at).sort().join('|'),...(live?{heartbeatAt:live.heartbeatAt,expiresAt:live.expiresAt,meetingId:live.meetingId}:{})};
}
