import {type Dataset,type Source,type Table} from '@/lib/studio/model';
import type {SharedView} from '@/lib/sharing/presentation';
/** Build the familiar UI from server-selected values only. No source reads or relationship expansion. */
export function studioProjection(view:SharedView):Dataset{
 const groups:Partial<Record<Source,Array<{id:string;values:Record<string,string>}>>>={};
 for(const item of view.items){const source:Source|undefined=item.type==='marketing.Planner'?'Planner':item.type==='marketing.Tracker'?'Tracker':item.type.startsWith('marketing.Project')?'Project':undefined;if(!source)continue;(groups[source]??=[]).push({id:item.recordId,values:item.values});}
 const tables:Dataset['tables']={};for(const [source,items]of Object.entries(groups)){const headers=Array.from(new Set(items.flatMap(i=>Object.keys(i.values))));tables[source as Source]={sheet:source as Source,schema:{headers,fields:headers.map((name,i)=>({name,column:i+1,editable:false}))},rows:items.map((item,row)=>({id:item.id,row:row+1,values:headers.map(h=>item.values[h]||'')}))} as Table;}
 return {tables,syncedAt:'',completedStatuses:['done','completed','posted','published']};
}
