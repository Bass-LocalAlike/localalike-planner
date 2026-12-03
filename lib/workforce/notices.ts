import {pendingQuestions} from './controls';
import {decode} from './model';
import {isMyTask} from '../studio/task-owner';
import {value,isoDate,type Table} from '../studio/model';
import type {TeamIdentity} from '../team-directory';
export type TaskNotice={id:string;taskId:string;title:string;detail:string;href:string;overdue:boolean};
function version(s:string){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(36);}
export function taskNotices(table:Table,people:TeamIdentity[],email:string,now=new Date(),completedStatuses:string[]=[]):TaskNotice[]{
 const norm=(s:string)=>s.trim().toLowerCase(),mine=people.filter(p=>norm(p.email)===norm(email));
 if(!norm(email))return [];
 const names=(mine.length===1?mine:[]).filter(p=>people.filter(other=>norm(other.name)===norm(p.name)).length===1).map(p=>p.name);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 return table.rows.flatMap(row=>{
  const read=(key:string)=>value(table,row,key),status=read('Status'),raw=read('Remarks'),assignment=decode(raw),title=read('Task Description')||row.id,deadline=row.rawDates?.Deadline?.slice(0,10)||isoDate(read('Deadline'));
  if(!isMyTask(read('Assigned Email'),read('Assigned To'),email,names))return [];
  if(['completed','done','cancelled','canceled',...completedStatuses.map(norm)].includes(norm(status))||assignment?.state==='approved'||assignment?.request&&assignment.request.stage!=='requested')return [];
  const last=assignment?.events.at(-1),question=assignment?pendingQuestions(assignment).at(-1):undefined,isCharter=/^Standing (charter|duty)\b/i.test(title);
  if((isCharter||assignment?.conversationRootId)&&!question)return [];
  const overdue=/^\d{4}-\d{2}-\d{2}$/.test(deadline)&&deadline<today;
  return [{id:row.id+':'+version(JSON.stringify([title,read('Task Brief'),status,deadline,raw])),taskId:row.id,title,detail:[overdue?'Overdue':status||'Assigned to you',deadline?'Due '+deadline:'',(question?.text||last?.text)?.slice(0,180)||'Open the task for the brief and latest updates.'].filter(Boolean).join(' · '),href:assignment?'/ai-workforce?task='+encodeURIComponent(row.id):'/studio?item='+encodeURIComponent('Tracker:'+row.id),overdue}];
 }).sort((a,b)=>Number(b.overdue)-Number(a.overdue)||a.taskId.localeCompare(b.taskId));
}
