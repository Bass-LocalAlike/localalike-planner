import {canMoveField} from './date-move';
import {value,type Entry,type Table} from './model';
import type {WorkFeed} from '../work/model';
/** Projection keys are lookup references, never writable row IDs. */
export function calendarMoveCandidate(table:Table|undefined,entry:Entry,feed?:WorkFeed){
 if(!table)return undefined;const key=value(table,entry.record,'Work key');if(!key)return undefined;
 const item=feed?.items.find(i=>i.key===key);
 if(item?.responsibility==='followup'||item?.responsibility==='review')return false;
 return key.startsWith('work.task:')||!!item&&item.source.system==='Marketing'&&['Planner','Tracker','Project','Exhibition'].includes(item.source.table);
}
export function calendarMoveFields(dragged:Entry,original:Entry,table:Table,projected:boolean){
 const fields=(dragged.milestones||[]).map(m=>projected&&m.field==='Start Date'?original.dateField||'Start Date':projected&&m.field==='End Date'&&original.end===original.start?original.dateField||'Start Date':m.field);
 return [...new Set(fields)].filter(field=>canMoveField(table,field));
}
