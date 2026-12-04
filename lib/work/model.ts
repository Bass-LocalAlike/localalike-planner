import {isoDate,entries,value,type Dataset} from '../studio/model';
import {demo,type MasterTable} from '../sales-master/model';
import {isMyTask} from '../studio/task-owner';
export type WorkDepartment='executive'|'marketing'|'central'|'sales'|'operations'|'projects';
export type WorkItem={origin?:import('../assignments/model').IntakeRequest['origin'];requestId?:string;key:string;kind:string;label:string;department:WorkDepartment;title:string;status:string;owner:string;ownerEmail?:string;start:string;end:string;source:{system:string;table:string;id:string;href:string};parent?:{table:string;id:string}};
export type WorkSource={id:string;label:string;state:'ready'|'unavailable';count:number};
export type WorkFeed={items:WorkItem[];sources:WorkSource[];scope:string;observedAt:string};
export function workDate(raw:string){const date=isoDate(raw||'');return date;}
const range=(start:string,end='')=>{const a=workDate(start),b=workDate(end);return {start:a,end:a&&(b>=a?b:a)||''};};
export function marketingWork(data:Dataset):WorkItem[]{return entries(data).map(e=>{const t=data.tables[e.source]!,get=(name:string)=>value(t,e.record,name);const owner=e.source==='Tracker'?get('Assigned To'):get('Owner')||get('Assigned To');return {key:'marketing:'+e.source+':'+e.record.id,kind:'marketing.'+e.category,label:e.category==='Projects'?'Marketing project':e.category==='Tasks'?'Marketing task':e.category==='Content'?'Content':e.category,department:'marketing',title:e.title,status:e.status,owner,ownerEmail:get('Assigned Email'),...range(e.start,e.end),source:{system:'Marketing',table:e.source,id:e.record.id,href:'/studio?item='+encodeURIComponent(e.source+':'+e.record.id)},...(e.source==='Tracker'&&get('Content Reference / Planner Row')?{parent:{table:get('Related Record Type'),id:get('Content Reference / Planner Row')}}:{})};});}
export function masterWork(tables:Record<string,MasterTable>,area:'sales'|'itineraries'|'operations'|'projects'):WorkItem[]{
 const names=area==='sales'?['SALES PIPELINE']:area==='itineraries'?['ITINERARY BOARD']:['TOUR OPERATIONS','TASKS & FOLLOWUPS'];
 return names.flatMap(table=>(tables[table]?.rows||[]).filter(r=>!demo(r)).map(r=>{const v=r.values,booking=table==='SALES PIPELINE'?r.id:v['Booking ID'],base=area==='sales'?'/pipeline':area==='itineraries'?'/operations-itinerary':area==='projects'?'/project-performance':'/operation',kind=table==='SALES PIPELINE'?'booking':table==='ITINERARY BOARD'?'itinerary':table==='TOUR OPERATIONS'?'tour':'followup';
 return {key:'sales-master:'+table+':'+r.id,kind:'sales-master.'+kind,label:{booking:'Sales booking',itinerary:'Itinerary',tour:'Tour operation',followup:'Follow-up'}[kind],department:area==='sales'?'sales':area==='projects'?'projects':'operations',title:v['Project / Inquiry']||v['Itinerary Title']||v['Trip Name']||v.Task||r.id,status:v['Current Stage']||v['Operation Stage']||v.Status||'',owner:table==='SALES PIPELINE'?v['Sales Owner']||'':table==='ITINERARY BOARD'?v['Draft Owner']||'':table==='TOUR OPERATIONS'?v['OP Owner']||'':v.Owner||'',...range(table==='ITINERARY BOARD'?v['Draft Due']:table==='TASKS & FOLLOWUPS'?v['Due Date']:v['Trip Start'],table==='TASKS & FOLLOWUPS'||table==='ITINERARY BOARD'?'':v['Trip End']),source:{system:'Sales & Operations',table,id:r.id,href:base+(booking?'?booking='+encodeURIComponent(booking):'')},...(booking&&table!=='SALES PIPELINE'?{parent:{table:'SALES PIPELINE',id:booking}}:{})} satisfies WorkItem;
 }));
}
export function personalWork(items:WorkItem[],email:string,names:readonly string[]){return items.filter(item=>isMyTask(item.ownerEmail||'',item.owner,email,names));}
/** Type-specific statuses remain visible; only unambiguous terminal states are archived. */
export function finishedWork(item:WorkItem){return /^(completed|done|posted|published|cancelled|canceled|ended|closed|retired|archived|reimbursed)$/i.test(item.status.trim())||/^Closed:/i.test(item.status.trim());}
export function uniqueWork(items:WorkItem[]){return [...new Map(items.map(item=>[item.key,item])).values()];}
export function filterWork(items:WorkItem[],query:string,kind:string,status:'active'|'all'|'finished',date=''){const q=query.trim().toLowerCase();return items.filter(item=>(!kind||item.kind===kind)&&(status==='all'||finishedWork(item)===(status==='finished'))&&(!date||!!item.start&&item.start<=date&&item.end>=date)&&(!q||[item.title,item.status,item.owner,item.source.id,item.label,item.parent?.id].join(' ').toLowerCase().includes(q))).sort((a,b)=>(a.start||'9999').localeCompare(b.start||'9999')||a.title.localeCompare(b.title));}

/** Actual task domains; owning a project/booking does not turn it into a task. */
export function isTaskWork(item:WorkItem){return ['marketing.Tasks','work.task','sales-master.followup'].includes(item.kind);}
