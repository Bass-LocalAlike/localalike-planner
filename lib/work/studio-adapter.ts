import {workspaceOverview} from '@/lib/studio/workspace-overview';
import type {StudioData} from '@/app/studio/use-studio';
import type {Source,Table} from '@/lib/studio/model';
import type {WorkFeed} from './model';
/** Read-only projection. Original identity and editor links never become Sheet row identities. */
export function workStudioData(feed:WorkFeed,email:string):StudioData{
 const headers=['Task Description','Topic / Campaign','Project Name','Event / Exhibition Name','Project Type','Status','Prior/Status','Assigned To','Assigned Email','Owner','Deadline','Publish Date','Start Date','End Date','Workflow Stage','Original ID','Source workspace','Work key','Request ID','Original assigner','Sending department','Receiving department','Represented department','Original source','Responsibility','Original reference','Platform'];
 const tables:StudioData['tables']={};
 for(const item of feed.items){const source:Source=item.kind==='marketing.Content'?'Planner':['marketing.Projects','marketing.Join-Tour'].includes(item.kind)?'Project':item.kind==='marketing.Exhibitions'?'Exhibition':'Tracker';
 const table:Table=tables[source]||(tables[source]={sheet:source,schema:{headers,fields:headers.map((name,i)=>({name,column:i+1,editable:false}))},rows:[]});
 const presentation=item.kind.startsWith('marketing.')?item.presentation:undefined;
 const card=source==='Planner'?item.postCard:undefined;
 const data:Record<string,string>={'Platform':card?.platform||'','Responsibility':item.responsibility||'execution','Original reference':item.originalRef||item.key,'Task Description':item.title,'Topic / Campaign':item.title,'Project Name':item.title,'Event / Exhibition Name':item.title,'Project Type':item.kind==='marketing.Join-Tour'?'Join Tour':'Project',Status:presentation?.label||item.status,'Prior/Status':presentation?.label||item.status,'Assigned To':item.owner,'Assigned Email':item.ownerEmail||'',Owner:item.owner,Deadline:item.start,'Publish Date':item.start,'Start Date':item.start,'End Date':item.end,'Workflow Stage':item.label,'Original ID':item.source.id,'Source workspace':item.source.href,'Work key':item.key,'Request ID':item.requestId||'','Original assigner':item.origin?.submittedBy||'','Sending department':item.origin?.senderDepartment||'','Receiving department':item.department,'Represented department':item.origin?.representation.kind==='department'?item.origin.representation.department:'','Original source':item.origin?.source?item.origin.source.system+' · '+item.origin.source.kind+' · '+item.origin.source.id:''};
 table.rows.push({...(item.aiAgent?{aiAgent:item.aiAgent}:{}),plan:card?.plan,unscheduledPosts:card?.unscheduledPosts,presentation,taskProgress:item.kind.startsWith('marketing.')?item.taskProgress:undefined,participants:item.kind.startsWith('marketing.')?item.participants:undefined,id:'VIEW-'+encodeURIComponent(item.key),row:table.rows.length+2,values:headers.map(h=>data[h]||'')});
 }
 const metricTables=Object.fromEntries(Object.entries(tables).map(([key,t])=>[key,{...t!,rows:t!.rows.filter(r=>r.values[headers.indexOf('Responsibility')]==='execution')}])) as StudioData['tables'];
 const metricData={tables:metricTables,completedStatuses:['done','completed','posted','published','cancelled','canceled','closed','archived'],syncedAt:feed.observedAt};
 return {...(feed.counts?{overview:{...workspaceOverview(metricData,'Tasks'),scope:'Execution tasks only; follow-ups and reviews are separate responsibilities.'}}:{}),tables,completedStatuses:['done','completed','posted','published','cancelled','canceled','closed','archived'],syncedAt:feed.observedAt,permissions:Object.fromEntries(Object.keys(tables).map(s=>[s,{view:true,edit:false}])),currentUser:{email},assigneeNames:[],workFeed:feed} as StudioData;
}

/** Preserve original source row numbers, schema, permissions and write behavior. */
export function mergeNativeTasks(base:StudioData|null,native:StudioData|null):StudioData|null{
 if(!base||!native?.tables.Tracker)return base;
 const extra=native.tables.Tracker,current=base.tables.Tracker;if(!current)return {...base,tables:{...base.tables,Tracker:extra},permissions:{...base.permissions,Tracker:{view:true,edit:false}}};
 const headers=[...current.schema.headers,...extra.schema.headers.filter(h=>!current.schema.headers.includes(h))];
 return {...base,tables:{...base.tables,Tracker:{...current,schema:{headers,fields:[...current.schema.fields,...headers.slice(current.schema.headers.length).map((name,i)=>({name,column:current.schema.headers.length+i+1,editable:false}))]},rows:[...current.rows.map(r=>({...r,values:[...r.values,...headers.slice(r.values.length).map(()=> '')]})),...extra.rows.map(r=>({...r,row:-1,values:headers.map(h=>{const i=extra.schema.headers.indexOf(h);return i<0?'':r.values[i]||'';})}))]}},assigneeNames:[...(base.assigneeNames||[]),base.currentUser?.email||'']};
}
