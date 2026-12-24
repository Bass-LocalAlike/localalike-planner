import {bangkokDay} from './content-plan';
import {nextDeadline} from './publishing-schedule';
export type Source='Planner'|'Tracker'|'Project'|'Exhibition';
export type Category='Content'|'Tasks'|'Projects'|'Exhibitions'|'Join-Tour';
export type Field={name:string;column:number;editable:boolean;id?:boolean;derived?:boolean;formulaControlled?:boolean;type?:string;multiple?:boolean;options?:string[]};
export type RecordRow={projectCategoryId?:string;projectSubcategoryId?:string;projectDepartment?:string;importantDates?:import('../projects/important-dates').ImportantDate[];kpiHighlight?:import('../projects/important-dates').KpiHighlight|null;approval?:import('../approvals/model').ApprovalView;aiAgent?:import('../workforce/model').ProfileId;unscheduledPosts?:ReturnType<typeof import("./content-plan").contentPlan>['posts'];plan?:ReturnType<typeof import("./content-plan").contentPlan>;presentation?:{label:string;tone:string;quiet:boolean};taskProgress?:{completed:number;total:number};participants?:ReturnType<typeof import('./participants').participantProgress>;workforceRevision?:string;workforceBaseRaw?:string;row:number;id:string;values:string[];rawDates?:Record<string,string>};
export type Table={sheet:Source;schema:{headers:string[];fields:Field[]};rows:RecordRow[]};
export type Dataset={categoryCatalog?:Array<{id:string;name:string;order:number;parent?:string;department?:string;icon?:string}>;taskLinkStates?:Record<string,import('./task-links').TaskLinkState>;sharedView?:boolean;tables:Partial<Record<Source,Table>>;completedStatuses:string[];syncedAt:string};
export type Entry={key:string;source:Source;category:Category;record:RecordRow;title:string;status:string;start:string;end:string;dateField?:string;milestones?:{field:string;label:string;date:string;icon?:string;color?:string}[];milestone?:boolean;dateMarker?:boolean};
export const CATEGORIES:Category[]=['Content','Tasks','Projects','Exhibitions','Join-Tour'];
export const SOURCES:Source[]=['Planner','Tracker','Project','Exhibition'];
// Column lookup runs for every record on every screen update, so the position of each header is
// worked out once per header list and once per spelling of a field name, not on every call.
const headerIndexes=new WeakMap<readonly string[],{size:number;byHeader:Map<string,number>;byName:Map<string,number>}>();
export function headerIndex(headers:readonly string[],name:string){
 let cached=headerIndexes.get(headers);
 if(!cached||cached.size!==headers.length){const byHeader=new Map<string,number>();headers.forEach((header,index)=>{const key=header.trim().toLowerCase();if(!byHeader.has(key))byHeader.set(key,index);});cached={size:headers.length,byHeader,byName:new Map()};headerIndexes.set(headers,cached);}
 let index=cached.byName.get(name);
 if(index===undefined){index=cached.byHeader.get(name.trim().toLowerCase())??-1;if(cached.byName.size<2000)cached.byName.set(name,index);}
 return index;
}
export function value(table:Table,row:RecordRow,name:string){const i=headerIndex(table.schema.headers,name);return i<0?'':String(row.values[i]||'');}
export function isoDate(input:string):string{
 const s=input.trim();if(/^\d{4}-\d{2}-\d{2}$/.test(s))return validDate(s)?s:'';
 const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(m){const date=`${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`;return validDate(date)?date:'';}
 if(/^\d{1,2} [A-Za-z]{3,9} \d{4}$/.test(s)){const d=new Date(s+' 12:00:00');if(!Number.isNaN(d.getTime()))return iso(d);}
 return '';
}
export function validDate(s:string){const d=new Date(s+'T12:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;}
export function iso(d:Date){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function addDays(date:string,days:number){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+days);return iso(d);}
export function dateLabel(s:string){const date=isoDate(s);return date?new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):s||'Unscheduled';}
export const EXHIBITION_TYPES=['Exhibition','Trade Fair','Conference Booth','Community Fair','Roadshow','Pop-Up Booth'];
export function projectCategory(type:string):Category|null {const normalized=type.trim().toLowerCase();return normalized==='long-term partnership'?null:normalized==='join tour'?'Join-Tour':EXHIBITION_TYPES.some(t=>t.toLowerCase()===normalized)?'Exhibitions':'Projects';}
export function entries(data:Dataset):Entry[]{return SOURCES.flatMap(source=>{const table=data.tables[source];if(!table)return [];return table.rows.filter(record=>source!=='Project'||projectCategory(value(table,record,'Project Type'))!==null).map(record=>{
 const get=(name:string)=>value(table,record,name);
 const category:Category=source==='Planner'?'Content':source==='Tracker'?'Tasks':source==='Exhibition'?'Exhibitions':projectCategory(get('Project Type'))!;
 const title=get(source==='Planner'?'Topic / Campaign':source==='Tracker'?'Task Description':source==='Project'?'Project Name':'Event / Exhibition Name');
 const dateField=source==='Planner'?'Publish Date':source==='Tracker'?'Deadline':get('Start Date')?'Start Date':category==='Join-Tour'?'Departure Date':'Start Date';
 const owed=record.plan&&nextDeadline(record.plan.posts);
 const start=(owed?bangkokDay(owed.at):record.plan?.dates[0])||record.rawDates?.[dateField]?.slice(0,10)||isoDate(get(dateField));
 const end=get('Work key')&&get('End Date')?isoDate(get('End Date'))||start:source==='Project'&&dateField==='Start Date'||source==='Exhibition'?record.rawDates?.['End Date']?.slice(0,10)||isoDate(get('End Date'))||start:start;
 const milestones=(source==='Project'||source==='Exhibition'?['Start Date','End Date',source==='Exhibition'?'Registration Deadline':'Booking Deadline','Departure Date']:[]).flatMap(field=>{const date=record.rawDates?.[field]?.slice(0,10)||isoDate(get(field));return validDate(date)?[{field,label:field==='Start Date'?'Start':field==='End Date'?'End':field==='Departure Date'?'Departure':field==='Registration Deadline'?'Registration closes':'Booking closes',date}]:[];}).concat((record.importantDates||[]).filter(d=>validDate(d.date)).map(d=>({field:'important:'+d.id,label:d.title,date:d.date,icon:d.icon,color:d.color})));
 return {milestones,key:source+':'+record.id+':'+record.row,source,category,record,title:title||record.id,status:get(source==='Planner'?'Prior/Status':'Status'),start,end:end>=start?end:start,dateField};
 });});}
export function onDate(entry:Entry,date:string){return !!entry.start&&entry.start<=date&&(entry.end||entry.start)>=date;}
export function relationship(entry:Entry){return {type:entry.source==='Planner'?'Content':entry.source==='Exhibition'?'Exhibition':'Project',id:entry.record.id};}
export function linkedTasks(data:Dataset,parent:Entry){const table=data.tables.Tracker;if(!table||!parent.record.id)return [];const ref=relationship(parent);return table.rows.filter(row=>value(table,row,'Related Record Type').trim().toLowerCase()===ref.type.toLowerCase()&&value(table,row,'Content Reference / Planner Row').trim()===ref.id).sort((a,b)=>{const x=Number(value(table,a,'Sequence')),y=Number(value(table,b,'Sequence'));return (x>0?x:Infinity)-(y>0?y:Infinity)||a.row-b.row;});}
export function progress(data:Dataset,parent:Entry){const table=data.tables.Tracker,rows=linkedTasks(data,parent).filter(row=>table&&!/^cancell?ed$/i.test(value(table,row,'Status').trim()));const completed=rows.filter(row=>table&&data.completedStatuses.includes(value(table,row,'Status').toLowerCase())).length;return {total:rows.length,completed};}
export function moveDates(entry:Entry,target:string){if(!entry.start||!validDate(target))throw new Error('A confirmed source date is required');const difference=Math.round((Date.parse(target+'T12:00:00Z')-Date.parse(entry.start+'T12:00:00Z'))/86400000);const field=entry.dateField||(entry.source==='Planner'?'Publish Date':entry.source==='Tracker'?'Deadline':entry.category==='Join-Tour'?'Departure Date':'Start Date');return {...{[field]:target},...(field==='Start Date'&&entry.end?{'End Date':addDays(entry.end,difference)}:{})};}

export function milestoneEntries(items:Entry[]){return items.flatMap(entry=>{const grouped=new Map<string,NonNullable<Entry['milestones']>>();for(const milestone of entry.milestones||[]){if(entry.end>entry.start&&['Start Date','End Date'].includes(milestone.field))continue;grouped.set(milestone.date,[...(grouped.get(milestone.date)||[]),milestone]);}return Array.from(grouped,([date,milestones])=>({...entry,key:entry.key+':milestone:'+date,start:date,end:date,milestones,dateMarker:true,milestone:!(entry.start===entry.end&&entry.start===date)}));});}
