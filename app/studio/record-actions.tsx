'use client';
import {BarChart3,CheckCircle2,ClipboardPlus,ExternalLink,Pencil} from 'lucide-react';
import {completionValue,completed} from '@/lib/studio/actions';
import {value,type Entry} from '@/lib/studio/model';
import type {StudioData} from './use-studio';
import type {EditTarget} from './record-editor';
export default function RecordActions({entry,data,onOpen,onPerformance,onComplete}:{entry:Entry;data:StudioData;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void;onComplete:(entry:Entry)=>void}){
 const table=data.tables[entry.source]!,editable=data.permissions[entry.source]?.edit&&table.rows.filter(r=>r.id===entry.record.id).length===1;
 const folder=entry.source==='Exhibition'?value(table,entry.record,'Drive Folder / Documents'):'';
 const statusField=table.schema.fields.find(f=>f.name===(entry.source==='Planner'?'Prior/Status':'Status'));
 const workKey=value(table,entry.record,'Work key'),work=data.workFeed?.items.find(item=>item.key===workKey);
 const projectedTask=!!work&&work.source.system==='Marketing'&&work.source.table==='Tracker'&&work.responsibility!=='followup'&&work.responsibility!=='review';
 const canComplete=projectedTask||editable&&statusField?.editable&&!statusField.formulaControlled&&(entry.source==='Planner'?statusField.options?.includes('Posted')||!statusField.options?.length:!!completionValue(table));
 return <div className="studio-record-actions">
 <button className="studio-action-primary" onClick={()=>onOpen({source:entry.source,record:entry.record})}><Pencil/>{data.projectOnly?'Edit':entry.source==='Tracker'?'View task':editable?'Edit':'View details'}</button>
 {entry.source!=='Tracker'&&data.permissions.Tracker?.edit&&editable&&<button onClick={()=>onOpen({source:entry.source,record:entry.record,assign:true})}><ClipboardPlus/>Assign Task</button>}
 {entry.source==='Planner'&&onPerformance&&<button onClick={()=>onPerformance(entry)}><BarChart3/>Performance</button>}
 {entry.source==='Exhibition'&&/^https?:\/\//i.test(folder)&&<a href={folder} target="_blank" rel="noopener noreferrer"><ExternalLink/>Folder</a>}
 {entry.source!=='Planner'&&canComplete&&!completed(data,entry.status,entry.source)&&<button onClick={()=>onComplete(entry)}><CheckCircle2/>Mark Complete</button>}
 </div>;
}
