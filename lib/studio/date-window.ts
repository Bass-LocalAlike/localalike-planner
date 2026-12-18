import {entries,relationship,value,validDate,type Dataset,type Entry,type Source} from './model';
export function monthBounds(month:string){const [year,number]=month.split('-').map(Number);return {start:`${month}-01`,end:`${month}-${new Date(year,number,0).getDate()}`};}
export function overlaps(entry:Entry,start:string,end:string){if(entry.record.plan)return entry.record.plan.dates.some(d=>d>=start&&d<=end);return (!!entry.start&&entry.start<=end&&(entry.end||entry.start)>=start)||!!entry.milestones?.some(m=>m.date>=start&&m.date<=end);}
// Context is retained for related-task counts and task-to-parent navigation, but excluded from the visible date-filtered list.
export function dateWindow(data:Dataset,start:string,end:string,unscheduled=false):Dataset{
 if(!unscheduled&&(!validDate(start)||!validDate(end)||start>end))throw new Error('Choose a valid start and end date');
 const all=entries(data),keep=new Set(all.filter(e=>unscheduled?!e.start&&!e.milestones?.length:overlaps(e,start,end)).map(e=>e.key));
 const tracker=data.tables.Tracker;
 if(tracker){
  for(const task of all.filter(e=>e.source==='Tracker'&&keep.has(e.key))){const type=value(tracker,task.record,'Related Record Type'),id=value(tracker,task.record,'Content Reference / Planner Row').trim();const source=type.trim().toLowerCase()==='content'?'Planner':type.trim().toLowerCase()==='exhibition'?'Exhibition':type.trim().toLowerCase()==='project'?'Project':undefined;all.filter(e=>e.source===source&&e.record.id===id).forEach(e=>keep.add(e.key));}
  const parents=all.filter(e=>e.source!=='Tracker'&&keep.has(e.key)).map(relationship);
  all.filter(e=>e.source==='Tracker').forEach(e=>{if(parents.some(p=>p.type.toLowerCase()===value(tracker,e.record,'Related Record Type').trim().toLowerCase()&&p.id===value(tracker,e.record,'Content Reference / Planner Row').trim()))keep.add(e.key);});
 }
 return {...data,tables:Object.fromEntries(Object.entries(data.tables).map(([source,table])=>[source,{...table,rows:table!.rows.filter(row=>keep.has(`${source}:${row.id}:${row.row}`))}])) as Dataset['tables']};
}
export function entryDateLabel(entry:Entry){return entry.start?entry.end&&entry.end!==entry.start?`${entry.start} → ${entry.end}`:entry.start:'Unscheduled';}

export function calendarOccurrences(all:Entry[]){
 return all.flatMap(item=>item.record.plan?item.record.plan.dates.map((day,i)=>({...item,start:day,end:day,key:i?item.key+'@'+day:item.key})): [item]);
}
