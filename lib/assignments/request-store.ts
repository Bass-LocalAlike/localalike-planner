import {executionTask,taskInsert,type ExecutionTask} from './execution';
import {pageAccess} from '@/lib/access';
import type {WorkDatabase} from './database-types';
import {env} from 'cloudflare:workers';
import {createHash} from 'node:crypto';
import {createIntake,transitionIntake,type IntakeRequest,type Authority,type Command} from './model';
import type {RequestContext} from './request-context';
import {briefQuestions,type RequestBrief} from './brief';
import {reviewWriteFence,HeadPolicyError} from './head-store';
import {verifyRequestSource} from './request-sources';
export class RequestError extends Error{constructor(message:string,public status=400){super(message);}}
export type SavedRequest=IntakeRequest&{createdAt:string;updatedAt:string;historyHasMore?:boolean};
type Row={id:string;sender:string;department:string;state:string;revision:number;payload:string;created_at:string;updated_at:string};
let ready:Promise<unknown>|undefined;
export async function database():Promise<WorkDatabase>{if(process.env.SALES_STORAGE_PROVIDER==='supabase'){const {assignmentDatabase}=await import('./database');return assignmentDatabase();}if(!env.DB)throw new RequestError('Request storage is unavailable.',503);const db=env.DB;ready??=db.batch([
 db.prepare('CREATE TABLE IF NOT EXISTS execution_tasks (id TEXT PRIMARY KEY,request_id TEXT NOT NULL UNIQUE,owner TEXT NOT NULL,department TEXT NOT NULL,status TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)'),
 db.prepare('CREATE TABLE IF NOT EXISTS execution_task_receipts(mutation TEXT PRIMARY KEY,actor TEXT NOT NULL,fingerprint TEXT NOT NULL,entity TEXT NOT NULL,revision INTEGER NOT NULL,details_json TEXT NOT NULL,recorded_at TEXT NOT NULL)'),
 db.prepare('CREATE TABLE IF NOT EXISTS assignment_requests (id TEXT PRIMARY KEY,sender TEXT NOT NULL,department TEXT NOT NULL,state TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)'),
 db.prepare('CREATE INDEX IF NOT EXISTS assignment_requests_sender ON assignment_requests(sender,updated_at DESC,id)'),
 db.prepare('CREATE INDEX IF NOT EXISTS assignment_requests_incoming ON assignment_requests(department,state,updated_at DESC,id)'),
 db.prepare('CREATE TABLE IF NOT EXISTS assignment_request_receipts (mutation TEXT PRIMARY KEY,actor TEXT NOT NULL,fingerprint TEXT NOT NULL,entity TEXT NOT NULL,revision INTEGER NOT NULL,recorded_at TEXT NOT NULL)'),
 db.prepare('CREATE TABLE IF NOT EXISTS assignment_request_events (entity TEXT NOT NULL,revision INTEGER NOT NULL,mutation TEXT NOT NULL UNIQUE,actor TEXT NOT NULL,action TEXT NOT NULL,fingerprint TEXT NOT NULL,text TEXT NOT NULL,details_json TEXT NOT NULL,recorded_at TEXT NOT NULL,PRIMARY KEY(entity,revision))'),
 ]);try{await ready;}catch(e){ready=undefined;throw e;}return db as unknown as WorkDatabase;}
const norm=(email:string)=>email.trim().toLowerCase();
function canonical(v:unknown):string{if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';if(v&&typeof v==='object')return '{'+Object.keys(v).filter(k=>(v as Record<string,unknown>)[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical((v as Record<string,unknown>)[k])).join(',')+'}';return JSON.stringify(v);}
const hash=(value:unknown)=>createHash('sha256').update(canonical(value)).digest('hex');
function unpack(row:Row):SavedRequest{const r=JSON.parse(row.payload) as IntakeRequest;if(r.id!==row.id||r.origin.submittedBy!==row.sender||r.origin.receivingDepartment!==row.department||r.state!==row.state||r.revision!==row.revision)throw new RequestError('Request data needs reconciliation.',503);return {...r,events:[],createdAt:row.created_at,updatedAt:row.updated_at};}
export async function listRequests(actor:string,incoming:readonly string[]|null,cursor?:{at:string;id:string}){const db=await database();if(incoming!==null&&!incoming.length)return {requests:[],nextCursor:null};const clause=incoming===null?'sender=?':'state<>\'draft\' AND department IN ('+incoming.map(()=>'?').join(',')+')',params=incoming===null?[norm(actor)]:[...incoming],after=cursor?' AND (updated_at<? OR (updated_at=? AND id<?))':'';const result=await db.prepare('SELECT * FROM assignment_requests WHERE '+clause+after+' ORDER BY updated_at DESC,id DESC LIMIT 26').bind(...params,...(cursor?[cursor.at,cursor.at,cursor.id]:[])).all<Row>();const rows=result.results||[],page=rows.slice(0,25),last=page.at(-1);return {requests:page.map(unpack),nextCursor:rows.length>25&&last?{at:last.updated_at,id:last.id}:null};}
export async function readRequest(id:string,authority:Authority){const db=await database(),row=await db.prepare('SELECT * FROM assignment_requests WHERE id=?').bind(id).first<Row>();if(!row||row.sender!==norm(authority.actor.email)&&(row.state==='draft'||!authority.visibleDepartments.includes(row.department as never)))throw new RequestError('Request unavailable.',404);const request=unpack(row),history=await db.prepare('SELECT mutation,actor,action,fingerprint,text,recorded_at FROM assignment_request_events WHERE entity=? ORDER BY revision DESC LIMIT 201').bind(id).all<{mutation:string;actor:string;action:string;fingerprint:string;text:string;recorded_at:string}>();request.events=(history.results||[]).slice(0,200).reverse().map(e=>({requestId:e.mutation,actor:e.actor,action:e.action,fingerprint:e.fingerprint,at:e.recorded_at,...(e.text?{text:e.text}:{})}));request.historyHasMore=(history.results||[]).length>200;return request;}
export async function saveRequest(body:Record<string,unknown>,authority:Authority,context:RequestContext){const db=await database(),actor=norm(authority.actor.email),id=body.id,mutation=body.mutationId,expected=body.expectedRevision,action=body.action;
 if(authority.actor.kind!=='human'||typeof id!=='string'||!/^REQ-[A-Za-z0-9-]{8,80}$/.test(id)||typeof mutation!=='string'||!/^[-a-zA-Z0-9]{16,100}$/.test(mutation)||!Number.isInteger(expected)||Number(expected)<0||!['create','edit_draft','submit','withdraw','prepare','respond','accept','decline','execute'].includes(String(action)))throw new RequestError('Check the request and retry identity.');
 const fingerprint=hash({actor,body}),previous=await db.prepare('SELECT actor,fingerprint,entity,revision FROM assignment_request_receipts WHERE mutation=?').bind(mutation).first<{actor:string;fingerprint:string;entity:string;revision:number}>();if(previous){if(previous.actor!==actor||previous.fingerprint!==fingerprint||previous.entity!==id)throw new RequestError('Retry the original save unchanged.',409);return {ok:true,id,revision:previous.revision,replayed:true};}
 const row=await db.prepare('SELECT * FROM assignment_requests WHERE id=?').bind(id).first<Row>();if(row&&row.sender!==actor&&(!['prepare','accept','decline','execute'].includes(String(action))||row.state==='draft'||!authority.acceptDepartments.includes(row.department as never)))throw new RequestError('Request unavailable.',404);if((row?.revision||0)!==expected||action==='create'&&row||action!=='create'&&!row)throw new RequestError('This request changed. Refresh before saving.',409);
 if(['create','edit_draft'].includes(String(action))&&(!body.brief||typeof body.brief!=='object'||Array.isArray(body.brief)))throw new RequestError('Complete the request brief.');
 if(row&&['department','representation','source'].some(k=>body[k]!==undefined))throw new RequestError('Original sender, department and source cannot be changed. Start a new draft.');
 if(!['create','edit_draft'].includes(String(action))&&body.brief!==undefined)throw new RequestError('Save the draft before submitting its stored brief.');
 const now=new Date().toISOString();let request:IntakeRequest;let task:ExecutionTask|undefined;let details:unknown={};
 try{
  if(action==='create'){
   request=createIntake({id,department:body.department as never,representation:(body.representation||{kind:'personal'}) as never,brief:body.brief as RequestBrief,source:body.source as IntakeRequest['origin']['source']},authority);await verifyRequestSource(request.origin.source);request.revision=1;details={origin:request.origin,brief:request.brief};
  }else{const before=unpack(row!);if(action==='edit_draft'){if(before.state!=='draft')throw new RequestError('The submitted brief is immutable. Clarifications will be recorded separately.',409);const validated=createIntake({id,department:before.origin.receivingDepartment,representation:before.origin.representation,brief:body.brief as RequestBrief,source:before.origin.source},authority);request={...before,brief:validated.brief,revision:before.revision+1,events:[]};details={brief:validated.brief};}
   else{if(action==='submit'){if(briefQuestions(before.brief).length)throw new RequestError('Complete the outcome and deliverables before submitting.');if(!context.routingAvailable)throw new RequestError('Department routing could not be verified. Keep the draft and retry.',503);if(!context.receivingDepartments.includes(before.origin.receivingDepartment))throw new RequestError('Configure an active receiving head in Roles & Access before submitting.',409);await verifyRequestSource(before.origin.source);}
    if(action==='execute'){
     if(!authority.acceptDepartments.includes(before.origin.receivingDepartment))throw new RequestError('A receiving head must create the execution task.',403);
     if(!(await pageAccess(actor,'workspace.tasks')).edit)throw new RequestError('Enable My Tasks edit access for the receiving head in Roles & Access.',403);
     task=executionTask(before,actor,now);
     if(!(await pageAccess(task.ownerEmail,'workspace.tasks')).edit)throw new RequestError('Enable My Tasks edit access for the accepted owner before creating their task.',409);
     if(before.execution.length)throw new RequestError('This request already has linked execution work.',409);
    }
    const command={action:action==='execute'?'link_execution':action as Command['action'],...(task?{execution:{domain:'company.task' as const,id:task.id}}:{}),requestId:mutation,expectedRevision:Number(expected),prepared:body.prepared,text:body.text,ownerEmail:body.ownerEmail,agreedDate:body.agreedDate,scope:body.scope} as Command;
    const scopedAuthority=action==='accept'?{...authority,assignableOwners:(context.owners?.[before.origin.receivingDepartment]||[]).map(p=>p.email)}:authority;
    request=transitionIntake({...before,events:[]},command,scopedAuthority,now).request;
    details={...(request.prepared?{prepared:request.prepared}:{}),...(request.acceptance?{acceptance:request.acceptance}:{})};
   }
  }
 }catch(e){if(e instanceof RequestError)throw e;throw new RequestError(e instanceof Error?e.message:'Check the request.');}
 const eventText=request.events.at(-1)?.text||'';
 let fence:{sql:string;values:unknown[]}={sql:'1=1',values:[]};
 try{if(['prepare','accept','decline','execute'].includes(String(action)))fence=await reviewWriteFence(actor,request.origin.receivingDepartment);
 if(['accept','execute'].includes(String(action))&&request.acceptance){const ownerFence=await reviewWriteFence(request.acceptance.ownerEmail,request.origin.receivingDepartment);fence={sql:'('+fence.sql+') AND ('+ownerFence.sql+')',values:[...fence.values,...ownerFence.values]};}}
 catch(e){if(e instanceof HeadPolicyError)throw new RequestError(e.message,e.status);throw e;}
 const authorityFence=fence;
 const guard=async()=>{const row=await env.DB!.prepare('SELECT 1 ok WHERE '+authorityFence.sql).bind(...authorityFence.values).first();if(!row)throw new RequestError('Account or receiving authority changed. Refresh before saving.',409);};
 if(db.kind==='supabase')fence={sql:'1=1',values:[]};
 const revision=request.revision,payload=JSON.stringify({...request,events:[],createdAt:undefined,updatedAt:undefined,historyHasMore:undefined}),created=row?.created_at||now;if(payload.length>150000)throw new RequestError('Keep the request brief under the supported size.');
 const receipt=db.prepare('INSERT OR IGNORE INTO assignment_request_receipts(mutation,actor,fingerprint,entity,revision,recorded_at) SELECT ?,?,?,?,?,? WHERE '+(row?'EXISTS(SELECT 1 FROM assignment_requests WHERE id=? AND sender=? AND revision=?)':'NOT EXISTS(SELECT 1 FROM assignment_requests WHERE id=?)')+' AND '+fence.sql).bind(mutation,actor,fingerprint,id,revision,now,...(row?[id,row.sender,expected]:[id]),...fence.values);
 const head=row?db.prepare('UPDATE assignment_requests SET state=?,revision=?,payload=?,updated_at=? WHERE id=? AND sender=? AND revision=? AND EXISTS(SELECT 1 FROM assignment_request_receipts WHERE mutation=? AND fingerprint=?)').bind(request.state,revision,payload,now,id,row.sender,expected,mutation,fingerprint):db.prepare('INSERT INTO assignment_requests(id,sender,department,state,revision,payload,created_at,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM assignment_request_receipts WHERE mutation=? AND fingerprint=?)').bind(id,actor,request.origin.receivingDepartment,request.state,revision,payload,created,now,mutation,fingerprint);
 const statements=[receipt,head,...(task?[taskInsert(db,task,String(mutation),fingerprint)]:[]),db.prepare('INSERT OR IGNORE INTO assignment_request_events(entity,revision,mutation,actor,action,fingerprint,text,details_json,recorded_at) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM assignment_request_receipts WHERE mutation=? AND fingerprint=?)').bind(id,revision,mutation,actor,String(action),fingerprint,eventText,JSON.stringify(details),now,mutation,fingerprint)];
 if(db.kind==='supabase')await db.batch(statements,guard);else await db.batch(statements);
 const confirmed=await db.prepare('SELECT actor,fingerprint FROM assignment_request_receipts WHERE mutation=?').bind(mutation).first<{actor:string;fingerprint:string}>();if(!confirmed||confirmed.actor!==actor||confirmed.fingerprint!==fingerprint)throw new RequestError('This request changed. Refresh before saving.',409);return {ok:true,id,revision};}
