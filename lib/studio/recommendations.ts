import {addDays,relationship,value,type Dataset,type Entry} from './model';
export type TaskDraft={key:string;title:string;stage:string;assignee:string;start:string;deadline:string;selected:boolean;requestId:string;addedId?:string;error?:string};
const templates={
 Content:[['Prepare caption and brief',-7],['Design',-5],['Review and approve',-2],['Publish',0]],
 Projects:[['Confirm brief and objectives',-14],['Prepare activity/content plan',-7],['Review readiness and launch',0],['Summarize results',7]],
 Exhibitions:[['Confirm registration and booking',-30],['Prepare booth/materials',-14],['Arrange logistics and staffing',-7],['Check setup',-1],['Follow up leads and summarize results',7]],
 'Join-Tour':[['Confirm tour details and booking link',-21],['Prepare promotional content',-14],['Publish promotion',-10],['Check bookings before departure',-2],['Collect feedback and results',3]]
} as const;
export function suggestTasks(data:Dataset,parent:Entry):TaskDraft[]{
 if(parent.category==='Tasks')return [];
 const table=data.tables[parent.source]!,tracker=data.tables.Tracker;
 const owner=value(table,parent.record,'Owner'),people=tracker?.schema.fields.find(f=>f.name==='Assigned To')?.options||[];
 const anchor=parent.category==='Projects'?parent.end:parent.start;
 const stages=tracker?.schema.fields.find(f=>f.name==='Workflow Stage')?.options;
 return templates[parent.category].map(([title,offset],index)=>({key:String(index),title:`${title} — ${parent.title}`,stage:stages?.length?stages.find(s=>title.toLowerCase().includes(s.toLowerCase()))||'':title,assignee:people.includes(owner)?owner:'',start:'',deadline:anchor?addDays(anchor,offset):'',selected:true,requestId:crypto.randomUUID()}));
}
export function taskChanges(data:Dataset,parent:Entry,draft:TaskDraft){
 const table=data.tables.Tracker;if(!table)throw new Error('Task source is unavailable');
 const reference=relationship(parent),values:Record<string,string>={'Task Description':draft.title,'Workflow Stage':draft.stage,'Assigned To':draft.assignee,'Start Date':draft.start,'Deadline':draft.deadline,'Related Record Type':reference.type,'Content Reference / Planner Row':reference.id,'Sequence':String(Number(draft.key)+1),Status:table.schema.fields.find(f=>f.name==='Status')?.options?.find(s=>s==='Not Started')||''};
 return Object.fromEntries(Object.entries(values).filter(([name,v])=>v&&table.schema.fields.some(f=>f.name===name&&f.editable&&!f.formulaControlled&&!f.id)));
}
