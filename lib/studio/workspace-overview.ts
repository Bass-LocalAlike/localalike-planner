import {addDays,entries,value,type Dataset,type Entry} from './model';
import {attention,completed,terminal,taskLate,todayInBangkok} from './actions';
import {contentReadiness,taskWorkflow} from './workflow';
import {projectEntries} from './project-scope';
export type WorkspaceModule='Studio'|'Tasks'|'Projects'|'Exhibitions'|'Join-Tour';
export type WorkspaceMetric={key:string;label:string;value:number|string|null;unit?:string;detail:string};
export type WorkspaceOverview={metrics:WorkspaceMetric[];parentIds:string[];scope:string};
const published=(e:Entry)=>e.source==='Planner'&&['posted','published','ลงแล้ว'].includes(e.status.trim().toLowerCase());
const cancelled=(e:Entry)=>/^(cancelled|canceled|archived)$/i.test(e.status.trim());
export function matchesWorkspaceMetric(data:Dataset,e:Entry,key:string,today=todayInBangkok()){
 const notice=attention(data,e,today),unfinished=!terminal(data,e.status,e.source);
 switch(key){
 case 'delayed':return notice.ownLate||notice.overdueTasks>0||(['Project','Exhibition'].includes(e.source)&&unfinished&&!!e.end&&e.end<today);
 case 'ready':return e.source==='Planner'&&!published(e)&&contentReadiness(data,e).ready;
 case 'scheduled':return e.source==='Planner'&&!published(e)&&!!e.start&&e.start>=today;
 case 'published':return published(e);
 case 'overdue':return e.source==='Tracker'&&taskLate(data,e.record,today);
 case 'blocked':return e.source==='Tracker'&&unfinished&&(/blocked/i.test(e.status)||['Waiting for previous task','Previous task overdue'].includes(taskWorkflow(data,e).label));
 case 'dueSoon':return e.source==='Tracker'&&unfinished&&!!e.end&&e.end>=today&&e.end<=addDays(today,7);
 case 'completed':return completed(data,e.status,e.source);
 case 'active':return !cancelled(e)&&/^(active|ongoing|in progress|launched)$/i.test(e.status.trim());
 case 'atRisk':return unfinished&&(/at risk|behind|delayed/i.test(e.status)||notice.overdueTasks>0||!!e.end&&e.end<today);
 case 'upcoming':return !cancelled(e)&&!!e.start&&e.start>=today;
 case 'booking':return e.category==='Join-Tour'&&!!e.milestones?.some(m=>m.field==='Booking Deadline');
 default:return true;
 }
}
export function workspaceOverview(data:Dataset,module:WorkspaceModule,today=todayInBangkok(),focused=false):WorkspaceOverview{
 const all=entries(data),parents=all.filter(e=>e.category===module),tasks=all.filter(e=>e.source==='Tracker'&&!cancelled(e));
 const present=(source:keyof Dataset['tables'])=>!!data.tables[source];
 const metric=(key:string,label:string,items:Entry[],available=true):WorkspaceMetric=>{const dated=['scheduled','dueSoon','upcoming','overdue'].includes(key),status=['active','completed','published'].includes(key),missing=items.filter(e=>dated?!e.start:status?!e.status.trim():false).length;return {key,label,value:!available||items.length>0&&missing===items.length?null:items.filter(e=>matchesWorkspaceMetric(data,e,key,today)).length,detail:!available?'Source unavailable.':(missing?`${missing} records lack ${dated?'a date':'a status'}; count covers reported data. `:'')+(key==='dueSoon'?'Due today through the next 7 days. ':key==='blocked'?'Waiting on an earlier task or explicitly blocked. ':'')+'Open matching records across this workspace.'};};
 const relatedTaskKeys=new Set(parents.flatMap(p=>projectEntries(data,p.record.id,module==='Exhibitions'?'Exhibitions':module==='Join-Tour'?'Join-Tour':'Projects').filter(e=>e.source==='Tracker').map(e=>e.key)));
 const related=focused?tasks:tasks.filter(e=>relatedTaskKeys.has(e.key));
 const completion=(items:Entry[],label:string):WorkspaceMetric=>{const known=items.filter(e=>e.status.trim()),done=known.filter(e=>completed(data,e.status,e.source)).length;return {key:'completion',label,value:present('Tracker')&&known.length?Math.round(done/known.length*100):null,unit:'%',detail:!present('Tracker')?'Task source unavailable.':`${done}/${known.length} tasks with a recorded status completed${items.length>known.length?`; ${items.length-known.length} without status`:''}. Open task details.`};};
 let metrics:WorkspaceMetric[];
 if(module==='Studio')metrics=[metric('delayed','Delayed',all,all.length>0||Object.keys(data.tables).length>0),metric('ready','Ready to Post',all.filter(e=>e.source==='Planner'),present('Planner')),metric('scheduled','Scheduled',all.filter(e=>e.source==='Planner'),present('Planner')),metric('published','Published',all.filter(e=>e.source==='Planner'),present('Planner'))];
 else if(module==='Tasks')metrics=[metric('overdue','Overdue',tasks,present('Tracker')),metric('blocked','Blocked',tasks,present('Tracker')),metric('dueSoon','Due Soon',tasks,present('Tracker')),completion(tasks,'Completion')];
 else if(module==='Projects')metrics=[metric('active','Active',parents,present('Project')),metric('atRisk','At Risk',parents,present('Project')),metric('completed','Completed',parents,present('Project'))];
 else if(module==='Exhibitions')metrics=[metric('upcoming','Upcoming',parents,present('Exhibition')),completion(related,'Preparation Progress'),metric('overdue','Overdue Tasks',related,present('Tracker'))];
 else {
 const numbers=(field:string)=>parents.flatMap(p=>{const raw=value(data.tables[p.source]!,p.record,field).trim().replace(/,/g,'');return raw!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0?[Number(raw)]:[];});
 const confirmed=numbers('Confirmed Pax'),capacity=numbers('Maximum Pax'),deadlines=parents.filter(p=>!cancelled(p)).flatMap(p=>(p.milestones||[]).filter(m=>m.field==='Booking Deadline').map(m=>m.date)).sort(),next=deadlines.find(d=>d>=today)||deadlines.at(-1);
 metrics=[{key:'participants',label:'Confirmed Participants',value:confirmed.length?confirmed.reduce((a,b)=>a+b,0):null,detail:`Recorded for ${confirmed.length}/${parents.length} tours${confirmed.length<parents.length?'; total is partial':''}.`},{key:'capacity',label:'Capacity',value:capacity.length?capacity.reduce((a,b)=>a+b,0):null,detail:`Maximum pax recorded for ${capacity.length}/${parents.length} tours${capacity.length<parents.length?'; total is partial':''}.`},{key:'booking',label:'Booking Deadline',value:next||null,detail:next?`${next<today?'Last deadline has passed.':'Next booking deadline.'} ${deadlines.length} dated tours. Open tour details.`:'No booking deadline recorded.'},completion(related,'Tour Readiness')];
 }
 return {metrics,parentIds:parents.map(p=>p.record.id),scope:focused?'Selected record · all activities':'All records · before workspace filters'};
}
export function activeFilterCount(types:string[],selected:Record<string,string[]|null>,assignment:string[]|null,assigners:string[]|null){return Object.entries(selected).filter(([key,v])=>types.includes(key.split(':')[0])&&v!==null).length+Number(assignment!==null)+Number(assigners!==null);}
