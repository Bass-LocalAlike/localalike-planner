/**
 * Pure view rules for My Requests: status labels, whose turn it is, deadlines and tab membership.
 * Used by the page and by tests; it never grants access (the server already filtered what is returned).
 */
import type {IntakeRequest} from './model';
import {isOwnRequest} from './own-request';
import type {ExecutionTask} from './execution';
export type ViewRequest=IntakeRequest&{createdAt:string;updatedAt:string;currentTask?:ExecutionTask;directOwner?:string;fileCount?:number;messageCount?:number};
export type Tone='red'|'orange'|'blue'|'green'|'grey';
export type Viewer={email:string;leads:readonly string[]};
export type Tab='sent'|'incoming'|'assigned'|'approvals'|'completed'|'drafts';
export const TABS:ReadonlyArray<{id:Tab;label:string;short:string}>=[{id:'sent',label:'Sent by me',short:'Sent'},{id:'incoming',label:'Incoming',short:'Incoming'},{id:'assigned',label:'Assigned to me',short:'Assigned'},{id:'approvals',label:'Approvals',short:'Approvals'},{id:'completed',label:'Completed',short:'Done'}];
const norm=(s?:string)=>(s||'').trim().toLowerCase();
/** Calendar date in Bangkok, YYYY-MM-DD. */
export function bangkokDay(at:number|Date=Date.now()){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(at instanceof Date?at:new Date(at));}
const dayGap=(a:string,b:string)=>Math.round((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/86400000);
export function finished(r:ViewRequest){return ['declined','withdrawn'].includes(r.state)||['Done','Cancelled'].includes(r.currentTask?.status||'');}
export function owner(r:ViewRequest){return norm(r.currentTask?.ownerEmail||r.acceptance?.ownerEmail||r.brief.work?.recipientEmail||r.directOwner);}
export function status(r:ViewRequest):{label:string;tone:Tone}{
 const t=r.currentTask?.status;
 if(r.state==='draft')return {label:'Draft',tone:'grey'};if(r.state==='withdrawn')return {label:'Withdrawn',tone:'grey'};if(r.state==='declined')return {label:'Declined',tone:'grey'};
 if(r.state==='clarifying')return {label:'Needs info',tone:'orange'};if(r.state==='submitted')return {label:'New',tone:'blue'};if(r.state==='awaiting_acceptance')return {label:'Reviewing',tone:'blue'};
 if(t==='Done')return {label:'Completed',tone:'green'};if(t==='Cancelled')return {label:'Cancelled',tone:'grey'};if(t==='Blocked')return {label:'Blocked',tone:'red'};
 if(t==='Submitted for review')return {label:'Waiting approval',tone:'orange'};if(t==='Revision required')return {label:'Returned',tone:'orange'};if(t==='In progress')return {label:'In progress',tone:'blue'};
 return {label:r.currentTask?'Accepted':'Accepted · task needed',tone:'blue'};
}
export type Party='me'|'requester'|'responsible'|'department'|'approver'|null;
/** Who acts next. 'me' when that is the signed-in person. */
export function nextParty(r:ViewRequest,v:Viewer):{party:Party;who:string;action:string}{
 const me=norm(v.email),sender=norm(r.origin.submittedBy),lead=v.leads.includes(r.origin.receivingDepartment),direct=norm(r.brief.work?.recipientEmail||r.directOwner),t=r.currentTask,reviewer=norm(t?.approval?.reviewer),own=isOwnRequest(r,me);
 const res=(party:Exclude<Party,'me'|null>,who:string,action:string,mine:boolean)=>({party:mine?'me' as const:party,who,action});
 if(finished(r))return {party:null,who:'',action:''};
 if(r.state==='draft')return res('requester',sender,'Finish and send',sender===me);
 if(r.state==='clarifying')return res('requester',sender,'Answer questions',sender===me);
 if(r.state==='submitted'||r.state==='awaiting_acceptance')return direct?res('responsible',direct,r.state==='submitted'?'Accept or ask':'Accept',direct===me&&!own):res('department',r.origin.receivingDepartment,r.state==='submitted'?'Accept or ask':'Accept',lead&&!own);
 if(!t)return res('department',r.origin.receivingDepartment,'Create the linked task',lead&&!own);
 if(t.status==='Submitted for review')return res('approver',reviewer||sender,'Review the work',(reviewer||sender)===me);
 if(!t.ownerEmail)return res('department',r.origin.receivingDepartment,'Assign someone',lead);
 return res('responsible',norm(t.ownerEmail),t.status==='Pending'?'Start work':t.status==='Revision required'?'Revise the work':t.status==='Blocked'?'Resolve the blocker':'Update progress',norm(t.ownerEmail)===me);
}
export function deadline(r:ViewRequest,today=bangkokDay()){
 const requested=r.brief.requestedDate||'',confirmed=r.currentTask?.dueDate||r.acceptance?.agreedDate||'',date=confirmed||requested;
 const gap=date?dayGap(date,today):null,done=finished(r);
 const state=!date||done?'none':gap!<0?'overdue':gap===0?'today':gap!<=2?'soon':'later';
 return {date,requested,confirmed,changed:!!confirmed&&!!requested&&confirmed!==requested,extension:r.currentTask?.extensionRequest,state:state as 'none'|'overdue'|'today'|'soon'|'later',gap};
}
export function inTab(r:ViewRequest,tab:Tab,v:Viewer){
 const me=norm(v.email),sender=norm(r.origin.submittedBy)===me,t=r.currentTask;
 if(tab==='drafts')return sender&&r.state==='draft';
 if(tab==='completed')return finished(r);
 if(finished(r)||r.state==='draft')return false;
 if(tab==='sent')return sender;
 if(tab==='incoming')return !sender;
 if(tab==='assigned')return owner(r)===me;
 return t?.status==='Submitted for review'&&norm(t.approval?.reviewer||r.origin.submittedBy)===me||v.leads.includes(r.origin.receivingDepartment)&&r.state==='awaiting_acceptance'&&!sender;
}
export const ATTENTION=[
 {id:'mine',label:'Needs my action'},{id:'new',label:'New incoming'},{id:'answer',label:'Waiting for my answer'},{id:'approve',label:'Pending my approval'},{id:'today',label:'Due today'},{id:'overdue',label:'Overdue'},{id:'returned',label:'Returned to me'},{id:'unassigned',label:'Unassigned in my team'},{id:'waiting',label:'Waiting on others'},
] as const;
export type Attention=typeof ATTENTION[number]['id'];
export function attention(r:ViewRequest,v:Viewer,today=bangkokDay()):Set<Attention>{
 const out=new Set<Attention>();if(finished(r))return out;const me=norm(v.email),sender=norm(r.origin.submittedBy)===me,lead=v.leads.includes(r.origin.receivingDepartment),next=nextParty(r,v),d=deadline(r,today);
 if(next.party==='me')out.add('mine');else if(sender&&r.state!=='draft')out.add('waiting');
 if(r.state==='submitted'&&!sender&&(lead||norm(r.brief.work?.recipientEmail||r.directOwner)===me))out.add('new');
 if(sender&&r.state==='clarifying')out.add('answer');
 if(inTab(r,'approvals',v))out.add('approve');
 if(r.state!=='draft'&&d.state==='today')out.add('today');if(r.state!=='draft'&&d.state==='overdue')out.add('overdue');
 if(r.currentTask?.status==='Revision required'&&owner(r)===me)out.add('returned');
 if(lead&&r.state==='accepted'&&!owner(r))out.add('unassigned');
 return out;
}
/** Relevance: my action first, then overdue, then nearest deadline, then latest update. */
export function relevance(a:ViewRequest,b:ViewRequest,v:Viewer,today=bangkokDay()){
 const score=(r:ViewRequest)=>{const s=attention(r,v,today),d=deadline(r,today);return (s.has('mine')?0:2)+(d.state==='overdue'?0:1);};
 const da=deadline(a,today).date||'9999',db=deadline(b,today).date||'9999';
 return score(a)-score(b)||da.localeCompare(db)||b.updatedAt.localeCompare(a.updatedAt);
}
export function latestUpdate(r:ViewRequest){
 const t=r.currentTask;
 if(r.state==='draft')return 'Private draft';if(r.state==='clarifying')return (r.prepared?.questions.length||0)+' question'+((r.prepared?.questions.length||0)===1?'':'s')+' for the requester';
 if(r.state==='submitted')return 'Waiting for the receiving team';if(r.state==='awaiting_acceptance')return 'Reviewed, waiting for acceptance';if(r.state==='declined')return 'Declined';if(r.state==='withdrawn')return 'Withdrawn by the requester';
 if(!t)return 'Accepted, linked task not created yet';
 if(t.status==='Blocked')return 'Blocked'+(t.blocker?': '+t.blocker:'');if(t.extensionRequest)return 'New deadline proposed'+(t.extensionRequest.requestedDate?' · '+t.extensionRequest.requestedDate:'');
 if(t.status==='Submitted for review')return 'Work submitted for review';if(t.status==='Revision required')return 'Returned for revision';if(t.status==='Done')return 'Completed';if(t.status==='Cancelled')return 'Cancelled';
 return t.status==='In progress'?'In progress · '+(t.progress||0)+'%':'Accepted, not started';
}
/** A short, stable reference people can quote: the last six letters or digits of the permanent ID. */
export const refOf=(id:string)=>'#'+id.replace(/^REQ-/,'').replace(/[^A-Za-z0-9]/g,'').slice(-6).toUpperCase();
