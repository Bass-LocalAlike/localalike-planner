import {taskLinkState} from './task-links';
import {workflowRanks} from './workflow-order.mjs';
import {postPublicationTask} from './task-phase';
import {entries,linkedTasks,value,isoDate,type Dataset,type Entry,type RecordRow} from './model';
import {completed,parentOf,taskLate,terminal} from './actions';
const norm=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ');
const publishing=new Set(['publish','publishing','post','posting','publish content','post content','publish promotion']);
/** The content's task flow before publication: approval steps and cancelled tasks included, publishing and after-publication work left out. */
export function preparationTasks(data:Dataset,entry:Entry){
 const table=data.tables.Tracker;if(!table||entry.source!=='Planner')return [];
 return linkedTasks(data,entry).filter(t=>!publishing.has(norm(value(table,t,'Workflow Stage')))&&!postPublicationTask(data,entry.record,t)).map(t=>{
  const status=value(table,t,'Status');
  return {id:t.id,title:value(table,t,'Task Description')||t.id,owner:value(table,t,'Assigned To'),ownerEmail:value(table,t,'Assigned Email').toLowerCase(),
   done:completed(data,status,'Tracker'),cancelled:/^cancell?ed$/i.test(status.trim()),approval:!!t.approval||norm(value(table,t,'Workflow Stage'))==='approval'};
 });
}
/**
 * Statuses that come after production. Ready to Post is set before scheduling; an auto-publish post then moves on to
 * Approved (approval valid, no open task), Scheduled and Publishing. All of them mean production is complete.
 */
export const PRODUCTION_DONE=new Set(['Ready to Post','Approved','Scheduled','Publishing']);
export function contentReadiness(data:Dataset,entry:Entry,mode:'status'|'auto-post'='status'){
 // Taskless drafts can be scheduled without marking the entire backlog Ready to Post.
 const auto=mode==='auto-post'&&!/^cancell?ed$/i.test(entry.status.trim());
 const summary=entry.source==='Planner'?entry.record.taskProgress:undefined;
 if(summary&&entry.record.presentation){
  const label=entry.record.presentation.label,posted=label==='Published';
  const ready=mode==='auto-post'
   ?auto&&!posted&&summary.completed===summary.total&&(summary.total===0||PRODUCTION_DONE.has(label))
   :PRODUCTION_DONE.has(label);
  return {...summary,posted,ready,available:true};
 }
 const table=data.tables.Tracker;const posted=['posted','published'].includes(norm(entry.status));
 if(entry.source!=='Planner'||!table)return {posted,ready:!posted&&norm(entry.status)==='ready to post',completed:0,total:0,available:false};
 const linked=linkedTasks(data,entry),tasks=linked.filter(t=>!t.approval&&!/^cancell?ed$/i.test(value(table,t,'Status').trim())&&!publishing.has(norm(value(table,t,'Workflow Stage')))&&!postPublicationTask(data,entry.record,t));
 // Approval steps are not production work: they never count as unfinished tasks, but an open blocking approval keeps content from being ready.
 const awaiting=linked.filter(t=>t.approval?.blocking&&['planned','active','changes','rejected','attention'].includes(t.approval.state));
 const done=tasks.filter(t=>completed(data,value(table,t,'Status'),'Tracker')).length;
 const valid=data.tables.Planner?.rows.filter(row=>row.id===entry.record.id).length===1&&tasks.every(t=>!!t.id&&table.rows.filter(row=>row.id===t.id).length===1);
 return {posted,ready:!posted&&valid&&(auto||tasks.length>0)&&done===tasks.length&&!awaiting.length,completed:done,total:tasks.length,available:true,approvalPending:awaiting.length};
}
export type WorkflowNotice={label:'Completed'|'Ready to proceed'|'Waiting for previous task'|'Previous task overdue'|'Linked record unavailable'|'Standalone task'|'Linked record not loaded'|'Linked record duplicated';previous:Entry[];conflicts:Array<{previous:Entry;next:Entry;earlierDate:string;laterDate:string}>;parent?:Entry};
export function taskWorkflow(data:Dataset,task:Entry):WorkflowNotice{
 const base:WorkflowNotice={label:'Linked record unavailable',previous:[],conflicts:[]};if(task.source!=='Tracker')return base;
 const link=taskLinkState(data,task);if(link!=='linked')return {...base,label:link==='standalone'?'Standalone task':link==='not_loaded'?'Linked record not loaded':link==='ambiguous'?'Linked record duplicated':'Linked record unavailable'};
 const parent=parentOf(data,task),table=data.tables.Tracker;if(!parent||!table)return {...base,label:'Linked record unavailable'};
 const peers=linkedTasks(data,parent),all=entries(data).filter(e=>e.source==='Tracker'&&peers.some(p=>p.row===e.record.row&&p.id===e.record.id));
 const ranks=workflowRanks(peers,(row:RecordRow,name:string)=>value(table,row,name));
 const rank=(entry:Entry)=>ranks.get(entry.record.id)!;
 const previous=all.filter(e=>rank(e)<rank(task)&&!terminal(data,e.status,'Tracker')&&!(e.record.approval&&(!e.record.approval.blocking||['approved','cancelled'].includes(e.record.approval.state)))).sort((a,b)=>rank(b)-rank(a)||a.title.localeCompare(b.title));
 const conflicts:WorkflowNotice['conflicts']=[];
 for(const a of all)for(const b of all){if(rank(a)>=rank(b)||!a.end)continue;const nextStart=b.record.rawDates?.['Start Date']?.slice(0,10)||isoDate(value(table,b.record,'Start Date')),date=nextStart||b.end;if(date&&date<a.end&&(a.key===task.key||b.key===task.key))conflicts.push({previous:a,next:b,earlierDate:a.end,laterDate:date});}
 return {parent,previous,conflicts,label:completed(data,task.status,'Tracker')?'Completed':previous.some(e=>taskLate(data,e.record))?'Previous task overdue':previous.length?'Waiting for previous task':'Ready to proceed'};
}
