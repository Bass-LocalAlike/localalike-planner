import {postPublicationTask} from './task-phase';
import {entries,linkedTasks,value,isoDate,type Dataset,type Entry,type RecordRow} from './model';
import {completed,parentOf,taskLate,terminal} from './actions';
const norm=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ');
const publishing=new Set(['publish','publishing','post','posting','publish content','post content','publish promotion']);
export function contentReadiness(data:Dataset,entry:Entry){
 const table=data.tables.Tracker;const posted=norm(entry.status)==='posted';
 if(entry.source!=='Planner'||!table)return {posted,ready:!posted&&norm(entry.status)==='ready to post',completed:0,total:0,available:false};
 const tasks=linkedTasks(data,entry).filter(t=>!publishing.has(norm(value(table,t,'Workflow Stage')))&&!postPublicationTask(data,entry.record,t));
 const done=tasks.filter(t=>completed(data,value(table,t,'Status'),'Tracker')).length;
 const valid=data.tables.Planner?.rows.filter(row=>row.id===entry.record.id).length===1&&tasks.every(t=>!!t.id&&table.rows.filter(row=>row.id===t.id).length===1);
 return {posted,ready:!posted&&valid&&tasks.length>0&&done===tasks.length,completed:done,total:tasks.length,available:true};
}
const stageGroups:Record<string,string[][]>={
 Content:[['Prepare caption and brief','Content Brief','Brief by Norte','Brief'],['Design','Recording & Asset Preparation','Video Production','Artwork'],['Review and approve','Review & Publishing','Review','Approval'],['Publish','Publishing','Post','Posting','Publish content','Post content']],
 Projects:[['Confirm brief and objectives'],['Prepare activity/content plan'],['Review readiness and launch'],['Summarize results']],
 Exhibitions:[['Confirm registration and booking'],['Prepare booth/materials'],['Arrange logistics and staffing'],['Check setup'],['Follow up leads and summarize results']],
 'Join-Tour':[['Confirm tour details and booking link'],['Prepare promotional content'],['Publish promotion'],['Check bookings before departure'],['Collect feedback and results']]
};
export type WorkflowNotice={label:'Completed'|'Ready to proceed'|'Waiting for previous task'|'Previous task overdue'|'Set workflow order'|'Linked record unavailable';previous:Entry[];conflicts:Array<{previous:Entry;next:Entry;earlierDate:string;laterDate:string}>;parent?:Entry};
export function taskWorkflow(data:Dataset,task:Entry):WorkflowNotice{
 const base:WorkflowNotice={label:'Set workflow order',previous:[],conflicts:[]};if(task.source!=='Tracker')return base;
 const parent=parentOf(data,task),table=data.tables.Tracker;if(!parent||!table)return {...base,label:'Linked record unavailable'};
 const peers=linkedTasks(data,parent),all=entries(data).filter(e=>e.source==='Tracker'&&peers.some(p=>p.row===e.record.row&&p.id===e.record.id));
 const groups=stageGroups[parent.category==='Content'?'Content':parent.category]||[],stageRank=(row:RecordRow)=>groups.findIndex(group=>group.some(stage=>norm(stage)===norm(value(table,row,'Workflow Stage'))));
 const mapped=peers.every(row=>stageRank(row)>=0),sequenced=peers.every(row=>/^[1-9]\d*(?:\.\d+)?$/.test(value(table,row,'Sequence').trim()));
 if(!mapped&&!sequenced)return {...base,parent,label:completed(data,task.status,'Tracker')?'Completed':'Set workflow order'};
 const rank=(entry:Entry)=>{if(mapped)return stageRank(entry.record);const stage=norm(value(table,entry.record,'Workflow Stage'));const same=stage?peers.filter(r=>norm(value(table,r,'Workflow Stage'))===stage):[entry.record];return Math.min(...same.map(row=>Number(value(table,row,'Sequence'))));};
 const previous=all.filter(e=>rank(e)<rank(task)&&!terminal(data,e.status,'Tracker')).sort((a,b)=>rank(b)-rank(a)||a.title.localeCompare(b.title));
 const conflicts:WorkflowNotice['conflicts']=[];
 for(const a of all)for(const b of all){if(rank(a)>=rank(b)||!a.end)continue;const nextStart=b.record.rawDates?.['Start Date']?.slice(0,10)||isoDate(value(table,b.record,'Start Date')),date=nextStart||b.end;if(date&&date<a.end&&(a.key===task.key||b.key===task.key))conflicts.push({previous:a,next:b,earlierDate:a.end,laterDate:date});}
 return {parent,previous,conflicts,label:completed(data,task.status,'Tracker')?'Completed':previous.some(e=>taskLate(data,e.record))?'Previous task overdue':previous.length?'Waiting for previous task':'Ready to proceed'};
}
