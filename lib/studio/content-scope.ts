import {value,type Dataset,type Entry} from './model';
/** Studio is content production; relationship references remain exact saved values. */
export function inContentStudio(data:Dataset,entry:Entry){
 if(entry.source==='Planner')return true;
 const table=data.tables.Tracker;
 return entry.source==='Tracker'&&!!table&&value(table,entry.record,'Related Record Type').trim().toLowerCase()==='content'&&!!value(table,entry.record,'Content Reference / Planner Row').trim();
}
