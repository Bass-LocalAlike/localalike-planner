import {taskProjectId} from './project-scope';
import {value,type Category,type Dataset,type Entry} from './model';
export type Selections=Record<string,string[]|null>;
export const FILTER_FIELDS:Record<Category,Array<{label:string;field:string;multiple?:boolean}>>={
 Content:[{label:'Creator',field:'Creator IDs',multiple:true},{label:'Project',field:'Project'},{label:'Platform',field:'Platform',multiple:true},{label:'Content Type',field:'Content Type'},{label:'Ads',field:'No Ads'}],
 Tasks:[{label:'Responsible',field:'Assigned To'},{label:'Status',field:'Status'},{label:'Type',field:'Related Record Type'}],
 Projects:[{label:'Project Type',field:'Project Type'},{label:'Status',field:'Status'},{label:'Owner',field:'Owner'}],
 Exhibitions:[{label:'Event Type',field:'Project Type'},{label:'Status',field:'Status'},{label:'Owner',field:'Owner'}],
 'Join-Tour':[{label:'Status',field:'Status'},{label:'Owner',field:'Owner'}]
};
export const filterKey=(category:Category,field:string)=>`${category}:${field}`;
export function parts(current:string,multiple=false){return multiple?current.split(',').map(v=>v.trim()).filter(Boolean):[current.trim()];}
export function passesFilters(data:Dataset,entry:Entry,selections:Selections,assignment:string[]|null,assigners:string[]|null){
 const table=data.tables[entry.source]!;
 if(entry.source==='Planner'){const selected=selections['Content:Creator involvement'];if(selected!=null&&!selected.some(s=>s==='With linked creators'?!!value(table,entry.record,'Creator IDs').trim():s==='UGC deliverable-linked'?!!value(table,entry.record,'UGC Deliverable ID').trim():false))return false;}
 if(entry.category==='Tasks'){const ids=selections['Tasks:Project ID'];if(ids!==null&&ids!==undefined&&!ids.includes(taskProjectId(data,entry)))return false;}
 if(!FILTER_FIELDS[entry.category].every(field=>{const selected=selections[filterKey(entry.category,field.field)];if(entry.category==='Tasks'&&field.field==='Related Record Type'&&selected!=null){const raw=value(table,entry.record,field.field);if(raw==='Project'){const id=taskProjectId(data,entry),p=data.tables.Project,rows=p?.rows.filter(r=>r.id===id);const isTour=p&&rows?.length===1&&value(p,rows[0],'Project Type').trim().toLowerCase()==='join tour';return selected.includes(isTour?'Join Tour':'Project');}}return selected==null||parts(value(table,entry.record,field.field),field.multiple).some(v=>selected.includes(v))||(!value(table,entry.record,field.field)&&selected.includes(''));}))return false;
 if(table.schema.headers.includes('Assigned by')){const name=value(table,entry.record,'Assigned by').trim();if(assignment!==null&&!assignment.includes(name?'Assigned by others':'Not assigned by others'))return false;if(assigners!==null&&!assigners.includes(name))return false;}
 return true;
}
