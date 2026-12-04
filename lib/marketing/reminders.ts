import {randomUUID} from 'node:crypto';
import {entries,type Dataset} from '../studio/model';
import {taskLate,todayInBangkok} from '../studio/actions';
import {taskWorkflow} from '../studio/workflow';
import {fallbackDraft} from '../studio/reminders';
import {fingerprint} from './store.mjs';
import {marketingDatabase} from './database';
import type postgres from 'postgres';
import {executeMarketingAction} from './engine.mjs';
const setup='Email delivery needs a verified sender connection. Reminder drafts and history are stored in Local Alike Supabase. No email has been sent.';
function delivery(){const url=process.env.MARKETING_REMINDER_DELIVERY_URL,secret=process.env.MARKETING_REMINDER_DELIVERY_SECRET;if(!url||!secret)return null;const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||/script\.google\.com$|sheets\.googleapis\.com$/.test(parsed.hostname))throw Error('Unexpected reminder delivery destination');return {url,secret};}
async function context(tx:postgres.TransactionSql,taskId:string,waitingId:string,actor:string,properties:Record<string,string>){
 const defs=await tx`select table_name,definition from marketing_runtime.table_definitions where dataset_id='live'`,records=await tx`select table_name,source_position,cell_values from marketing_runtime.records where dataset_id='live' order by table_name,source_position`;
 const state=Object.fromEntries(defs.map(d=>[d.table_name,{...d.definition,rows:[]}])) as Record<string,any>;for(const r of records)state[r.table_name].rows[r.source_position]=r.cell_values;
 const data=executeMarketingAction(state,{action:'v4.studio',sheets:['Planner','Tracker','Project'],currentUserEmail:actor},{properties}).result as unknown as Dataset,all=entries(data),matches=all.filter(e=>e.source==='Tracker'&&e.record.id===taskId);
 if(matches.length!==1||!taskLate(data,matches[0].record))throw Error('This task is no longer overdue or its ID is not unique. Refresh before notifying.');
 const waiting=waitingId?all.find(e=>e.source==='Tracker'&&e.record.id===waitingId):undefined;if(waitingId&&(!waiting||!taskWorkflow(data,waiting).previous.some(e=>e.record.id===taskId)))throw Error('The previous-task relationship changed. Refresh before notifying.');
 const directory=executeMarketingAction(state,{action:'v4.teamDirectory'},{properties}).result as unknown as {people:Array<{name:string;email:string}>};
 return fallbackDraft(data,matches[0],waiting,directory.people,todayInBangkok());
}
export async function marketingReminder(body:Record<string,unknown>){
 const sql=marketingDatabase(),actor=String(body.actorEmail||'').toLowerCase();if(!/^\S+@\S+\.\S+$/.test(actor))throw Error('Authenticated requester required');
 if(body.action==='v4.reminderPreview')return sql.begin(async tx=>{
  const [c]=await tx`select ready,writes_enabled,properties from marketing_runtime.datasets where id='live' for update`;if(!c?.ready||!c.writes_enabled)throw Error('Reminder migration is being verified.');
  const task=String(body.taskId||''),waiting=String(body.waitingId||''),draft=await context(tx,task,waiting,actor,c.properties),id=randomUUID();let assigner:{name?:string;email?:string}|null=null;try{assigner=JSON.parse(c.properties['LA_TASK_ASSIGNER_'+task]||'null');}catch{}
  const [record]=await tx`select cell_values from marketing_runtime.records where dataset_id='live' and table_name='Tracker' and record_id=${task}`;
  const prior=await tx`select state,sent_at,actor from marketing_runtime.reminder_outbox where task=${task} order by created_at desc limit 1`,uncertain=prior.some(p=>['sending','unknown'].includes(p.state));
  const payload={...draft,draftId:id,assignerName:assigner?.name||'',assignerEmail:assigner?.email||'',sendingAvailable:!!delivery()&&!uncertain,lastNotified:prior[0]?.sent_at?.toISOString()||'',lastNotifiedBy:prior[0]?.actor||'',setupMessage:uncertain?'A previous send is unconfirmed. Review its delivery before sending another reminder.':delivery()?draft.to?'':'Assign an owner/email first.':setup};
  await tx`insert into marketing_runtime.reminder_drafts(id,actor,task,binding,payload,expires_at) values(${id},${actor},${task},${fingerprint(record?.cell_values)},${tx.json(payload)},now()+interval '15 minutes')`;
  return {ok:true,...payload};
 });
 if(body.action!=='v4.sendReminder')throw Error('Unsupported reminder action');
 const sender=delivery();if(!sender)throw Error(setup);
 const request=String(body.requestId||''),hash=fingerprint(body);if(!/^[a-zA-Z0-9_:-]{16,200}$/.test(request))throw Error('A permanent request ID is required');
 const prepared=await sql.begin(async tx=>{
  const [c]=await tx`select ready,writes_enabled,properties from marketing_runtime.datasets where id='live' for update`;if(!c?.ready||!c.writes_enabled)throw Error('Reminder saves are paused. Keep the original request.');
  const [prior]=await tx`select * from marketing_runtime.reminder_outbox where request_id=${request}`;if(prior){if(prior.actor!==actor||prior.fingerprint!==hash)throw Error('Request ID reused with different data');if(prior.state==='sent')return {replayed:true,sentAt:prior.sent_at.toISOString()};throw Error('This send is unconfirmed. Review its delivery before retrying.');}
  const [draft]=await tx`select * from marketing_runtime.reminder_drafts where id=${String(body.draftId||'')} and actor=${actor} and expires_at>now()`;if(!draft)throw Error('Draft expired. Open a fresh reminder preview.');
  const [record]=await tx`select cell_values from marketing_runtime.records where dataset_id='live' and table_name='Tracker' and record_id=${draft.task}`;if(!record||fingerprint(record.cell_values)!==draft.binding)throw Error('Task changed. Review a fresh reminder draft.');
  const current=await context(tx,draft.task,String(draft.payload.waitingId||''),actor,c.properties),assigner=current.team?.find(p=>p.email.toLowerCase()===String(draft.payload.assignerEmail||body.assignerEmail||'').toLowerCase());if(!assigner)throw Error('Choose the actual task assigner before sending.');
  const subject=String(body.subject||''),message=String(body.body||'');if(!subject.startsWith('[No-Reply]')||/[\r\n]/.test(subject)||subject.length>250||!message.trim()||message.length>15000||!current.to)throw Error('Review the subject, message and recipient.');
  const [last]=await tx`select state,created_at from marketing_runtime.reminder_outbox where task=${draft.task} order by created_at desc limit 1`;if(last&&(['sending','unknown'].includes(last.state)||Date.now()-last.created_at.getTime()<60000))throw Error('Review the previous reminder before sending another.');
  const payload={requestId:request,from:draft.payload.from,to:current.to,replyTo:assigner.email,subject,body:message};
  await tx`insert into marketing_runtime.reminder_outbox(request_id,actor,task,fingerprint,state,payload) values(${request},${actor},${draft.task},${hash},'sending',${tx.json(payload)})`;return {payload};
 });
 if('replayed'in prepared)return {ok:true,...prepared};
 try{const response=await fetch(sender.url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+sender.secret,'Idempotency-Key':request},body:JSON.stringify(prepared.payload),signal:AbortSignal.timeout(20000)});const result=await response.json() as {ok?:boolean};if(!response.ok||result.ok!==true)throw Error('Delivery was not confirmed');const sentAt=new Date();await sql`update marketing_runtime.reminder_outbox set state='sent',sent_at=${sentAt} where request_id=${request} and state='sending'`;return {ok:true,sentAt:sentAt.toISOString()};}
 catch{await sql`update marketing_runtime.reminder_outbox set state='unknown' where request_id=${request} and state='sending'`;throw Error('Sending was not confirmed. Review delivery history before sending again.');}
}
