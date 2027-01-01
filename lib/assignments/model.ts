import {assignmentOptions} from './followup-policy';
import {createHash} from 'node:crypto';
import {validRequestDate,type RequestBrief} from './brief';
import {cleanTypeDetails} from './request-types';
import {isOwnRequest,OWN_REQUEST_REFUSAL} from './own-request';
export {isOwnRequest,OWN_REQUEST_REFUSAL};
export const REQUEST_DEPARTMENTS=['executive','marketing','central','sales','operations','projects','finance','local-aroi','local-alot'] as const;
export type Department=typeof REQUEST_DEPARTMENTS[number];
export type Actor={email:string;kind:'human'|'agent'|'workflow'};
/** Trusted server-derived authority; never deserialize this from a submitted form. */
export type Authority={actor:Actor;acceptDepartments:readonly Department[];coordinateDepartments:readonly Department[];visibleDepartments:readonly Department[];assignableOwners:readonly string[];representations:readonly {department:Department;authorizationRef:string}[]};
export type Representation={kind:'personal'}|{kind:'department';department:Department;authorizationRef:string};
export type ExecutionLink={domain:'company.task'|'marketing.task'|'marketing.content'|'marketing.project'|'company.project'|'sales.booking'|'operations.itinerary'|'operations.tour';id:string};
export type IntakeRequest={receivingHeads?:string[];id:string;revision:number;state:'draft'|'submitted'|'clarifying'|'awaiting_acceptance'|'accepted'|'declined'|'withdrawn';origin:{originalRequester?:string;senderDepartment?:Department;submittedBy:string;representation:Representation;receivingDepartment:Department;source?:{system:string;kind:string;id:string}};brief:RequestBrief;prepared?:{summary:string;deliverables:string;questions:string[];proposedOwner?:string;proposedDate?:string};acceptance?:{actor:string;at:string;ownerEmail:string;agreedDate:string;scope:string;approvalScope:'work-intake'};execution:Array<ExecutionLink&{requestId:string;submittedBy:string;representation:Representation}>;events:Array<{requestId:string;actor:string;at:string;action:string;fingerprint:string;text?:string}>};
export type Command={requestId:string;expectedRevision:number;action:'submit'|'prepare'|'respond'|'accept'|'decline'|'withdraw'|'link_execution'|'follow_up';prepared?:IntakeRequest['prepared'];text?:string;ownerEmail?:string;agreedDate?:string;scope?:string;execution?:ExecutionLink};
const norm=(s:string)=>s.trim().toLowerCase();
const email=(s:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
function text(value:unknown,label:string,max=12000){if(typeof value!=='string'||!value.trim()||value.length>max)throw Error('Complete '+label+'.');return value.trim();}
/** One fixed spelling of a value, so the same content always gives the same fingerprint. */
export function canonical(v:unknown):string{if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';if(v&&typeof v==='object')return '{'+Object.keys(v).filter(k=>(v as Record<string,unknown>)[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical((v as Record<string,unknown>)[k])).join(',')+'}';return JSON.stringify(v);}
export function canReadRequest(request:IntakeRequest,authority:Authority){return norm(request.origin.submittedBy)===norm(authority.actor.email)||request.state!=='draft'&&(authority.visibleDepartments.includes(request.origin.receivingDepartment)||request.origin.representation.kind==='department'&&authority.visibleDepartments.includes(request.origin.representation.department));}
export function createIntake({id,department,representation,brief,source}:{id:string;department:Department;representation:Representation;brief:RequestBrief;source?:IntakeRequest['origin']['source']},authority:Authority):IntakeRequest{
 if(authority.actor.kind!=='human'||!email(authority.actor.email))throw Error('An authenticated human requester is required.');if(!/^REQ-[A-Za-z0-9-]{8,80}$/.test(id)||!REQUEST_DEPARTMENTS.includes(department))throw Error('Choose a valid receiving department.');
 if(representation.kind!=='personal'&&representation.kind!=='department')throw Error('Choose a valid represented identity.');
 if(representation.kind==='department'&&(!REQUEST_DEPARTMENTS.includes(representation.department)||!authority.representations.some(r=>r.department===representation.department&&r.authorizationRef===representation.authorizationRef)))throw Error('Department representation is not authorised.');
 const options=assignmentOptions(brief.work,norm(authority.actor.email));
 if(brief.requesterEmail!==undefined&&!email(brief.requesterEmail))throw Error('Choose a valid original requester account.');
 const typed=cleanTypeDetails(brief.requestType,brief.details,brief.confidential);
 const clean:RequestBrief={...(brief.requesterEmail?{requesterEmail:norm(brief.requesterEmail)}:{}),...(options?{work:options}:{}),...(typed.requestType?{requestType:typed.requestType}:{}),...(typed.details?{details:typed.details}:{}),...(typed.confidential?{confidential:true}:{}),outcome:text(brief.outcome,'the intended outcome'),deliverables:typeof brief.deliverables==='string'?brief.deliverables.trim():'',context:typeof brief.context==='string'?brief.context.trim():'',requestedDate:brief.requestedDate||''};if(clean.deliverables.length>12000||clean.context.length>12000||clean.requestedDate&&!validRequestDate(clean.requestedDate))throw Error('Check the brief and requested date.');
 const original=source?{system:text(source.system,'source system',100),kind:text(source.kind,'source type',100),id:text(source.id,'source ID',180)}:undefined;
 return {id,revision:0,state:'draft',origin:{...(clean.requesterEmail?{originalRequester:clean.requesterEmail}:{}),submittedBy:norm(authority.actor.email),representation:representation.kind==='personal'?{kind:'personal'}:{kind:'department',department:representation.department,authorizationRef:representation.authorizationRef},receivingDepartment:department,...(original?{source:original}:{})},brief:clean,execution:[],events:[]};
}
/** No business records are created here. Acceptance authorises work intake only. */
export function transitionIntake(current:IntakeRequest,command:Command,authority:Authority,at:string){
 const actor=norm(authority.actor.email),dept=current.origin.receivingDepartment,requester=actor===norm(current.origin.submittedBy),human=authority.actor.kind==='human',lead=human&&authority.acceptDepartments.includes(dept),coordinator=authority.coordinateDepartments.includes(dept);
 if(!email(actor)||!canReadRequest(current,authority))throw Error('Request access denied.');if(!/^[A-Za-z0-9._:-]{8,100}$/.test(command.requestId)||!Number.isInteger(command.expectedRevision))throw Error('Refresh the request before saving.');
 const fingerprint=createHash('sha256').update(canonical({request:current.id,actor,kind:authority.actor.kind,command})).digest('hex'),previous=current.events.find(e=>e.requestId===command.requestId);
 if(previous){if(previous.actor!==actor||previous.fingerprint!==fingerprint)throw Error('Retry the original request unchanged.');return {request:current,replayed:true};}
 if(command.expectedRevision!==current.revision)throw Error('This request changed. Refresh before saving.');
 // Separation of duties: holding the receiving department's authority never covers a request you made yourself.
 if(['prepare','accept','decline','link_execution'].includes(command.action)&&isOwnRequest(current,actor))throw Error(OWN_REQUEST_REFUSAL);
 const next=structuredClone(current);let note:string|undefined;
 switch(command.action){
 case 'submit':if(!human||!requester||current.state!=='draft')throw Error('Only the requester can submit this draft.');next.state='submitted';break;
 case 'prepare':{
  if(!coordinator&&!lead)throw Error('Receiving coordinator access required.');if(!['submitted','clarifying','awaiting_acceptance'].includes(current.state))throw Error('This request cannot be prepared now.');
  const p=command.prepared;if(!p||!Array.isArray(p.questions)||p.questions.length>20)throw Error('Prepare the brief and clarification questions.');const questions=p.questions.map(q=>text(q,'each question',2000));
  next.prepared={summary:text(p.summary,'the prepared summary'),deliverables:typeof p.deliverables==='string'?p.deliverables.trim():'',questions,...(p.proposedOwner?{proposedOwner:text(p.proposedOwner,'the proposed owner',180)}:{}),...(p.proposedDate?{proposedDate:p.proposedDate}:{})};
  if(next.prepared.deliverables.length>12000||p.proposedDate&&!validRequestDate(p.proposedDate))throw Error('Check the prepared brief.');if(!questions.length&&!next.prepared.deliverables)throw Error('Clarify the deliverables before human review.');next.state=questions.length?'clarifying':'awaiting_acceptance';break;
 }
 case 'respond':if(!human||!requester||current.state!=='clarifying')throw Error('Only the requester can answer this clarification.');note=text(command.text,'the clarification response');next.state='submitted';break;
 case 'accept':{
  if(!lead)throw Error('A configured human lead for the receiving department must accept.');if(current.state!=='awaiting_acceptance'||!current.prepared||current.prepared.questions.length)throw Error('Resolve clarification before accepting.');
  const owner=typeof command.ownerEmail==='string'?norm(command.ownerEmail):'';if(owner&&(!email(owner)||!authority.assignableOwners.some(e=>norm(e)===owner)))throw Error('Choose an authorised active work owner.');if(!command.agreedDate||!validRequestDate(command.agreedDate))throw Error('Confirm the agreed deadline.');
  next.acceptance={actor,at,ownerEmail:owner,agreedDate:command.agreedDate,scope:text(command.scope,'the agreed scope'),approvalScope:'work-intake'};next.state='accepted';break;
 }
 case 'decline':if(!lead||!['submitted','clarifying','awaiting_acceptance'].includes(current.state))throw Error('A receiving human lead must decide this request.');note=text(command.text,'the reason for declining');next.state='declined';break;
 case 'withdraw':if(!human||!requester||!['draft','submitted','clarifying','awaiting_acceptance'].includes(current.state))throw Error('This request cannot be withdrawn by its requester.');next.state='withdrawn';break;
 case 'link_execution':{
  if(current.state!=='accepted'||!current.acceptance)throw Error('Human acceptance is required before linking execution work.');if(!lead&&!(authority.actor.kind==='workflow'&&coordinator))throw Error('Authorised execution adapter access required.');
  const link=command.execution,domains=['company.task','marketing.task','marketing.content','marketing.project','company.project','sales.booking','operations.itinerary','operations.tour'];if(!link||!domains.includes(link.domain)||typeof link.id!=='string'||!link.id.trim()||link.id.length>180)throw Error('Choose a valid execution record.');
  if(!next.execution.some(e=>e.domain===link.domain&&e.id===link.id))next.execution.push({...link,requestId:current.id,submittedBy:current.origin.submittedBy,representation:structuredClone(current.origin.representation)});break;
 }
 case 'follow_up':{
  // A requester nudge: recorded in history and sent to whoever acts next. It never changes the brief or the state.
  if(!human||!requester||!['submitted','clarifying','awaiting_acceptance','accepted'].includes(current.state))throw Error('Only the requester can follow up on an open request.');
  if(command.text!==undefined&&(typeof command.text!=='string'||command.text.length>2000))throw Error('Keep the follow-up note under 2000 characters.');note=typeof command.text==='string'&&command.text.trim()?command.text.trim():undefined;break;
 }
 default:throw Error('Unknown request action.');
 }
 next.revision++;next.events.push({requestId:command.requestId,actor,at,action:command.action,fingerprint,...(note?{text:note}:{})});return {request:next,replayed:false};
}
