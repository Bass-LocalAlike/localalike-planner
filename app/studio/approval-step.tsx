'use client';
import { askConfirm } from '@/components/ui/ask';
import {DateInput} from '@/components/ui/date-input';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Plus,ShieldCheck,ListTodo,LayoutTemplate,Check,Undo2,Ban,Clock,Lock,Send,BellRing,UserRoundCog,X,History,ExternalLink,Sparkles} from 'lucide-react';
import {ChevronDown} from '@/components/ui/chevron';
import {Button} from '@/components/ui/button';
import {DialogDescription,DialogTitle} from '@/components/ui/dialog';
import RecordPopup,{RecordPopupHeader} from './record-popup';
import {bangkok,MODES,PURPOSES,stateLabel,type Approval,type ApprovalEvent,type ApprovalMode,type DeadlineRule,type Readiness} from '@/lib/approvals/model';
import type {WorkflowTemplate} from '@/lib/approvals/templates';
import './approval-step.css';
import PersonPicker from './person-picker';
import FinalPublishPackage from './final-publish-package';
import {PLAN_CHANGE} from './publish-schedule';

/** ai: the agent whose work this step reviews (AI work sent for approval); aiHref opens that work in full. */
export type ApprovalRecord=Approval&{effectivePrerequisites:string[];progress:Readiness;href:string;ai?:import('@/lib/workforce/model').ProfileId;aiHref?:string};
export type StepTask={id:string;title:string;index:number;done:boolean;approval?:boolean};
type Person={name:string;email:string};
type Loaded={approvals:ApprovalRecord[];events:ApprovalEvent[];canManage:boolean;deadline:string|null;people?:Person[]};

async function send<T>(url:string,body?:unknown):Promise<T>{
 const response=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
 const json=await response.json().catch(()=>({error:'Unexpected response'})) as {error?:string};
 if(!response.ok)throw Error(json.error||'Request failed');
 return json as T;
}
/** One record's approval steps; the timeline re-reads them after every task save. */
export function useRecordApprovals(record:string|null,version:unknown){
 const [data,setData]=useState<Loaded|null>(null),[error,setError]=useState('');
 const reload=useCallback(async()=>{if(!record)return;try{setData(await send<Loaded>('/api/approvals?people=1&record='+encodeURIComponent(record)));setError('');}catch(e){setError(e instanceof Error?e.message:'Approvals could not be loaded.');}},[record]);
 useEffect(()=>{void reload();},[reload,version]);
 return {data,error,reload};
}

/** Shared "+ Add step" / "+ Insert step" control: Task and Approval request share one entry point. */
export function StepMenu({label,onTask,onAiTask,onApproval,onTemplate,variant='outline',compact=false,position}:{label:string;onTask:()=>void;onAiTask?:()=>void;onApproval?:()=>void;onTemplate?:()=>void;variant?:'outline'|'ghost';compact?:boolean;position?:number}){
 const [open,setOpen]=useState(false),ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const close=(event:Event)=>{if(!ref.current?.contains(event.target as Node))setOpen(false);};const key=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false);};document.addEventListener('pointerdown',close);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key);};},[open]);
 const pick=(fn:()=>void)=>()=>{setOpen(false);fn();};
 return <div className={'step-menu'+(compact?' step-menu-compact':'')} ref={ref}>
  <Button type="button" variant={variant} size={compact?'sm':'default'} aria-haspopup="menu" aria-expanded={open} aria-label={position?`${label} at position ${position}`:label} onClick={()=>setOpen(!open)}><Plus size={compact?13:15}/>{label}<ChevronDown size={13}/></Button>
  {open&&<div className="step-menu-list" role="menu">
   <button type="button" role="menuitem" onClick={pick(onTask)}><ListTodo size={16}/><span><b>Task for a person</b><small>Choose a department or project, then the person</small></span></button>
   {onAiTask&&<button type="button" role="menuitem" className="step-menu-ai" onClick={pick(onAiTask)}><Sparkles size={16}/><span><b>Task for AI</b><small>Choose a department, then its AI agent</small></span></button>}
   {onApproval&&<button type="button" role="menuitem" onClick={pick(onApproval)}><ShieldCheck size={16}/><span><b>Approval request</b><small>A decision on the work</small></span></button>}
   {onTemplate&&<button type="button" role="menuitem" onClick={pick(onTemplate)}><LayoutTemplate size={16}/><span><b>From template</b><small>Add a saved sequence</small></span></button>}
  </div>}
 </div>;
}

const DEADLINES:Array<{id:string;label:string;rule:DeadlineRule}>=[
 {id:'1d',label:'Within 1 day of activation',rule:{kind:'days',value:1}},
 {id:'4h',label:'Within 4 hours of activation',rule:{kind:'hours',value:4}},
 {id:'2d',label:'Within 2 days of activation',rule:{kind:'days',value:2}},
 {id:'before',label:'4 hours before the record deadline',rule:{kind:'before_deadline',value:4}},
 {id:'fixed',label:'Fixed date and time',rule:{kind:'none'}},
 {id:'none',label:'No deadline',rule:{kind:'none'}},
];
/** Compact approval editor in the shared record popup frame. */
export function ApprovalEditor({record,tasks,people,placement,convert,preselect,defaultTitle,publishingAllowed,onClose,onSaved}:{record:string;tasks:StepTask[];people:Person[];placement?:{before?:string;after?:string;index:number};convert?:StepTask;preselect?:string[];defaultTitle?:string;publishingAllowed?:boolean;onClose:()=>void;onSaved:(warning?:string)=>void}){
 const earlier=placement?tasks.filter(t=>t.index<placement.index):tasks.filter(t=>!convert||t.index<convert.index);
 const [title,setTitle]=useState(convert?.title||defaultTitle||'Review final creative'),[approver,setApprover]=useState(''),[mode,setMode]=useState<ApprovalMode>(earlier.length?'selected':'immediate');
 const [depends,setDepends]=useState<string[]>(preselect||earlier.filter(t=>!t.approval).map(t=>t.id)),[deadline,setDeadline]=useState('1d'),[fixed,setFixed]=useState(''),[message,setMessage]=useState('');
 const [blocking,setBlocking]=useState(true),[purpose,setPurpose]=useState('final_creative'),[advanced,setAdvanced]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const requestId=useRef(crypto.randomUUID());
 const rule=deadline==='fixed'?(fixed?{kind:'fixed' as const,at:new Date(fixed+':00+07:00').toISOString()}:{kind:'none' as const}):DEADLINES.find(d=>d.id===deadline)!.rule;
 const save=async()=>{setBusy(true);setError('');try{
  const result=await send<{warning?:string}>('/api/approvals',{action:convert?'convert':'create',task:convert?.id,record,title,approver,purpose,mode,prerequisites:mode==='selected'?depends:[],deadline:rule,blocking,message,before:placement?.before,after:placement?.after,requestId:requestId.current});
  onSaved(result.warning);
 }catch(e){setError(e instanceof Error?e.message:'Could not add the approval.');}finally{setBusy(false);}};
 const previous=mode==='previous'?earlier:[];
 return <RecordPopup onClose={onClose} className="approval-editor" aria-describedby={undefined}>
  <RecordPopupHeader><DialogTitle>{convert?'Convert to approval request':'New approval request'}</DialogTitle><DialogDescription className="sr-only">Plan who approves, when the request is sent and what it waits for.</DialogDescription></RecordPopupHeader>
  <div className="approval-form">
   <label>Approval title<input data-plain type="text" value={title} maxLength={200} onChange={e=>setTitle(e.target.value)}/></label>
   <div className="approval-field"><span id="approver-label">Approver</span><ApproverPicker people={people} value={approver} onChange={setApprover} label="Approver"/><small>Department › person. Only people allowed to approve are listed.</small></div>
   <fieldset><legend>Send when</legend>{MODES.map(m=><label key={m.id} className="approval-radio"><input type="radio" name="approval-mode" checked={mode===m.id} disabled={m.id!=='immediate'&&m.id!=='manual'&&!earlier.length} onChange={()=>setMode(m.id)}/>{m.label}</label>)}</fieldset>
   {mode==='selected'&&<fieldset className="approval-depends"><legend>Depends on</legend>{earlier.length?earlier.map(t=><label key={t.id} className="approval-check"><input type="checkbox" checked={depends.includes(t.id)} onChange={e=>setDepends(e.target.checked?[...depends,t.id]:depends.filter(id=>id!==t.id))}/><span className="approval-num">{String(t.index+1).padStart(2,'0')}</span>{t.title}{t.done&&<Check size={13} aria-label="completed"/>}</label>):<p>No earlier steps.</p>}</fieldset>}
   {mode==='previous'&&<p className="approval-note">Waits for {previous.length?previous.map(t=>String(t.index+1).padStart(2,'0')).join(', '):'no earlier steps, so it is sent straight away'}. If the order changes, the waiting list follows it.</p>}
   {mode==='immediate'&&<p className="approval-note">The request is sent to the approver as soon as you add it.</p>}
   {mode==='manual'&&<p className="approval-note">Planned only. Use Send for approval when the work is ready.</p>}
   <label>Response deadline<select data-plain value={deadline} onChange={e=>setDeadline(e.target.value)}>{DEADLINES.map(d=><option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
   {deadline==='fixed'&&<label>Date and time (Bangkok)<DateInput data-plain type="datetime-local" value={fixed} onChange={e=>setFixed(e.target.value)}/></label>}
   <label>Message<textarea data-plain rows={3} value={message} maxLength={2000} placeholder="What should the approver check?" onChange={e=>setMessage(e.target.value)}/></label>
   <label className="approval-check"><input type="checkbox" checked={blocking} onChange={e=>setBlocking(e.target.checked)}/>Block the following steps until approved</label>
   {!blocking&&<p className="approval-note">Non-blocking review: later steps can continue. Required approvals elsewhere stay enforced.</p>}
   <button type="button" className="approval-advanced" aria-expanded={advanced} onClick={()=>setAdvanced(!advanced)}><ChevronDown size={13}/>Approval purpose</button>
   {advanced&&<label>Purpose<select data-plain value={purpose} onChange={e=>setPurpose(e.target.value)}>{PURPOSES.filter(p=>!p.publishing||publishingAllowed).map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select><small>{purpose==='publishing'?'Approved through Save + Approve Auto-post, one decision per destination.':'A review approval does not authorize publishing.'}</small></label>}
   {error&&<p role="alert" className="approval-error">{error}</p>}
  </div>
  <footer className="approval-footer"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="button" disabled={busy||!title.trim()||!approver||(mode==='selected'&&!depends.length)} onClick={()=>void save()}>{busy?'Saving…':convert?'Convert':'Add approval'}</Button></footer>
 </RecordPopup>;
}

const tone=(state:Approval['state'])=>state==='approved'?'ok':state==='active'?'pending':state==='changes'||state==='attention'?'warn':state==='rejected'?'bad':'quiet';
/** The approval line inside the shared timeline card. */
export function ApprovalStepInfo({approval,tasks,me,canManage,onReview,onAction}:{approval:ApprovalRecord;tasks:StepTask[];me:string;canManage:boolean;onReview:()=>void;onAction:(action:'send'|'remind'|'cancel'|'reassign')=>void}){
 const number=(id:string)=>tasks.find(t=>t.id===id)?.index;
 const deps=approval.effectivePrerequisites.map(number).filter((n):n is number=>n!==undefined).map(n=>n+1).sort((a,b)=>a-b);
 const isApprover=approval.approver.toLowerCase()===me.toLowerCase();
 const label=stateLabel(approval,approval.progress);
 return <div className="approval-info" data-tone={tone(approval.state)}>
  <div className="approval-meta">
   <span><small>Approver</small>{approval.approverName}</span>
   {approval.state==='approved'?<span><small>Approved by</small>{approval.decidedBy===approval.approver?approval.approverName:approval.decidedBy} · {bangkok(approval.decidedAt)}</span>
    :approval.dueAt?<span><small>Deadline</small>{bangkok(approval.dueAt)}</span>
    :approval.state==='planned'&&approval.deadline.kind!=='none'?<span><small>Deadline</small>Starts when sent</span>:null}
   <b className="approval-chip">{approval.state==='active'?<Clock size={13}/>:approval.state==='approved'?<Check size={13}/>:approval.state==='changes'?<Undo2 size={13}/>:approval.state==='rejected'?<Ban size={13}/>:<Lock size={13}/>}{label}</b>
  </div>
  {deps.length>0&&approval.state!=='approved'&&<p className="approval-deps">Depends on {deps.join(', ')} · {approval.progress.done}/{approval.progress.total} completed{!approval.blocking&&' · non-blocking'}</p>}
  {approval.round>1&&<p className="approval-deps">Review round {approval.round}</p>}
  {approval.attention&&approval.state==='attention'&&<p className="approval-attention" role="status">{approval.attention}</p>}
  <div className="approval-actions">
   {approval.state==='active'&&isApprover&&<Button type="button" size="sm" onClick={onReview}><ShieldCheck size={14}/>Review</Button>}
   {approval.state!=='active'&&approval.state!=='planned'&&<Button type="button" size="sm" variant="ghost" onClick={onReview}><History size={14}/>{approval.state==='changes'?'View feedback':'Details'}</Button>}
   {/* AI work: the step is re-sent when the agent returns revised work, and the AI task is managed in AI Workforce. */}
   {canManage&&!approval.ai&&(approval.state==='planned'&&approval.mode==='manual'||approval.state==='rejected'||approval.state==='changes'&&approval.progress.waiting.length===0)&&<Button type="button" size="sm" variant="outline" onClick={()=>onAction('send')}><Send size={14}/>{approval.state==='planned'?'Send for approval':'Resubmit'}</Button>}
   {canManage&&approval.state==='active'&&!isApprover&&<Button type="button" size="sm" variant="ghost" onClick={()=>onAction('remind')}><BellRing size={14}/>Remind</Button>}
   {canManage&&!approval.ai&&['planned','active','attention','changes'].includes(approval.state)&&<Button type="button" size="sm" variant="ghost" onClick={()=>onAction('reassign')}><UserRoundCog size={14}/>Reassign</Button>}
   {approval.ai&&approval.aiHref&&<Button asChild size="sm" variant="ghost"><a href={approval.aiHref}><ExternalLink size={14}/>Open AI work</a></Button>}
   {canManage&&!approval.ai&&!['approved','cancelled'].includes(approval.state)&&<Button type="button" size="sm" variant="ghost" onClick={()=>onAction('cancel')}><X size={14}/>Cancel request</Button>}
  </div>
 </div>;
}

/** Decision panel in the same record popup: the approver sees the record itself, not a copy. */
export function ApprovalReview({approval,events,tasks,me,onClose,onDone,onOpenCreative,inCard=false}:{approval:ApprovalRecord;events:ApprovalEvent[];tasks:StepTask[];me:string;onClose:()=>void;onDone:()=>void;onOpenCreative?:()=>void;inCard?:boolean}){
 const [feedback,setFeedback]=useState(''),[revise,setRevise]=useState<string[]>([]),[mode,setMode]=useState<'approve'|'changes'|'reject'|''>(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [rights,setRights]=useState(false),[extra,setExtra]=useState(false);
 const finalPublish=approval.purpose==='final_publish'&&approval.recordType==='Content';
 const upgradable=approval.purpose==='final_creative'&&approval.recordType==='Content'&&['planned','active','changes','attention'].includes(approval.state)&&!approval.ai&&(approval.approver.toLowerCase()===me.toLowerCase()||approval.requester.toLowerCase()===me.toLowerCase());
 const upgrade=async()=>{if(!await askConfirm('Upgrade this request to Final creative & auto-publish? The approver will then decide on the artwork, caption, account and publishing time together. Nothing is published or scheduled by this change.','Upgrade request'))return;setBusy(true);setError('');try{await send('/api/approvals',{action:'upgrade_publish',task:approval.task,expectedRevision:approval.revision});onDone();}catch(e){setError(e instanceof Error?e.message:'Could not upgrade.');}finally{setBusy(false);}};
 const canDecide=approval.state==='active'&&approval.approver.toLowerCase()===me.toLowerCase();
 const prereq=approval.effectivePrerequisites.map(id=>tasks.find(t=>t.id===id)).filter((t):t is StepTask=>!!t);
 const history=events.filter(e=>e.task===approval.task);
 const decide=async(decision:'approve'|'changes'|'reject')=>{
  if(decision!=='approve'&&!feedback.trim()){setMode(decision);setError(decision==='reject'?'Add a reason for rejecting.':'Describe the changes needed.');return;}
  if(decision==='changes'&&prereq.length&&!revise.length){setMode('changes');setError('Choose which tasks need revision.');return;}
  if(mode!==decision){setMode(decision);setError('');return;} // Second tap confirms: no accidental decisions while scrolling.
  setBusy(true);setError('');try{await send('/api/approvals',{action:'decide',task:approval.task,decision,reason:feedback,revise,expectedRevision:approval.revision,...(finalPublish?{rightsConfirmed:rights,allowExtraPost:extra}:{})});if(finalPublish)window.dispatchEvent(new Event(PLAN_CHANGE));onDone();}catch(e){setError(e instanceof Error?e.message:'Could not save the decision.');}finally{setBusy(false);}
 };
 const panel=useRef<HTMLElement>(null);
 // Review opens from a card further down the timeline: bring the panel into view so the tap visibly does something.
 useEffect(()=>{panel.current?.scrollIntoView({block:inCard?'center':'start',behavior:'smooth'});panel.current?.focus({preventScroll:true});},[approval.task,inCard]);
 return <section ref={panel} tabIndex={-1} className={"approval-review"+(inCard?" in-card":"")} aria-label={'Approval: '+approval.title}>
  {!inCard&&<header><div><small>{canDecide?'Approval required':stateLabel(approval,approval.progress)}</small><h4><ShieldCheck size={17}/>{approval.title}</h4></div><Button type="button" variant="ghost" size="icon" aria-label="Close approval" onClick={onClose}><X size={16}/></Button></header>}
  {/* In a task card the row above already shows the title, approver, deadline and close button. */}
  <dl><div><dt>Requested by</dt><dd>{approval.requesterName}</dd></div>{!inCard&&<div><dt>Approver</dt><dd>{approval.approverName}</dd></div>}{approval.dueAt&&!inCard&&<div><dt>Deadline</dt><dd>{bangkok(approval.dueAt)} ICT</dd></div>}{approval.round>1&&<div><dt>Round</dt><dd>{approval.round}</dd></div>}</dl>
  {approval.message&&<p className="approval-message">{approval.message}</p>}
  {finalPublish&&<FinalPublishPackage content={approval.recordId} destinations={approval.destinations} version={approval.revision} rights={rights} extra={extra} onRights={setRights} onExtra={setExtra}/>}
  {upgradable&&<p className="approval-note">This creative review can become a single Final creative &amp; auto-publish approval, so the post schedules itself once production is done. <Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>void upgrade()}>Upgrade request</Button></p>}
  {prereq.length>0&&<ul className="approval-prereq">{prereq.map(t=><li key={t.id} data-done={t.done}>{t.done?<Check size={13}/>:<Clock size={13}/>}<span className="approval-num">{String(t.index+1).padStart(2,'0')}</span>{t.title}</li>)}</ul>}
  {canDecide&&<>
   {approval.ai?<p className="approval-note">{approval.requesterName} returned this work for your decision. {approval.aiHref&&<a href={approval.aiHref}>Read the full work in AI Workforce</a>} before deciding. Approving does not publish, spend or contact anyone; Request changes or Reject sends it back to the agent with your note.</p>
   :finalPublish?<p className="approval-note">Check the package above. Approve &amp; schedule records this exact version; it publishes only at the planned time, after every required task is done and the checks pass.</p>
   :approval.purpose==='publishing'?<p className="approval-note">This is the publishing approval. Check each destination in Creative and use Save + Approve Auto-post: that one decision completes this step. Approving never publishes before the scheduled time.</p>:<p className="approval-note">Check the record above (Overview, Creative, Tasks). Approving does not publish anything.</p>}
   <label className="approval-feedback">Feedback<textarea data-plain rows={3} value={feedback} placeholder={mode==='approve'||!mode?'Add optional comments…':'Required: what needs to change, and why'} onChange={e=>setFeedback(e.target.value)}/></label>
   {mode==='changes'&&prereq.length>0&&<fieldset className="approval-depends"><legend>Return to</legend>{prereq.map(t=><label key={t.id} className="approval-check"><input type="checkbox" checked={revise.includes(t.id)} onChange={e=>setRevise(e.target.checked?[...revise,t.id]:revise.filter(id=>id!==t.id))}/><span className="approval-num">{String(t.index+1).padStart(2,'0')}</span>{t.title}</label>)}<small>Only the selected tasks reopen. Other completed work stays completed.</small></fieldset>}
  </>}
  {history.length>0&&<details className="approval-history"><summary><History size={14}/>History · {history.length}</summary><ol>{history.slice().reverse().map((e,i)=><li key={i}><time>{bangkok(e.at)}</time><span>{e.summary}</span></li>)}</ol></details>}
  {error&&<p role="alert" className="approval-error">{error}</p>}
  {canDecide&&<footer className="approval-decision">
   <Button type="button" variant={mode==='reject'?'destructive':'ghost'} disabled={busy} onClick={()=>void decide('reject')}><Ban size={15}/>{mode==='reject'?'Confirm reject':'Reject'}</Button>
   <Button type="button" variant={mode==='changes'?'secondary':'outline'} disabled={busy} onClick={()=>void decide('changes')}><Undo2 size={15}/>{mode==='changes'?'Send changes':'Request changes'}</Button>
   {approval.purpose==='publishing'?<Button type="button" disabled={busy||!onOpenCreative} onClick={onOpenCreative}>Open Creative to approve</Button>
    :<Button type="button" disabled={busy} onClick={()=>void decide('approve')}><Check size={15}/>{finalPublish?(mode==='approve'?'Confirm approve & schedule':'Approve & schedule'):mode==='approve'?'Confirm approve':'Approve'}</Button>}
  </footer>}
 </section>;
}

/** Choose an approver for reassignment, in the shared popup frame. */
export function ReassignDialog({approval,people,onClose,onDone}:{approval:ApprovalRecord;people:Person[];onClose:()=>void;onDone:()=>void}){
 const [email,setEmail]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <RecordPopup onClose={onClose} className="approval-editor" aria-describedby={undefined}>
  <RecordPopupHeader><DialogTitle>Reassign approval</DialogTitle></RecordPopupHeader>
  <div className="approval-form"><p className="approval-note">{approval.title} · now with {approval.approverName}</p>
   <div className="approval-field"><span>New approver</span><ApproverPicker people={people.filter(p=>p.email.toLowerCase()!==approval.approver.toLowerCase())} value={email} onChange={setEmail} label="New approver"/></div>
   {error&&<p role="alert" className="approval-error">{error}</p>}</div>
  <footer className="approval-footer"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="button" disabled={!email||busy} onClick={async()=>{setBusy(true);setError('');try{await send('/api/approvals',{action:'reassign',task:approval.task,approver:email,expectedRevision:approval.revision});onDone();}catch(e){setError(e instanceof Error?e.message:'Could not reassign.');}finally{setBusy(false);}}}>Reassign</Button></footer>
 </RecordPopup>;
}

/** Apply a saved sequence, or save this record's sequence as a template. */
export function TemplateDialog({record,people,hasSteps,onClose,onApplied}:{record:string;people:Person[];hasSteps:boolean;onClose:()=>void;onApplied:(warnings:string[])=>void}){
 const [list,setList]=useState<WorkflowTemplate[]|null>(null),[canOrg,setCanOrg]=useState(false),[project,setProject]=useState(''),[pick,setPick]=useState(''),[approvers,setApprovers]=useState<Record<string,string>>({});
 const [departments,setDepartments]=useState<Array<{id:string;label:string}>>([]),[labels,setLabels]=useState<Record<string,string>>({});
 const [name,setName]=useState(''),[scope,setScope]=useState('personal'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState('');
 const requestId=useRef(crypto.randomUUID());
 useEffect(()=>{send<{templates:WorkflowTemplate[];canOrganization:boolean;project:string;departments?:Array<{id:string;label:string}>;departmentLabels?:Record<string,string>}>('/api/workflow-templates?record='+encodeURIComponent(record)).then(r=>{setList(r.templates);setCanOrg(r.canOrganization);setProject(r.project);setDepartments(r.departments||[]);setLabels(r.departmentLabels||{});}).catch(e=>setError(e.message));},[record]);
 const chosen=list?.find(t=>t.id===pick);
 const apply=async()=>{setBusy(true);setError('');try{const r=await send<{warnings:string[]}>('/api/workflow-templates',{action:'apply',record,template:pick,approvers,requestId:requestId.current});onApplied(r.warnings||[]);}catch(e){setError(e instanceof Error?e.message:'Could not apply the template.');}finally{setBusy(false);}};
 const save=async()=>{setBusy(true);setError('');try{const [kind,department]=scope.split(':');await send('/api/workflow-templates',{action:'save',record,name,scope:kind,...(department?{department}:{})});setSaved('Saved “'+name+'”.');setName('');const r=await send<{templates:WorkflowTemplate[]}>('/api/workflow-templates?record='+encodeURIComponent(record));setList(r.templates);}catch(e){setError(e instanceof Error?e.message:'Could not save the template.');}finally{setBusy(false);}};
 return <RecordPopup onClose={onClose} className="approval-editor approval-templates" aria-describedby={undefined}>
  <RecordPopupHeader><DialogTitle>Workflow templates</DialogTitle></RecordPopupHeader>
  <div className="approval-form">
   {!list&&!error&&<p className="approval-note">Loading templates…</p>}
   {list&&<label>Template<select data-plain value={pick} onChange={e=>{setPick(e.target.value);setApprovers({});}}><option value="">Choose a template</option>{list.map(t=><option key={t.id} value={t.id}>{t.name} · {t.scope==='built-in'?'Example':t.scope==='organization'?'Organization':t.scope==='project'?'Project':t.scope==='department'?(labels[t.scopeId]||'Department')+' department':'Personal'}</option>)}</select></label>}
   {chosen&&<ol className="approval-template-steps">{chosen.steps.map((s,i)=><li key={i} data-kind={s.kind}><span className="approval-num">{String(i+1).padStart(2,'0')}</span>{s.kind==='approval'&&<ShieldCheck size={14}/>}<span>{s.title}{s.kind==='approval'&&s.approval?.prerequisites.length?<small> · after {s.approval.prerequisites.map(n=>n+1).join(', ')}</small>:null}{s.offsetDays!==null&&<small> · {s.offsetDays<0?`${-s.offsetDays} days before`:s.offsetDays===0?'on':`${s.offsetDays} days after`} deadline</small>}</span>
    {s.kind==='approval'&&<ApproverPicker people={people} value={approvers[String(i)]||''} onChange={v=>setApprovers({...approvers,[String(i)]:v})} label={'Approver for step '+(i+1)} placeholder="Approver…"/>}</li>)}</ol>}
   {chosen&&<p className="approval-note">Steps are added after the current ones. You can change any step afterwards. Approvals are sent only once their own tasks are done.</p>}
   {hasSteps&&<details className="approval-save-template"><summary>Save this sequence as a template</summary>
    <label>Name<input data-plain type="text" value={name} maxLength={120} onChange={e=>setName(e.target.value)}/></label>
    <label>Who can use it<select data-plain value={scope} onChange={e=>setScope(e.target.value)}><option value="personal">Only me</option>{project&&<option value="project">Everyone on project {project}</option>}{departments.map(d=><option key={d.id} value={'department:'+d.id}>Everyone in {d.label}</option>)}{canOrg&&<option value="organization">Organization</option>}</select></label>
    <small>Saves steps, approval stages, prerequisites, default roles, relative deadlines and blocking rules. Never completion states, decisions, evidence or attachments.</small>
    <Button type="button" variant="outline" disabled={busy||!name.trim()} onClick={()=>void save()}>Save template</Button>{saved&&<small role="status">{saved}</small>}
   </details>}
   {error&&<p role="alert" className="approval-error">{error}</p>}
  </div>
  <footer className="approval-footer"><Button type="button" variant="ghost" onClick={onClose}>Close</Button><Button type="button" disabled={!chosen||busy||chosen.steps.some((s,i)=>s.kind==='approval'&&!approvers[String(i)])} onClick={()=>void apply()}>{busy?'Applying…':'Apply template'}</Button></footer>
 </RecordPopup>;
}

export async function approvalAction(task:string,action:'send'|'remind'|'cancel',revision:number){
 return send('/api/approvals',{action,task,expectedRevision:revision});
}

/** Approver choice: the shared Department › person picker, limited to people allowed to approve. Value is the approver's email. */
function ApproverPicker({people,value,onChange,label,placeholder='Select an authorized person'}:{people:Array<{email:string;name:string}>;value:string;onChange:(email:string)=>void;label:string;placeholder?:string}){
 const allowed=new Set(people.map(p=>p.email.toLowerCase()));
 const name=people.find(p=>p.email.toLowerCase()===value.toLowerCase())?.name||'';
 return <PersonPicker label={label} placeholder={placeholder} value={name} allow={p=>allowed.has(p.email.toLowerCase())} others={people.map(p=>({name:p.name,email:p.email.toLowerCase()}))} fallback={people.map(p=>p.name)} onPick={(picked,_department,person)=>onChange(person?.email||people.find(p=>p.name===picked)?.email||'')}/>;
}
