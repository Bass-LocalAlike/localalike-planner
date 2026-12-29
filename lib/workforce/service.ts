import {validateSupervision,canAnswerQuestion,type SupervisionMember,type Supervision} from './supervision';
import {answerNext,questionRecords} from './questions';
import {ACTIVITY_TTL_MS,MEETING_TTL_MS,activeSession,controlStamp,openMeeting,finishSession,type ActivityPhase} from './activity';
import {agentEnabled,controlTask,isOwner} from './controls';
import {directoryContacts,requestContact,COORDINATOR_SENDER} from './email';
import {advance,decode,encode,isSpecialist,PROFILES,text,safeUrl,type Assignment,type ProfileId} from './model';
import {isAccountable,ASSIGNEE_ACTIONS,ASSIGNEE_REFUSAL} from './accountable';
import {validDate,value,type Dataset,type Table} from '../studio/model';
export class WorkforceConflict extends Error {readonly status=409;}
type Call=(body:Record<string,unknown>)=>Promise<unknown>;
export type Command={supervision?:Supervision;questionRoute?:import('./model').QuestionRoute;startDate?:string;nextTaskAction?:string;answerAt?:string;answerReason?:string;lateConsequence?:string;answerSourceUrl?:string;nextAction?:string;waitingOwner?:string;handoffTaskId?:string;handoffReceiptId?:string;handoffProfile?:ProfileId;disposition?:'withdrawn'|'cancelled'|'superseded';replacementRef?:string;replacementTaskId?:string;quickReview?:import('./brief').AgentBrief;sessionId?:string;phase?:ActivityPhase;meetingTaskId?:string;meetingId?:string;participants?:ProfileId[];action:string;enabled?:boolean;purpose?:'definition_review';questionRef?:string;id?:string;requestId:string;expectedRemarks?:string;profile?:ProfileId;title?:string;brief?:string;deadline?:string;parentSource?:'Planner'|'Project';parentId?:string;assignee?:string;text?:string;url?:string;requestDepartment?:string;ciSourceUrl?:string;qualityDecision?:string;providerMessageId?:string;providerThreadId?:string;recipientEmail?:string;senderEmail?:string;emailKind?:string};
export async function saveAssignment(call:Call,body:Command,actor:string,canReadParent:(source:string,id:string)=>Promise<boolean>,at=new Date().toISOString(),policy:{agentPrincipal?:boolean;canConfigure?:boolean;members?:SupervisionMember[];canRespond?:(email:string,source:string,id:string)=>Promise<boolean>}={}){
 // An Admin decides like the main account. canConfigure is checked by the caller and is never set for an agent.
 const admin=isOwner(actor)||policy.canConfigure===true;
 if(policy.agentPrincipal&&['approve','revise','answer','question_agree','question_snooze','question_more','complete','cancel','supersede','setAgent','setSupervision'].includes(body.action))throw Error('Agent execution cannot make human decisions or configure authority.');
 if(!/^[A-Za-z0-9._:-]{8,100}$/.test(body.requestId||''))throw Error('A stable request ID is required.');
 const data=await call({action:'v4.studio',sheets:['Tracker'],currentUserEmail:actor}) as Dataset;
 const table=data.tables.Tracker;if(!table)throw Error('Task source unavailable.');
 const hashBytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(Object.entries(body).sort(([a],[b])=>a.localeCompare(b)))));
 const requestHash=Array.from(new Uint8Array(hashBytes)).map(n=>n.toString(16).padStart(2,'0')).join('');
 for(const row of table.rows){const previous=(()=>{const a=decode(value(table,row,'Remarks'));return [...(a?.events||[]),...(a?.activityReceipts||[])].find(e=>e.requestId===body.requestId);})();if(previous){const source=value(table,row,'Related Record Type')==='Project'?'Project':value(table,row,'Related Record Type')==='Content'?'Planner':'';if(!source||!await canReadParent(source,value(table,row,'Content Reference / Planner Row')))throw Error('Source project access required for this task.');if(previous.actor!==actor||previous.requestHash!==requestHash)throw Error('Request ID already used for different work.');const a=decode(value(table,row,'Remarks'))!;return {ok:true,id:row.id,replayed:true,...(body.action==='answer'?{answerReceipt:answerNext(a,body.questionRef||'')}:{} )};}}
 let changes:Record<string,string>,expectedValues:Record<string,string>|undefined,journalRow:import('../studio/model').RecordRow|undefined;
 let writeId=body.action==='assign'?undefined:body.id;
 if(body.action==='chat'){
  const root=table.rows.find(r=>r.id===body.id),rootAssignment=root&&decode(value(table,root,'Remarks'));
  if(!root||!rootAssignment||rootAssignment.conversationRootId||!/^Standing (?:charter|duty)\b/i.test(value(table,root,'Task Description')))throw Error('Refresh the standing conversation before sending.');
  const related=value(table,root,'Related Record Type'),source=related==='Project'?'Project':related==='Content'?'Planner':'';
  if(!source||!await canReadParent(source,value(table,root,'Content Reference / Planner Row')))throw Error('Conversation project access required.');
  const continuations=table.rows.filter(r=>{const a=decode(value(table,r,'Remarks'));return a?.conversationRootId===root.id&&a.profile===rootAssignment.profile;}).sort((a,b)=>(decode(value(table,b,'Remarks'))!.events.at(-1)?.at||'').localeCompare(decode(value(table,a,'Remarks'))!.events.at(-1)?.at||''));
  const currentRow=continuations[0]||root; journalRow=currentRow;const raw=value(table,currentRow,'Remarks'),current=decode(raw)!;
  const next=advance(current,'message',body,actor,at);Object.assign(next.events[next.events.length-1],{requestId:body.requestId,requestHash});
  try{changes={Remarks:encode(next,currentRow.workforceRevision?Number.MAX_SAFE_INTEGER:28000)};expectedValues={Remarks:raw};writeId=currentRow.id;}
  catch(error){
   if(!(error instanceof Error)||!error.message.startsWith('Task history is full.'))throw error;
   const assignment:Assignment={version:1,profile:rootAssignment.profile,conversationRootId:root.id,state:'queued',events:[{at,actor,action:'message',text:text(body.text,3000),requestId:body.requestId,requestHash}]};
   changes={'Task Description':'Chat continuation · '+rootAssignment.profile,'Task Brief':'Conversation continues from '+root.id+'. Retain original history and standing scope; no separate business assignment.', 'Assigned To':value(table,root,'Assigned To'),'Related Record Type':related,'Content Reference / Planner Row':value(table,root,'Content Reference / Planner Row'),Remarks:encode(assignment)};
   const initial=table.schema.fields.find(f=>f.name==='Status')?.options?.find(s=>s==='Not Started');if(initial)changes.Status=initial;
   writeId=undefined;
  }
 }else if(body.action==='assign'){
  if(body.profile&&isSpecialist(body.profile)&&!agentEnabled(body.profile,controlTask(queue(table))?.assignment))throw Error('Complete supervision and enable this specialist before assigning work.');
  if(!PROFILES.some(p=>p.id===body.profile))throw Error('Select an AI profile.');
  if(!['Planner','Project'].includes(body.parentSource||'')||!body.parentId||!await canReadParent(body.parentSource!,body.parentId))throw Error('Select an accessible saved content or project record.');
  const directory=await call({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:true}) as {headers?:string[];schema?:{headers:string[]};rows:Array<{values:string[]}>;total?:number};
  const contacts=directoryContacts(directory);
  if(!body.assignee||contacts.filter(person=>person.name===body.assignee).length!==1)throw Error('Choose an existing accountable team member.');
  if(!body.deadline||!validDate(body.deadline)||!body.startDate||!validDate(body.startDate)||body.startDate>body.deadline)throw Error('Set a valid start date and delivery deadline.');text(body.nextTaskAction,500);
  const assignment:Assignment={version:1,profile:body.profile!,state:'queued',events:[{at,actor,action:'assign',requestId:body.requestId,requestHash,text:'Assignment queued; no automated pickup has been verified.'}]};
  if(body.requestDepartment){if(body.profile!=='coordinator')throw Error('Data requests belong to the Team Coordinator.');if(!body.deadline)throw Error('A data request needs a deadline.');assignment.request={department:text(body.requestDepartment,100),recipient:body.assignee,stage:'requested'};}
  if(body.purpose){if(body.purpose!=='definition_review')throw Error('Invalid assignment purpose.');assignment.purpose=body.purpose;}
  if(body.profile==='quality'&&body.purpose!=='definition_review'){const ci=safeUrl(body.ciSourceUrl);if(!ci)throw Error('Link the current CI before assigning a quality review.');assignment.ciSourceUrl=ci;}
  changes={'Task Description':text(body.title,200),'Task Brief':text(body.brief,6000),'Assigned To':body.assignee,'Related Record Type':body.parentSource==='Planner'?'Content':'Project','Content Reference / Planner Row':body.parentId,Remarks:encode(assignment)};
  assignment.planning={startDate:body.startDate!,deliveryDate:body.deadline!,nextAction:body.nextTaskAction!,dateSource:'owner-set',proposedBy:actor,acceptedBy:actor};changes.Remarks=encode(assignment);if(table.schema.fields.some(f=>f.name==='Start Date'&&f.editable&&!f.formulaControlled))changes['Start Date']=body.startDate!;if(body.deadline)changes.Deadline=body.deadline;
  const initial=table.schema.fields.find(f=>f.name==='Status')?.options?.find(s=>s==='Not Started');if(initial)changes.Status=initial;
 }else{
  const row=table.rows.find(r=>r.id===body.id);journalRow=row;if(!row)throw Error('Task unavailable.');
  const parentSource=value(table,row,'Related Record Type')==='Project'?'Project':value(table,row,'Related Record Type')==='Content'?'Planner':'';if(!parentSource||!await canReadParent(parentSource,value(table,row,'Content Reference / Planner Row')))throw Error('Source project access required for this task.');
  const raw=value(table,row,'Remarks'),current=decode(raw);if(!current)throw Error('This is not a workforce assignment.');
  if(body.expectedRemarks!==(row.workforceRevision||raw)&&body.expectedRemarks!==raw)throw new WorkforceConflict('This task changed. Your draft is kept. Review the refreshed question before sending again.');
  if((current.lifecycle&&current.lifecycle.state!=='waiting'||current.state==='approved'||/^(completed|done|cancelled|canceled|superseded|archived)$/i.test(value(table,row,'Status')))&&!['message','summarize','complete','setAgent','setSupervision','meeting_close','activity_end'].includes(body.action))throw Error('This work is in History. Retain the record instead of restarting or changing its decisions.');
  if(body.action==='question_close'&&body.disposition!=='withdrawn'&&!admin)throw Error('Only an Admin may cancel or supersede a decision.');
  // A question is withdrawn by the person who asked it. Anyone else needs an Admin.
  if(body.action==='question_close'&&!admin){const asked=questionRecords(current).find(q=>q.ref===body.questionRef);if(asked&&asked.event.actor.trim().toLowerCase()!==actor.trim().toLowerCase())throw Error('Only the person who asked this question, or an Admin, can withdraw it.');}
  // Work is started, paused, handed on and returned by the person it is assigned to, not by anyone who can edit tasks.
  if((ASSIGNEE_ACTIONS as readonly string[]).includes(body.action)&&!admin){const assignedEmail=value(table,row,'Assigned Email'),directory=assignedEmail.trim()?null:await call({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:true}) as Parameters<typeof directoryContacts>[0];if(!isAccountable({assignee:value(table,row,'Assigned To'),assignedEmail},directory?directoryContacts(directory):[],actor))throw Error(ASSIGNEE_REFUSAL);}
  if(body.action==='question_close'&&body.disposition==='superseded'&&!questionRecords(current).some(q=>q.ref===body.replacementRef&&q.ref!==body.questionRef))throw Error('Link the existing replacement question.');
  if(body.action==='recordEmailSent'){const directory=await call({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:true}) as Parameters<typeof directoryContacts>[0],contact=requestContact(value(table,row,'Assigned To'),directoryContacts(directory));if(!contact||current.request?.recipient!==contact.name||body.recipientEmail!==contact.email||body.senderEmail!==COORDINATOR_SENDER)throw Error('Email evidence must match the current unique planner recipient and Bass sender.');}
  if(['answer','question_agree','question_snooze','question_more'].includes(body.action)&&!admin&&!canAnswerQuestion(current,body.questionRef||'',actor))throw Error('Only the requested respondent can answer this question.');
  if(['approve','revise','complete','cancel','supersede'].includes(body.action)&&!admin)throw Error('Only an Admin can answer, agree deadlines or approve this work.');
  if(body.action==='wait'){const directory=await call({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:true}) as Parameters<typeof directoryContacts>[0];if(!body.waitingOwner||directoryContacts(directory).filter(p=>p.name===body.waitingOwner).length!==1)throw Error('Choose a uniquely verified existing person to wait on.');}
  if(body.action==='handoff'){const target=queue(table).find(t=>t.id===body.handoffTaskId),receipt=target?.assignment.events.find(e=>e.requestId===body.handoffReceiptId&&e.action==='message'&&e.text.startsWith('Decision from '+body.id+'/'+body.questionRef+':'));if(!target||target.id===body.id||!receipt||!target.parentId||!target.parentSource||!await canReadParent(target.parentSource,target.parentId))throw Error('Save the exact decision message on an accessible existing recipient task first.');if(body.handoffProfile!==target.assignment.profile)throw Error('Recipient agent must match the saved handoff task.');}
  if(body.action==='supersede'&&!queue(table).some(t=>t.id===body.replacementTaskId&&t.id!==body.id))throw Error('Choose an existing replacement task.');
  const control=controlTask(queue(table));
  if(['question_pickup','handoff','start','submit','followup','receive','verify','recordEmailSent','activity_start','activity_heartbeat','meeting_open'].includes(body.action)&&!agentEnabled(current.profile,control?.assignment))throw Error('This agent is off. Existing work is retained; turn it on before execution.');
  if(['ask','question_route'].includes(body.action)&&body.questionRoute){const route=body.questionRoute;if(!policy.canRespond||!await policy.canRespond(route.respondent,parentSource,value(table,row,'Content Reference / Planner Row')))throw Error('The respondent needs existing task and source access. No access is granted by routing.');body={...body,questionRoute:{respondent:route.respondent.trim().toLowerCase(),why:text(route.why,1000),waitingWork:text(route.waitingWork,1000),nextAction:text(route.nextAction,500),ownerVisibility:control?.assignment.supervision?.[current.profile]?.owner||''}};}
  if(body.action==='approve'&&questionRecords(current).some(q=>['open','clarifying'].includes(q.status)&&q.route?.waitingWork))throw Error('Resolve the linked blocking questions before approving this deliverable.');
  let next:Assignment;
  if(body.action.startsWith('activity_')){
   if(!['activity_start','activity_heartbeat','activity_end'].includes(body.action))throw Error('Unsupported activity action.');
   if(current.profile==='video')throw Error('Archived roles cannot report live activity.');
   next={...current,events:[...current.events]};const now=Date.parse(at),stamp=controlStamp(control?.assignment,current.profile),old=current.activity;
   if(body.action==='activity_end'){
    if(!old||old.id!==body.sessionId||old.actor!==actor)throw Error('Only this session reporter may end the session.');finishSession(next,at);
   }else{
    const phase=body.phase||'working';if(!['working','thinking','meeting'].includes(phase))throw Error('Select a supported activity phase.');
    if(phase!=='meeting'&&current.state!=='working')throw Error('Record actual work started before reporting live work.');
    if(current.state==='approved')throw Error('Approved work cannot start a live session.');
    if(phase==='meeting'){
     const invitation=queue(table).find(t=>t.id===body.meetingTaskId),m=invitation&&openMeeting(invitation.assignment,now);
     if(!m||m.id!==body.meetingId||!m.participants.includes(current.profile))throw Error('This agent has no open invitation to that meeting.');
    }
    if(body.action==='activity_heartbeat'&&(!old||old.id!==body.sessionId||old.actor!==actor||!activeSession(current,now,stamp)))throw Error('Session expired or changed. Start a fresh session for work actually continuing.');
    if(body.action==='activity_start'){
     if(activeSession(current,now,stamp))throw Error('A live session is already active on this task.');
     const other=queue(table).find(t=>t.id!==body.id&&t.assignment.profile===current.profile&&activeSession(t.assignment,now,stamp));if(other)throw Error('End this agent’s other session first: '+other.id);
    }
    next.activity={id:body.action==='activity_start'?body.requestId:old!.id,actor,phase,startedAt:body.action==='activity_start'?at:old!.startedAt,heartbeatAt:at,expiresAt:new Date(now+ACTIVITY_TTL_MS).toISOString(),controlStamp:stamp,...(phase==='meeting'?{meetingTaskId:body.meetingTaskId,meetingId:body.meetingId}:{})};
   }
   next.activityReceipts=[...(current.activityReceipts||[]),{requestId:body.requestId,requestHash,actor}].slice(-16);
   if(body.action!=='activity_heartbeat')next.events.push({at,actor,action:body.action,text:body.action==='activity_end'?'Live session ended. Saved work and approvals remain unchanged.':'Reporter began '+next.activity!.phase+' on this task. Heartbeats expire after three minutes.',requestId:body.requestId,requestHash});
  }else if(body.action==='meeting_open'||body.action==='meeting_close'){
   if(!admin||current.profile!=='coordinator')throw Error('Only an Admin can open or close a meeting on a Coordinator task.');
   next={...current,events:[...current.events]};
   if(body.action==='meeting_open'){
    if(queue(table).some(t=>openMeeting(t.assignment,Date.parse(at))))throw Error('Close the existing meeting before opening another.');
    const invited=body.participants;if(!invited?.length||invited.length>9||new Set(invited).size!==invited.length||invited.some(id=>!PROFILES.some(p=>p.id===id)||!agentEnabled(id,control?.assignment)))throw Error('Choose unique, enabled agents.');
    next.meeting={id:body.requestId,actor,openedAt:at,expiresAt:new Date(Date.parse(at)+MEETING_TTL_MS).toISOString(),participants:invited,agenda:text(body.text,1800)};
   }else{if(!current.meeting||current.meeting.id!==body.meetingId)throw Error('This meeting changed. Refresh first.');next.meeting={...current.meeting,closedAt:at};}
   next.events.push({at,actor,action:body.action,text:body.action==='meeting_open'?'Meeting opened. Invited agents: '+body.participants!.join(', ')+'. Agenda: '+next.meeting!.agenda:'Meeting closed. Saved messages and work remain.',requestId:body.requestId,requestHash});
  }else if(body.action==='setSupervision'){
   if(!policy.canConfigure||control?.id!==body.id||!PROFILES.some(p=>p.id===body.profile))throw Error('Existing administrator authority and the team control record are required.');
   const config=validateSupervision(body.supervision,policy.members||[],actor,at),previous=current.supervision?.[body.profile!];
   next={...current,supervision:{...current.supervision,[body.profile!]:config},events:[...current.events,{at,actor,action:'setSupervision',text:body.profile+' supervision updated. Previous: '+JSON.stringify(previous||null)+'. Current: '+JSON.stringify(config)+'. Existing access and approval authority unchanged.'}]};
  }else if(body.action==='setAgent'){
   if(!admin)throw Error('Only an Admin can switch agents on or off.');
   if(control?.id!==body.id||!PROFILES.some(p=>p.id===body.profile)||typeof body.enabled!=='boolean')throw Error('Refresh the team control record.');
   if(body.enabled&&body.profile&&isSpecialist(body.profile)){
    const config=current.supervision?.[body.profile];
    if(config?.status!=='active'||!config.backup||config.backup===config.owner||!config.escalateTo)throw Error('Set active supervision with distinct owner, backup and escalation routing first.');
   }
   if(body.enabled&&!current.supervision?.[body.profile!]?.owner)throw Error('Choose a primary human owner before enabling new agent responsibilities.');
   next={...current,agentControls:{...current.agentControls,[body.profile!]:body.enabled},events:[...current.events,{at,actor,action:'setAgent',text:body.profile+' turned '+(body.enabled?'on':'off')+'. Scope and final approval boundaries remain unchanged.'}]};
  }else next=advance(current,body.action,body,actor,at);if(body.action==='submit'&&next.deliverable){next.deliverable.producer=policy.agentPrincipal?'agent':'human';next.reviewCheckpoint={at:body.answerAt?new Date(body.answerAt).toISOString():new Date(Date.parse(at)+86400000).toISOString(),proposedBy:actor,kind:'proposed',reason:body.answerReason||'Proposed next-day review checkpoint; human agreement is not recorded.'};}if(!body.action.startsWith('activity_'))Object.assign(next.events[next.events.length-1],{requestId:body.requestId,requestHash});changes={Remarks:encode(next,row.workforceRevision?Number.MAX_SAFE_INTEGER:48000)};expectedValues={Remarks:raw};
 }
 for(const field of Object.keys(changes)){const schema=table.schema.fields.find(f=>f.name===field);if(!schema?.editable||schema.formulaControlled)throw Error('Task field is unavailable for safe editing: '+field);}
 // Migrated journals use atomic database revisions/receipts; task creation keeps
 // the existing locked source write and permanent relationship validation.
 const result=await call({...(journalRow?.workforceRevision?{workforceRevision:journalRow.workforceRevision,workforceBaseRaw:journalRow.workforceBaseRaw,workforceFingerprint:requestHash}:{}),action:'v4.writeRecord',sheet:'Tracker',id:writeId,changes,expectedValues,requestId:body.requestId,actorEmail:actor}) as Record<string,unknown>;if(body.action==='answer'){const current=decode(changes.Remarks)!;return {...result,answerReceipt:answerNext(current,body.questionRef||'')};}return result;
}
export function queue(table:Table){return table.rows.flatMap(row=>{const raw=value(table,row,'Remarks'),assignment=decode(raw);return assignment?[{id:row.id,parentId:value(table,row,'Content Reference / Planner Row'),parentSource:value(table,row,'Related Record Type')==='Project'?'Project':value(table,row,'Related Record Type')==='Content'?'Planner':undefined,title:value(table,row,'Task Description'),brief:value(table,row,'Task Brief'),deadline:value(table,row,'Deadline'),assignee:value(table,row,'Assigned To'),assignedEmail:value(table,row,'Assigned Email'),taskStatus:value(table,row,'Status'),raw:row.workforceRevision||raw,assignment}]:[];});}
