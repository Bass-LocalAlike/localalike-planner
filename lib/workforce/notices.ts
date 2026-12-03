import {questionRecords} from './questions';
import {isOwner} from './controls';
import {historical,oldTest} from './work-status';
import {pendingQuestions} from './controls';
import {decode,type ProfileId} from './model';
import {isMyTask} from '../studio/task-owner';
import {value,isoDate,type Table} from '../studio/model';
import type {TeamIdentity} from '../team-directory';
export type TaskNotice={id:string;taskId:string;title:string;detail:string;href:string;overdue:boolean;questionRef?:string;kind?:'question'|'reminder'|'overdue'|'result'|'approval';threadId?:string;category?:'needs'|'updates';tone?:'question'|'approval'|'blocker'|'overdue'|'update';profile?:ProfileId;deadline?:string;deadlineLabel?:string;deadlineReason?:string;lateConsequence?:string;deferredUntil?:string};
function version(s:string){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(36);}
export function taskNotices(table:Table,people:TeamIdentity[],email:string,now=new Date(),completedStatuses:string[]=[],includeDeferred=false):TaskNotice[]{
 const norm=(s:string)=>s.trim().toLowerCase(),mine=people.filter(p=>norm(p.email)===norm(email));
 if(!norm(email))return [];
 const names=(mine.length===1?mine:[]).filter(p=>people.filter(other=>norm(other.name)===norm(p.name)).length===1).map(p=>p.name);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 return table.rows.flatMap(row=>{
  const read=(key:string)=>value(table,row,key),status=read('Status'),raw=read('Remarks'),assignment=decode(raw),title=read('Task Description')||row.id,deadline=row.rawDates?.Deadline?.slice(0,10)||isoDate(read('Deadline'));
  if(/^TEST ONLY\b/i.test(title))return [];
  const owned=isMyTask(read('Assigned Email'),read('Assigned To'),email,names);
  if(!owned&&!(assignment&&isOwner(email)))return [];
  if(assignment){
   const task={id:row.id,title,taskStatus:status,assignment};if(oldTest(task)||historical(task)||completedStatuses.some(s=>norm(s)===norm(status)))return [];
   const notices:TaskNotice[]=questionRecords(assignment).filter(q=>(q.status==='open'||includeDeferred&&q.status==='clarifying')&&!q.uncertain).flatMap<TaskNotice>(q=>{
    if(!includeDeferred&&q.snoozeUntil&&Date.parse(q.snoozeUntil)>now.getTime())return [];
    if(q.status==='clarifying')return [{id:row.id+':clarifying:'+(q.updates.at(-1)?.requestId||q.ref),threadId:row.id+':question:'+q.ref,taskId:row.id,questionRef:q.ref,profile:assignment.profile,category:'updates' as const,tone:'update' as const,kind:'result' as const,title:'Waiting for clarification',detail:q.brief?.request||title,href:'/ai-workforce?task='+encodeURIComponent(row.id)+'&question='+encodeURIComponent(q.ref),overdue:false}];
    const date=q.dates.agreed||q.dates.agent||q.dates.external,due=date&&Date.parse(date.at),overdue=!!due&&now.getTime()>due,reminder=!!due&&!overdue&&due-now.getTime()<=24*3600000;
    const kind=overdue?'overdue':reminder?'reminder':'question',label=overdue?'Answer overdue':reminder?'Answer reminder':'Needs your answer',ref=encodeURIComponent(q.ref);
    return [{id:row.id+':question:'+q.ref+':'+kind+':'+(date?.at||'no-agreed-date')+':'+q.snoozeUntil,threadId:row.id+':question:'+q.ref,category:'needs',tone:overdue?'overdue':'question',profile:assignment.profile,deadline:date?.at,deadlineReason:date?.reason,lateConsequence:date?.consequence,deadlineLabel:q.dates.agreed?'Agreed answer deadline':q.dates.agent?'Agent follow-up deadline':'External deadline',deferredUntil:q.snoozeUntil,taskId:row.id,questionRef:q.ref,title:label+' · '+title,detail:(q.brief?.request||(q.text.length<=180?q.text:'Open the saved decision. No structured summary was supplied.'))+(date&&!includeDeferred?' · '+(q.dates.agreed?'Agreed answer deadline':q.dates.agent?'Agent follow-up deadline':'External deadline')+' '+new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'}).format(new Date(date.at))+' Bangkok':''),href:'/ai-workforce?task='+encodeURIComponent(row.id)+'&question='+ref,overdue,kind}];
   });
   if(isOwner(email)&&assignment.state==='review'&&assignment.deliverable)notices.push({id:row.id+':approval:'+assignment.deliverable.at,threadId:row.id+':approval',taskId:row.id,profile:assignment.profile,category:'needs',tone:'approval',kind:'approval',title:'Ready for your review · '+title,detail:assignment.deliverable.brief?.request||'A saved deliverable is ready. Open its full content before deciding.',href:'/ai-workforce?task='+encodeURIComponent(row.id),overdue:false});
   const result=assignment.events.findLast(e=>['submit','block','wait','handoff','question_update','question_pickup'].includes(e.action));
   if(isOwner(email)&&result&&!notices.length)notices.push({id:row.id+':result:'+(result.requestId||result.at+':'+result.action),threadId:row.id+':update',category:'updates',tone:['wait','block'].includes(result.action)?'blocker':'update',profile:assignment.profile,taskId:row.id,title:result.action==='submit'?'Deliverable ready for review':result.action==='wait'||result.action==='block'?'New blocker or dependency':'Work update',detail:result.brief?.request||'A saved update is available. Open its details.',href:'/ai-workforce?task='+encodeURIComponent(row.id)+(result.questionRef?'&question='+encodeURIComponent(result.questionRef):''),overdue:false,kind:'result'});
   if(!notices.length&&owned&&!/^Standing (charter|duty)\b/i.test(title)&&!assignment.conversationRootId&&assignment.state==='queued'){const created=assignment.events.find(e=>e.action==='assign');notices.push({id:row.id+':assigned:'+(created?.requestId||created?.at||'legacy'),taskId:row.id,profile:assignment.profile,title,detail:'Not started · assignment saved; no execution claimed.',href:'/ai-workforce?task='+encodeURIComponent(row.id),overdue:false});}return notices;
  }

  if(['completed','done','cancelled','canceled',...completedStatuses.map(norm)].includes(norm(status))||/^Standing (charter|duty)\b/i.test(title))return [];
  const overdue=/^\d{4}-\d{2}-\d{2}$/.test(deadline)&&deadline<today;
  return [{id:row.id+':'+version(JSON.stringify([title,read('Task Brief'),status,deadline,raw])),taskId:row.id,title,detail:[overdue?'Overdue':status||'Assigned to you',deadline?'Due '+deadline:'',raw.length<=180?raw:'Open the task for its full saved update.'].filter(Boolean).join(' · '),href:'/studio?item='+encodeURIComponent('Tracker:'+row.id),overdue}];
 }).sort((a,b)=>Number(b.overdue)-Number(a.overdue)||a.taskId.localeCompare(b.taskId));
}

export function noticeTaskAccess(table:Table,people:TeamIdentity[],email:string){const norm=(s:string)=>s.trim().toLowerCase(),mine=people.filter(p=>norm(p.email)===norm(email)),names=(mine.length===1?mine:[]).filter(p=>people.filter(o=>norm(o.name)===norm(p.name)).length===1).map(p=>p.name);return new Set(table.rows.filter(row=>isMyTask(value(table,row,'Assigned Email'),value(table,row,'Assigned To'),email,names)||isOwner(email)&&!!decode(value(table,row,'Remarks'))).map(row=>row.id));}
