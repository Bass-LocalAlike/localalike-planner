import {value,type Dataset,type Entry,type Source} from './model';
export type TaskLinkState='linked'|'standalone'|'not_loaded'|'unavailable'|'ambiguous';
export function taskLinkSource(type:string):Source|undefined{return ({content:'Planner',project:'Project',exhibition:'Exhibition'} as const)[type.trim().toLowerCase() as 'content'|'project'|'exhibition'];}
/** Resolve only exact saved references; never infer replacements from titles. */
export function taskLinkState(data:Dataset,entry:Entry):TaskLinkState{
 const table=data.tables.Tracker;if(entry.source!=='Tracker'||!table)return 'not_loaded';
 if(value(table,entry.record,'Work key'))return 'not_loaded';
 if(!['Related Record Type','Content Reference / Planner Row'].every(name=>table.schema.headers.some(h=>h.trim().toLowerCase()===name.toLowerCase())))return 'not_loaded';
 const type=value(table,entry.record,'Related Record Type').trim(),id=value(table,entry.record,'Content Reference / Planner Row').trim();
 if(!id&&['','general','branding'].includes(type.toLowerCase()))return 'standalone';
 const source=taskLinkSource(type);if(!source||!id)return 'unavailable';
 const rows=data.tables[source]?.rows;if(!rows)return 'not_loaded';
 const count=rows.filter(r=>r.id===id).length;if(count===1)return 'linked';if(count>1)return 'ambiguous';
 return data.taskLinkStates?.[entry.record.id]==='linked'?'not_loaded':data.taskLinkStates?.[entry.record.id]||'unavailable';
}
export function taskLinkContext(data:Dataset){const table=data.tables.Tracker;if(!table)return {};return Object.fromEntries(table.rows.map(record=>[record.id,taskLinkState({...data,taskLinkStates:undefined},{source:'Tracker',record} as Entry)]));}
