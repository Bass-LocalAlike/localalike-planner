import {agentEnabled,controlTask,isOwner} from './controls';
import {directoryContacts,requestContact,COORDINATOR_SENDER} from './email';
import {advance,decode,encode,PROFILES,text,safeUrl,type Assignment,type ProfileId} from './model';
import {validDate,value,type Dataset,type Table} from '../studio/model';
type Call=(body:Record<string,unknown>)=>Promise<unknown>;
export type Command={action:string;enabled?:boolean;purpose?:'definition_review';questionRef?:string;id?:string;requestId:string;expectedRemarks?:string;profile?:ProfileId;title?:string;brief?:string;deadline?:string;parentSource?:'Planner'|'Project';parentId?:string;assignee?:string;text?:string;url?:string;requestDepartment?:string;ciSourceUrl?:string;qualityDecision?:string;providerMessageId?:string;providerThreadId?:string;recipientEmail?:string;senderEmail?:string;emailKind?:string};
export async function saveAssignment(call:Call,body:Command,actor:string,canReadParent:(source:string,id:string)=>Promise<boolean>,at=new Date().toISOString()){
 if(!/^[A-Za-z0-9._:-]{8,100}$/.test(body.requestId||''))throw Error('A stable request ID is required.');
 const data=await call({action:'v4.studio',sheets:['Tracker'],currentUserEmail:actor}) as Dataset;
 const table=data.tables.Tracker;if(!table)throw Error('Task source unavailable.');
 const hashBytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(Object.entries(body).sort(([a],[b])=>a.localeCompare(b)))));
 const requestHash=Array.from(new Uint8Array(hashBytes)).map(n=>n.toString(16).padStart(2,'0')).join('');
 for(const row of table.rows){const previous=decode(value(table,row,'Remarks'))?.events.find(e=>e.requestId===body.requestId);if(previous){if(previous.actor!==actor||previous.requestHash!==requestHash)throw Error('Request ID already used for different work.');return {ok:true,id:row.id,replayed:true};}}
 let changes:Record<string,string>,expectedValues:Record<string,string>|undefined;
 if(body.action==='assign'){
  if(!PROFILES.some(p=>p.id===body.profile))throw Error('Select an AI profile.');
  if(!['Planner','Project'].includes(body.parentSource||'')||!body.parentId||!await canReadParent(body.parentSource!,body.parentId))throw Error('Select an accessible saved content or project record.');
  const directory=await call({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:true}) as {headers?:string[];schema?:{headers:string[]};rows:Array<{values:string[]}>;total?:number};
  const contacts=directoryContacts(directory);
  if(!body.assignee||contacts.filter(person=>person.name===body.assignee).length!==1)throw Error('Choose an existing accountable team member.');
  if(body.deadline&&!validDate(body.deadline))throw Error('Use a valid deadline.');
  const assignment:Assignment={version:1,profile:body.profile!,state:'queued',events:[{at,actor,action:'assign',requestId:body.requestId,requestHash,text:'Assignment queued; no automated pickup has been verified.'}]};
  if(body.requestDepartment){if(body.profile!=='coordinator')throw Error('Data requests belong to the Team Coordinator.');if(!body.deadline)throw Error('A data request needs a deadline.');assignment.request={department:text(body.requestDepartment,100),recipient:body.assignee,stage:'requested'};}
  if(body.purpose){if(body.purpose!=='definition_review')throw Error('Invalid assignment purpose.');assignment.purpose=body.purpose;}
  if(body.profile==='quality'&&body.purpose!=='definition_review'){const ci=safeUrl(body.ciSourceUrl);if(!ci)throw Error('Link the current CI before assigning a quality review.');assignment.ciSourceUrl=ci;}
  changes={'Task Description':text(body.title,200),'Task Brief':text(body.brief,6000),'Assigned To':body.assignee,'Related Record Type':body.parentSource==='Planner'?'Content':'Project','Content Reference / Planner Row':body.parentId,Remarks:encode(assignment)};
  if(body.deadline)changes.Deadline=body.deadline;
  const initial=table.schema.fields.find(f=>f.name==='Status')?.options?.find(s=>s==='Not Started');if(initial)changes.Status=initial;
 }else{
  const row=table.rows.find(r=>r.id===body.id);if(!row)throw Error('Task unavailable.');
  const raw=value(table,row,'Remarks'),current=decode(raw);if(!current)throw Error('This is not a workforce assignment.');
  if(body.expectedRemarks!==raw)throw Error('This task changed. Refresh before applying your update.');
  if(body.action==='recordEmailSent'){const directory=await call({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:true}) as Parameters<typeof directoryContacts>[0],contact=requestContact(value(table,row,'Assigned To'),directoryContacts(directory));if(!contact||current.request?.recipient!==contact.name||body.recipientEmail!==contact.email||body.senderEmail!==COORDINATOR_SENDER)throw Error('Email evidence must match the current unique planner recipient and Bass sender.');}
  if(body.action==='answer'&&!isOwner(actor))throw Error('Only the Marketing Lead can answer the daily inbox.');
  const control=controlTask(queue(table));
  if(['start','submit','followup','receive','verify','recordEmailSent'].includes(body.action)&&!agentEnabled(current.profile,control?.assignment))throw Error('This agent is off. Existing work is retained; turn it on before execution.');
  let next:Assignment;
  if(body.action==='setAgent'){
   if(!isOwner(actor))throw Error('Only the Marketing Lead can switch agents on or off.');
   if(control?.id!==body.id||!PROFILES.some(p=>p.id===body.profile)||typeof body.enabled!=='boolean')throw Error('Refresh the team control record.');
   next={...current,agentControls:{...current.agentControls,[body.profile!]:body.enabled},events:[...current.events,{at,actor,action:'setAgent',text:body.profile+' turned '+(body.enabled?'on':'off')+'. Scope and final approval boundaries remain unchanged.'}]};
  }else next=advance(current,body.action,body,actor,at);Object.assign(next.events[next.events.length-1],{requestId:body.requestId,requestHash});changes={Remarks:encode(next)};expectedValues={Remarks:raw};
 }
 for(const field of Object.keys(changes)){const schema=table.schema.fields.find(f=>f.name===field);if(!schema?.editable||schema.formulaControlled)throw Error('Task field is unavailable for safe editing: '+field);}
 // The existing locked write validates permanent relationships, optimistic values,
 // request replay and Tracker operation-log processing. Do not duplicate its journal.
 return call({action:'v4.writeRecord',sheet:'Tracker',id:body.action==='assign'?undefined:body.id,changes,expectedValues,requestId:body.requestId,actorEmail:actor});
}
export function queue(table:Table){return table.rows.flatMap(row=>{const raw=value(table,row,'Remarks'),assignment=decode(raw);return assignment?[{id:row.id,parentId:value(table,row,'Content Reference / Planner Row'),parentSource:value(table,row,'Related Record Type')==='Project'?'Project':value(table,row,'Related Record Type')==='Content'?'Planner':undefined,title:value(table,row,'Task Description'),brief:value(table,row,'Task Brief'),deadline:value(table,row,'Deadline'),assignee:value(table,row,'Assigned To'),taskStatus:value(table,row,'Status'),raw,assignment}]:[];});}
