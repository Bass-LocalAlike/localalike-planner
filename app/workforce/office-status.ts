import type {Assignment} from '../../lib/workforce/model';
import {pendingQuestions} from '../../lib/workforce/controls';
import {isRoutineTask} from '../../lib/workforce/review';
export type OfficeStatus={kind:'idle'|'offline'|'waiting'|'blocked'|'saving'|'working'|'thinking'|'error';count:number;taskId?:string;title:string;detail:string;waitingSince?:string;urgent:boolean;completion?:string};
export type StatusTask={id:string;title:string;brief?:string;deadline?:string;assignment:Assignment};
/** Historical 'working' never implies a currently running process. No simulated execution feed. */
export function officeStatus(tasks:StatusTask[],enabled:boolean,saving=false,now=Date.now()):OfficeStatus{
 const work=tasks.filter(t=>!isRoutineTask(t)),questions=tasks.flatMap(t=>pendingQuestions(t.assignment).map(q=>({task:t,at:q.at}))),reviews=work.filter(t=>t.assignment.state==='review'),blocked=work.find(t=>t.assignment.state==='blocked'),count=questions.length+reviews.length;
 const picked=reviews[0]||questions[0]?.task||blocked||work.find(t=>t.assignment.state!=='approved'),since=reviews[0]?.assignment.deliverable?.at||questions[0]?.at;
 const deadline=picked?.deadline,parsed=deadline&&/^\d{4}-\d{2}-\d{2}$/.test(deadline)?Date.parse(deadline+'T23:59:59+07:00'):NaN;
 const kind=saving?'saving':!enabled?'offline':count?'waiting':blocked?'blocked':'idle';
 return {kind,count,taskId:picked?.id,title:picked?.title||'Available',detail:kind==='offline'?'Paused by your team settings':kind==='saving'?'Saving your command':reviews.length?'Saved work needs your review':questions.length?'A saved question needs your answer':blocked?blocked.assignment.events.at(-1)?.text||'Blocked task — open its details':picked?.assignment.state==='working'?'Work recorded; live execution is not confirmed':'Tea break · available',waitingSince:since,urgent:!!count&&Number.isFinite(parsed)&&parsed<now,completion:work.filter(t=>t.assignment.deliverable).map(t=>t.id+':'+t.assignment.deliverable!.at).sort().join('|')};
}
