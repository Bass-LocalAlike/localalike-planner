import {questionRecords,answerNext} from './questions';
import {activeSession,controlStamp} from './activity';
import {PROFILES,type Assignment} from './model';
export type WorkTask={id:string;title:string;taskStatus?:string;assignment:Assignment};
export type WorkGroup='answer'|'working'|'waiting'|'approval'|'not_started'|'history';
export const WORK_GROUPS:Record<WorkGroup,string>={answer:'Needs your answer',working:'Working on it',waiting:'Waiting on others',approval:'For your approval',not_started:'Not started',history:'History'};
export function historical(t:WorkTask){return t.assignment.state==='approved'&&!t.assignment.approvalDecision||!!t.assignment.lifecycle&&['completed','cancelled','superseded'].includes(t.assignment.lifecycle.state)||/^(completed|cancelled|canceled|done|superseded|archived)$/i.test(t.taskStatus||'');}
export function oldTest(t:WorkTask){return /^TEST ONLY\b/i.test(t.title);}
export function workStatus(t:WorkTask,now=Date.now(),control?:Assignment){
 const a=t.assignment,name=PROFILES.find(p=>p.id===a.profile)?.name||a.profile,qs=questionRecords(a),questions=qs.filter(q=>q.status==='open'),live=activeSession(a,now,controlStamp(control,a.profile)),answered=qs.filter(q=>q.answer).at(-1),next=answered&&answerNext(a,answered.ref);
 let group:WorkGroup,label:string,uncertain=false;
 if(historical(t)||oldTest(t)){group='history';label=oldTest(t)?'Test history':a.lifecycle?.state||a.state==='approved'&&'Approved'||t.taskStatus||'History';}
 else if(a.state==='approved'){group='waiting';label='Internal deliverable approved · outcome completion not recorded';}
 else if(questions.some(q=>!q.uncertain)){group='answer';label='Decision needed';}
 else if(a.state==='review'&&a.deliverable){group='approval';label='Deliverable ready for review';}
 else if(a.lifecycle?.state==='waiting'||qs.some(q=>q.status==='clarifying')||a.state==='blocked'||next?.stage==='handed_off'){group='waiting';label=a.lifecycle?.owner?'Waiting on '+a.lifecycle.owner:qs.some(q=>q.status==='clarifying')?'Waiting for '+name+' to clarify':next?.stage==='handed_off'?'Handoff recorded; awaiting recipient pickup':'Blocked · owner needs confirmation';uncertain=a.state==='blocked'&&!a.lifecycle?.owner;}
 else if(next?.stage==='waiting_pickup'){group='not_started';label='Waiting for '+name+' to pick up';}
 else if(a.state==='working'&&(a.events.some(e=>['start','question_pickup','activity_start'].includes(e.action))||live)){group='working';label=live?'Live activity verified':'Work started · saved progress; no current heartbeat';}
 else{group='not_started';label=a.state==='queued'?'Not started':a.state==='revision'?'Revision requested · awaiting pickup':'Progress needs confirmation';uncertain=!['queued','revision'].includes(a.state);}
 return {group,label,uncertain,live:!!live,questions,legacyQuestions:questions.filter(q=>q.uncertain),waiting:a.lifecycle?.state==='waiting'?a.lifecycle:undefined};
}
export function groupedWork<T extends WorkTask>(tasks:T[],now=Date.now(),control?:Assignment){const groups:Record<WorkGroup,T[]>={answer:[],working:[],waiting:[],approval:[],not_started:[],history:[]};for(const task of tasks){const q=questionRecords(task.assignment);if((/^Standing (?:charter|duty)\b/i.test(task.title)||task.assignment.conversationRootId)&&!q.length&&!latestProgress(task.assignment))continue;groups[workStatus(task,now,control).group].push(task);}return groups;}

const validStamp=(at:string|undefined)=>at&&Number.isFinite(Date.parse(at))?at:undefined;
const bangkokDay=(at:string|number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
/** Completion highlights require a saved completion, never an approval or recent update. */
export function workDates(task:WorkTask,now=Date.now()){
 const a=task.assignment,events=a.events.filter(e=>validStamp(e.at));
 const completedAt=a.lifecycle?.state==='completed'?validStamp(a.lifecycle.at):!a.lifecycle&&/^(completed|done)$/i.test(task.taskStatus||'')?validStamp(events.filter(e=>e.action==='complete').at(-1)?.at):undefined;
 const updatedAt=[...events.map(e=>e.at),a.lifecycle?.at,a.deliverable?.at].filter((at):at is string=>!!validStamp(at)).sort((a,b)=>Date.parse(b)-Date.parse(a))[0];
 return {completedAt,updatedAt,assignedAt:validStamp(events.find(e=>e.action==='assign')?.at),completedToday:!!completedAt&&Date.parse(completedAt)<=now&&bangkokDay(completedAt)===bangkokDay(now)};
}
export function workDateLabel(at:string){return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(at));}

/** Explicit saved progress only; never infer business results from prose or a live session. */
export function latestProgress(a:Assignment){
 const event=[...a.events].reverse().find(e=>e.action==='message'&&e.brief&&e.nextStep);
 return event?{brief:event.brief!,nextAction:event.nextStep!.action,at:event.at,evidenceUrl:event.evidenceUrl&&/^https:\/\//.test(event.evidenceUrl)?event.evidenceUrl:undefined}:undefined;
}
