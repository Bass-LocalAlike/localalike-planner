// "Requests I sent" and "Approvals" as My Work feeds, so both pages use the shared Studio layout.
// Read-only projections of their original stores: nothing here writes, and every item opens its original workspace.
import type {Approval} from '../approvals/model';
import type {ViewRequest} from '../assignments/request-views';
import type {WorkDepartment,WorkFeed,WorkItem,WorkSource} from './model';

const norm=(s:string|null|undefined)=>String(s||'').trim().toLowerCase();
const day=(iso:string|null|undefined)=>iso?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso)):'';
const href=(a:Pick<Approval,'recordType'|'recordId'|'task'>)=>'/studio?item='+encodeURIComponent((a.recordType==='Project'?'Project':'Planner')+':'+a.recordId)+'&tab=Tasks&approval='+encodeURIComponent(a.task);

/** One approval step, from the approver's or the requester's side. Decided steps read as Completed so "Hide completed" tucks them away. */
export function approvalWork(a:Approval,side:'approver'|'requester',deadline?:string):WorkItem{
 const decided=a.state==='approved'||a.state==='cancelled'||side==='approver'&&a.state==='rejected';
 const label=side==='approver'
  ?{active:'Needs your decision',planned:'Planned approval',changes:'Changes requested',rejected:'You rejected this',approved:'You approved this',cancelled:'Approval cancelled',attention:'Needs attention'}[a.state]
  :{active:'Waiting for '+(a.approverName||a.approver),planned:'Planned · '+(a.approverName||a.approver),changes:'Changes requested',rejected:'Rejected',approved:'Approved',cancelled:'Approval cancelled',attention:'Needs attention'}[a.state];
 // Studio edits the Tracker deadline independently of the initial review timer.
 const date=deadline||day(a.dueAt);
 return {key:'approval:'+side+':'+a.task,kind:'work.approval',label,department:'marketing',title:a.title||a.task,status:decided?'Completed':label,approvalState:a.state,
  owner:side==='approver'?a.requesterName||a.requester:a.approverName||a.approver,ownerEmail:side==='approver'?a.requester:a.approver,
  responsibility:side==='approver'?'review':'execution',start:date,end:date,source:{system:'Marketing',table:'Tracker',id:a.task,href:href(a)}};
}

/** A sent request. Drafts stay in the classic request view; declined, withdrawn, done or cancelled requests read as Completed. */
export function requestWork(r:ViewRequest,label:string,finished:boolean):WorkItem{
 const date=r.acceptance?.agreedDate||r.brief.requestedDate||'';
 return {key:'request:'+r.id,kind:'work.request',label,department:r.origin.receivingDepartment as WorkDepartment,title:r.brief.outcome||r.id,status:finished?'Completed':label,
  owner:r.currentTask?.ownerEmail||r.acceptance?.ownerEmail||'',ownerEmail:r.currentTask?.ownerEmail||r.acceptance?.ownerEmail||'',origin:r.origin,requestId:r.id,
  responsibility:'execution',start:date,end:date,source:{system:'Local Alike',table:'Requests',id:r.id,href:'/my-requests?request='+encodeURIComponent(r.id)}};
}

type Loaders={
 approvals:()=>Promise<Approval[]>;
 requests:()=>Promise<{requests:ViewRequest[];nextCursor:unknown}>;
 status:(r:ViewRequest)=>{label:string};finished:(r:ViewRequest)=>boolean;
 aiReviews:()=>Promise<WorkItem[]>;companyApprovals:()=>Promise<WorkItem[]>;
 /** The AI agent behind an approval step, when the step is AI work sent for approval. */
 deadlineOf?:(task:string)=>string|undefined;
 agentOf?:(task:string)=>import('../workforce/model').ProfileId|undefined;
};
export async function readRequestsOrApprovals(scope:'requests'|'approvals',email:string,load:Loaders):Promise<WorkFeed>{
 const me=norm(email),items:WorkItem[]=[],sources:WorkSource[]=[];
 const accept=async(id:string,label:string,get:()=>Promise<WorkItem[]>)=>{try{const rows=await get();items.push(...rows);sources.push({id,label,state:'ready',count:rows.length});}catch{sources.push({id,label,state:'unavailable',count:0});}};
 let steps:Approval[]|null=null;const all=async()=>steps??=await load.approvals();
 const shown=(a:Approval,side:'approver'|'requester'):WorkItem=>{const agent=load.agentOf?.(a.task);return {...approvalWork(a,side,load.deadlineOf?.(a.task)),...(agent?{aiAgent:agent}:{})};};
 if(scope==='requests'){
  await accept('requests','Requests',async()=>(await load.requests()).requests.filter(r=>r.state!=='draft').map(r=>requestWork(r,load.status(r).label,load.finished(r))));
  await accept('approvals-sent','Approvals you asked for',async()=>(await all()).filter(a=>norm(a.requester)===me&&norm(a.approver)!==me).map(a=>shown(a,'requester')));
 }else{
  await accept('approvals','Approval steps',async()=>(await all()).filter(a=>norm(a.approver)===me).map(a=>shown(a,'approver')));
  // AI work with its own approval step is listed once, as that step; the AI-chat entry remains only for work without one.
  await accept('ai-reviews','AI work to review',async()=>{const stepped=new Set((await all().catch(()=>[])).map(a=>a.task));return (await load.aiReviews()).filter(i=>!stepped.has(i.source.id));});
  await accept('company-approvals','Company records to review',load.companyApprovals);
 }
 return {items,sources,scope,observedAt:new Date().toISOString()};
}
