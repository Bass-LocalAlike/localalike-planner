import {closedTask,completionStatus,requiresExplicitTaskAction} from '../studio/workflow-order.mjs';
export const taskGroupFields=['Status','Related Record Type','Content Reference / Planner Row','Workflow Stage','Sequence'];
/** Explicit group action: task statuses only, exact membership/version, no parent publication. */
export function taskGroupPlan(data,body){
 if(!body.taskCompletionAllowed)throw Error('Task Tracker edit access is required.');
 if(!['Planner','Project'].includes(body.sheet)||!body.id||!['complete','cancel'].includes(body.taskGroup?.mode)||Object.keys(body.changes||{}).length)throw Error('Choose a saved parent and a task group action.');
 const parent=data.tables[body.sheet],parents=parent?.rows.filter(row=>row.id===body.id)||[];
 if(parents.length!==1)throw Error('The parent record is missing or duplicated.');
 if(body.sheet==='Project' && /^join[ -]?tours?$/i.test(String(parents[0].values[parent.schema.headers.indexOf('Project Type')]??'').trim()))throw Error('Manage individual tasks for historical tour records.');
 const table=data.tables.Tracker;if(!table)throw Error('Refresh the linked tasks first.');
 const read=(row,name)=>String(row.values[table.schema.headers.indexOf(name)]||'');
 const peers=table.rows.filter(row=>read(row,'Related Record Type').trim().toLowerCase()===(body.sheet==='Planner'?'content':'project')&&read(row,'Content Reference / Planner Row').trim()===body.id);
 const expected=body.taskGroup.expected;if(!Array.isArray(expected)||expected.length!==peers.length||new Set(expected.map(row=>row.id)).size!==peers.length)throw Error('Linked tasks changed. Refresh before continuing.');
 for(const row of peers){const old=expected.find(old=>old.id===row.id);if(!row.id||table.rows.filter(other=>other.id===row.id).length!==1||!old||taskGroupFields.some(name=>old.values?.[name]!==read(row,name)))throw Error('Linked tasks changed. Refresh before continuing.');}
 const active=peers.filter(row=>!closedTask(read(row,'Status')));
 if(body.taskGroup.mode==='complete'&&active.some(row=>requiresExplicitTaskAction(read,row)))throw Error('Complete required approval, verification, review or publishing tasks individually first.');
 const options=table.schema.fields.find(field=>field.name==='Status')?.options||[];
 const status=options.find(body.taskGroup.mode==='complete'?completionStatus:value=>/^cancell?ed$/i.test(value))||(!options.length?(body.taskGroup.mode==='complete'?'Completed':'Cancelled'):'');
 if(!status)throw Error('This task status is unavailable.');
 return active.map(row=>({id:row.id,changes:{Status:status},expectedValues:Object.fromEntries(taskGroupFields.map(name=>[name,read(row,name)]))}));
}
