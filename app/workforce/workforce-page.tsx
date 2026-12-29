'use client';
import {isAccountable} from '@/lib/workforce/accountable';
import {WORKFORCE_REFRESH_MS,staggered} from '@/lib/browser-read-budget';
import {useEffect,useRef,useState} from 'react';
import {Activity,AudioLines,Compass,FlaskConical,Layers3,Lightbulb,ListChecks,Megaphone,ShieldCheck,Users,Waypoints} from 'lucide-react';
import {WorkforceReadOrder} from '@/lib/workforce/read-order';
import {useCoordinatorChat} from './coordinator-chat-provider';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {PROFILES,profileInfo,STATE_LABELS,type Assignment,type ProfileId,type QualityDecision} from '@/lib/workforce/model';
import {followUpDraft} from '@/lib/workforce/follow-up';
import {ROLE_BRIEFS} from '@/lib/workforce/briefs';
import type {Command} from '@/lib/workforce/service';
import type {Contact,requestEmail} from '@/lib/workforce/email';
import ApprovedVersion from './approved-version';
import TaskSummary from './task-summary';
import ProgressSummaryEditor from './progress-summary-editor';
import {controlTask} from '@/lib/workforce/controls';
import AIOrb from './ai-orb';
import {QuickReview} from './agent-brief';
import AIWorkbench from './ai-workbench';
import LiveActivityControls from './live-activity-controls';
import './workforce.css';
import './ai-workbench.css';

type Task={parentId?:string;parentSource?:string;id:string;title:string;brief:string;deadline:string;assignee:string;assignedEmail?:string;taskStatus:string;raw:string;assignment:Assignment;emailDraft:ReturnType<typeof requestEmail>};
type Data={members?:import('@/lib/workforce/supervision').SupervisionMember[];canConfigure?:boolean;actorEmail?:string;observedAt?:string;activityAvailable?:boolean;controls:Partial<Record<ProfileId,boolean>>;controlTaskId?:string;canControl:boolean;tasks:Task[];parents:Array<{source:'Planner'|'Project';id:string;title:string}>;team:string[];contacts:Contact[];canEdit:boolean;execution:{detail:string}};
export default function WorkforcePage(){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[profile,setProfile]=useState<ProfileId>('coordinator'),[selected,setSelected]=useState('');
 const [title,setTitle]=useState(''),[brief,setBrief]=useState(''),[parent,setParent]=useState(''),[assignee,setAssignee]=useState(''),[deadline,setDeadline]=useState(''),[startDate,setStartDate]=useState(''),[nextTaskAction,setNextTaskAction]=useState('');
 const [progressFor,setProgressFor]=useState('');
 const [note,setNote]=useState(''),[url,setUrl]=useState(''),[filter,setFilter]=useState('all'),[saved,setSaved]=useState('');
 const [requestMode,setRequestMode]=useState(false),[department,setDepartment]=useState(''),[ciSourceUrl,setCiSourceUrl]=useState(''),[qualityDecision,setQualityDecision]=useState<QualityDecision>('changes_requested');
 const [questionRespondent,setQuestionRespondent]=useState(''),[questionWhy,setQuestionWhy]=useState(''),[waitingWork,setWaitingWork]=useState(''),[questionNext,setQuestionNext]=useState(''),[responseDate,setResponseDate]=useState('');
 const [messageId,setMessageId]=useState(''),[threadId,setThreadId]=useState('');

 const [toolsOpen,setToolsOpen]=useState(false);
 const toolsOpener=useRef<HTMLElement|null>(null);
 function openTools(){toolsOpener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setToolsOpen(true);}
 const [savePending,setSavePending]=useState(false),[savingAgent,setSavingAgent]=useState<ProfileId|undefined>(undefined);
 const {openChat,commandLocked,setPageBusy,setCoordinatorEnabled,setWorkforceData}=useCoordinatorChat();
 useEffect(()=>{setWorkforceData(data);if(data)setCoordinatorEnabled(!!data.controls.coordinator);},[data,setCoordinatorEnabled,setWorkforceData]);
 useEffect(()=>{setPageBusy(busy||savePending);return()=>setPageBusy(false);},[busy,savePending,setPageBusy]);
 const roleIcons={coordinator:Waypoints,social:Megaphone,quality:ShieldCheck,research:FlaskConical,ads:Activity,join_tour:Compass,marketing_project:Layers3,fund_outreach:Users,proposal_fund:Lightbulb,pipeline:Layers3,costing:Layers3,reconciliation:Layers3,creative:Layers3,product_design:Layers3,tour_ops:Layers3,web_growth:Layers3,partner_crm:Layers3,knowledge:Layers3,video:AudioLines};
 const assignForm=useRef<HTMLDetailsElement>(null);
 const [assignOpen,setAssignOpen]=useState(false);
 const [followUpSource,setFollowUpSource]=useState('');
 useEffect(()=>{if(assignOpen)assignForm.current?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});},[assignOpen,profile]);
 const openedLink=useRef('');
 const pending=useRef<{body:Command;at:number}|null>(null);
 const readOrder=useRef(new WorkforceReadOrder()),snapshotBusy=useRef(false),lockedSnapshot=useRef(false);
 useEffect(()=>{lockedSnapshot.current=busy||savePending||commandLocked;},[busy,savePending,commandLocked]);
 async function load(replace=false){
  const ticket=readOrder.current.beginFull(replace);if(ticket===null)return;setError('');try{const response=await fetch('/api/workforce',{cache:'no-store'}),result=await response.json() as Data & {error?:string};if(!readOrder.current.isCurrent(ticket))return;if(!response.ok){if(response.status===401||response.status===403){readOrder.current.revoke();setData(null);setError(result.error||'Workforce access is no longer available.');}throw Error(result.error||'Unable to load workforce');}if(readOrder.current.finishFull(ticket,true)){setData({...result,activityAvailable:true});}}catch(e){if(readOrder.current.finishFull(ticket,false))setError(e instanceof Error?e.message:'Unable to load workforce');}
 }
 useEffect(()=>{queueMicrotask(()=>void load());},[]);
 useEffect(()=>{let stopped=false,refreshedAt=0;const focused=()=>{if(Date.now()-refreshedAt>30000)void refresh();};async function refresh(){if(document.hidden||lockedSnapshot.current||snapshotBusy.current)return;const ticket=readOrder.current.beginActivity();if(ticket===null)return;snapshotBusy.current=true;refreshedAt=Date.now();try{const response=await fetch('/api/workforce?activity=1',{cache:'no-store'}),result=await response.json() as Pick<Data,'tasks'|'controls'|'observedAt'>;if(stopped||!readOrder.current.acceptsActivity(ticket))return;if(response.status===401||response.status===403){readOrder.current.revoke();setData(null);setError('Workforce access is no longer available.');return;}if(!response.ok)throw Error('Activity read unavailable');setData(previous=>previous?{...previous,tasks:result.tasks,controls:result.controls,observedAt:result.observedAt,activityAvailable:true}:previous);}catch{if(!stopped&&readOrder.current.acceptsActivity(ticket))setData(previous=>previous?{...previous,activityAvailable:false}:previous);}finally{snapshotBusy.current=false;}}
 const timer=setInterval(()=>void refresh(),staggered(WORKFORCE_REFRESH_MS));window.addEventListener('focus',focused);document.addEventListener('visibilitychange',focused);window.addEventListener('la-task-notices-change',refresh);return()=>{stopped=true;clearInterval(timer);window.removeEventListener('focus',focused);document.removeEventListener('visibilitychange',focused);window.removeEventListener('la-task-notices-change',refresh);};},[]);

 useEffect(()=>{function openLinkedTask(){const params=new URLSearchParams(window.location.search),id=params.get('task'),ref=params.get('question')||undefined,found=data?.tasks.find(t=>t.id===id),key=id+'|'+(ref||'');if(found&&openedLink.current!==key){openedLink.current=key;setProfile(found.assignment.profile);openChat(found.assignment.profile,undefined,found.id,ref);}}openLinkedTask();function onPop(){openedLink.current='';openLinkedTask();}window.addEventListener('popstate',onPop);return()=>window.removeEventListener('popstate',onPop);},[data,openChat]);
 const task=data?.tasks.find(t=>t.id===selected),role=profileInfo(profile);
 // Starting and returning work belongs to the assignee or an Admin; the server enforces the same rule.
 const actsAsAssignee=!!data&&!!task&&(data.canConfigure===true||isAccountable(task,data.contacts||[],data.actorEmail||''));
 const visible=data?.tasks.filter(t=>t.assignment.profile===profile&&(filter==='all'||t.assignment.state===filter))||[];
 const locked=busy||savePending||commandLocked;

 const RoleIcon=roleIcons[profile];
 const email=task?.emailDraft;
 function resetEvidence(){setQuestionRespondent('');setQuestionWhy('');setWaitingWork('');setQuestionNext('');setResponseDate('');setNote('');setUrl('');setMessageId('');setThreadId('');setQualityDecision('changes_requested');}
 function choose(id:ProfileId){setProfile(id);setSelected('');setRequestMode(false);setDepartment('');resetEvidence();}
 function assignNext(id:ProfileId,previousTaskId?:string){
  if(!data?.canEdit||locked||id==='video')return;
  const previous=previousTaskId?data.tasks.find(t=>t.id===previousTaskId&&t.assignment.profile===id):undefined;
  if(previousTaskId&&!previous)return;
  const draft=previous?followUpDraft(previous,data.parents):undefined;
  choose(id);setTitle(draft?.title||'');setBrief(draft?.brief||'');setParent(draft?.parent||'');
  setNextTaskAction(draft?.nextAction||'');setCiSourceUrl(previous?.assignment.ciSourceUrl||'');setAssignee('');setDeadline('');setStartDate('');
  setFollowUpSource(previous?`${previous.id}: ${previous.title}`:'');setAssignOpen(true);openTools();
 }
 function template(){const t=ROLE_BRIEFS[profile];if(t){setTitle(t.title);setBrief(t.brief);}}
 async function save(action:string,extra:Partial<Command>={}){
  if(busy||commandLocked)return false;setSavingAgent(extra.profile||data?.tasks.find(t=>t.id===(extra.id||task?.id))?.assignment.profile||profile);setBusy(true);setError('');setSaved('');
  try{
   if(!pending.current){
    const p=data?.parents.find(p=>p.source+':'+p.id===parent);
    pending.current={at:Date.now(),body:{action,requestId:crypto.randomUUID(),...(action==='assign'?{profile,title,brief,assignee,deadline,startDate,nextTaskAction,parentId:p?.id,parentSource:p?.source,...(profile==='coordinator'&&requestMode&&extra.purpose!=='definition_review'?{requestDepartment:department}:{}),...(profile==='quality'?{ciSourceUrl}:{})}:{id:task?.id,expectedRemarks:task?.raw,text:note,url,qualityDecision,...(action==='recordEmailSent'?{providerMessageId:messageId,...(threadId?{providerThreadId:threadId}:{}),recipientEmail:email?.to,senderEmail:email?.from,emailKind:email?.kind}:{})}),...extra}};
   }
   if(Date.now()-pending.current.at>5*60*60*1000)throw Error('The retry window has ended. Check Task Management for the saved result before creating another assignment.');
   const response=await fetch('/api/workforce',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(45000),body:JSON.stringify(pending.current.body)}),result=await response.json() as {error?:string;id?:string;answerReceipt?:unknown};
   if(!response.ok){const failed=pending.current.body;if(response.status<500)pending.current=null;window.dispatchEvent(new CustomEvent('la-workforce-save-error',{detail:{id:failed.id,questionRef:failed.questionRef,message:result.error||'Save not confirmed.',retryable:response.status>=500}}));if(response.status===409)void load(true);throw Error(result.error||'Save not confirmed.');}
   const confirmed=pending.current.body,assigned=confirmed.action==='assign';if(confirmed.action==='approve')window.dispatchEvent(new CustomEvent('la-agent-feedback',{detail:{profile:confirmed.profile||data?.tasks.find(t=>t.id===confirmed.id)?.assignment.profile,state:'completed'}}));pending.current=null;window.dispatchEvent(new CustomEvent('la-workforce-confirmed',{detail:{...confirmed,answerReceipt:result.answerReceipt}}));setSaved('Saved to Task Management.');
   if(assigned){setTitle('');setBrief('');setFollowUpSource('');if(result.id)setSelected(result.id);}
   resetEvidence();window.dispatchEvent(new Event('la-task-notices-change'));void load(true);return true;
  }catch(e){if(pending.current)window.dispatchEvent(new CustomEvent('la-workforce-save-error',{detail:{id:pending.current.body.id,questionRef:pending.current.body.questionRef,message:e instanceof Error?e.message:'Save not confirmed.',retryable:true}}));window.dispatchEvent(new CustomEvent('la-agent-feedback',{detail:{profile:pending.current?.body.profile||data?.tasks.find(t=>t.id===pending.current?.body.id)?.assignment.profile||task?.assignment.profile||profile,state:'error'}}));setError(e instanceof Error&&e.name==='TimeoutError'?'The save is taking too long to confirm. Your draft is kept. Retry the original save to check its result.':e instanceof Error?e.message:'Save not confirmed. Retry the same request.');return false;}finally{setSavePending(!!pending.current);setBusy(false);setSavingAgent(undefined);}
 }
 useEffect(()=>{function retry(){if(pending.current&&!busy)void save(pending.current.body.action);}window.addEventListener('la-workforce-retry-save',retry);return()=>window.removeEventListener('la-workforce-retry-save',retry);});
 return <div className="workforce ai-hub">
  {busy&&<p className="ai-save-status" role="status">Saving your update…</p>}{error&&<p role="alert" className="workforce-error">{error}</p>}{saved&&<p className="ai-save-status" role="status">{saved.replace('Saved to Task Management.','Saved. Saved to the linked task.')}</p>}
  {savePending&&<p role="status">Save confirmation is pending. <Button disabled={busy} onClick={()=>void save(pending.current!.body.action)}>Retry original save</Button></p>}
  <AIWorkbench data={data} loadError={data?undefined:error} profile={profile} locked={locked} focusTaskId={selected} onSave={save} onProfile={choose} onRefresh={()=>void load()} savingProfile={savingAgent} onTools={openTools} onSelect={t=>{setProfile(t.assignment.profile);setSelected(t.id);setAssignOpen(false);setProgressFor('');openTools();}} onProgress={t=>{setProfile(t.assignment.profile);setSelected(t.id);setAssignOpen(false);setProgressFor(t.id);openTools();}} onAssign={assignNext}/>
  <Dialog open={toolsOpen} onOpenChange={setToolsOpen}><DialogContent className="workforce ai-task-panel" onCloseAutoFocus={e=>{e.preventDefault();toolsOpener.current?.focus();}}><header className="ai-task-panel-heading"><DialogTitle>Task tools & history</DialogTitle><DialogDescription>Inspect assignments and records without leaving your workspace.</DialogDescription></header><div className="ai-task-panel-body">{error&&<p role="alert" className="workforce-error">{error}</p>}{saved&&<p role="status">{saved}</p>}{savePending&&<p role="status">Save confirmation is pending. <Button disabled={busy} onClick={()=>void save(pending.current!.body.action)}>Retry original save</Button></p>}
  <section className="workforce-role-brief" aria-label="Selected role responsibilities"><span className="workforce-agent-icon"><RoleIcon size={21}/></span><div><h2>{role.name}</h2><p>{role.deliverables}</p><details><summary className="site-native-chevron">Scope & boundaries</summary><small>{role.boundary}</small></details></div></section>
  {!data&&!error&&<p role="status">Loading task records…</p>}
  {data&&<div className="workforce-columns"><details className="ai-task-queue" open={!task||assignOpen}><summary className="site-native-chevron">Assignments · {visible.length}{task?` · ${task.id} selected`:""}</summary>
   <div className="workforce-queue-head"><h3><ListChecks size={17}/>Task queue</h3><label>Show<select aria-label="Task state filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All states</option>{Object.entries(STATE_LABELS).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>
   {visible.length?visible.map(t=><button className="workforce-task" key={t.id} aria-pressed={selected===t.id} disabled={locked} onClick={()=>{setSelected(t.id);resetEvidence();}}><strong>{t.title}</strong><span>{STATE_LABELS[t.assignment.state]}</span>{t.assignment.request&&<span>Data · {t.assignment.request.stage}{t.assignment.request.email?' · email '+t.assignment.request.email.status:' · planner coordination'}</span>}<small>{t.id} · {t.assignee} · {t.deadline||'No deadline'}</small><small>Last record: {t.assignment.events.at(-1)?.at||'Unavailable'}</small></button>):<p>No assignments in this view.</p>}
   {data.canEdit&&profile!=='video'&&<details ref={assignForm} open={assignOpen} onToggle={e=>setAssignOpen(e.currentTarget.open)} className="workforce-assign"><summary className="site-native-chevron">Assign new work</summary><fieldset disabled={locked}>
    {ROLE_BRIEFS[profile]&&<Button variant="outline" onClick={template}>Use role brief</Button>}
    {profile==='coordinator'&&<label className="workforce-checkbox"><input type="checkbox" checked={requestMode} onChange={e=>setRequestMode(e.target.checked)}/>This is a data request</label>}
    {followUpSource&&<p role="status">Following up on {followUpSource}. Review the carried context before assigning.</p>}
    <label>Title<Input value={title} maxLength={200} onChange={e=>setTitle(e.target.value)}/></label>
    <label>{requestMode&&profile==='coordinator'?'Exact information needed and acceptance criteria':'Brief and acceptance criteria'}<Textarea value={brief} maxLength={6000} onChange={e=>setBrief(e.target.value)}/></label>
    {requestMode&&profile==='coordinator'&&<label>Department / team<Input value={department} maxLength={100} onChange={e=>setDepartment(e.target.value)}/></label>}
    {profile==='quality'&&<label>Current CI reference (HTTPS)<Input type="url" value={ciSourceUrl} maxLength={2000} onChange={e=>setCiSourceUrl(e.target.value)}/></label>}
    <label>Related record<select aria-label="Related record" value={parent} onChange={e=>setParent(e.target.value)}><option value="">Select content or project</option>{data.parents.map(p=><option key={p.source+':'+p.id} value={p.source+':'+p.id}>{p.title} · {p.id}</option>)}</select></label>
    <label>{requestMode&&profile==='coordinator'?'Data owner / recipient':'Accountable team member'}<select aria-label="Accountable team member" value={assignee} onChange={e=>setAssignee(e.target.value)}><option value="">Choose existing member</option>{data.team.map(n=><option key={n}>{n}</option>)}</select></label>
    {requestMode&&profile==='coordinator'&&<small>Requests and follow-ups stay in planner tasks and notifications. The selected member remains the named data owner.</small>}
    <small>Roles receive no separate login or additional access. The Coordinator can receive Local Alike work from bass@localalike.com; outgoing coordination stays in the planner.</small>
    <label>Start date<Input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)}/></label><label>Next action<Input value={nextTaskAction} maxLength={500} onChange={e=>setNextTaskAction(e.target.value)}/></label><label>Delivery deadline<Input type="date" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>
    <p><small>{data.controls[profile]?'This agent is on. Work can be picked up within its approved scope.':'This agent is off. Assignments are saved and wait until you turn it on.'}</small></p>
    <Button variant="outline" disabled={!title.trim()||!brief.trim()||!parent||!assignee||!startDate||!deadline||!nextTaskAction.trim()} onClick={()=>void save('assign',{purpose:'definition_review'})}>Request AI improve task definition</Button><small>Optional: return a clearer brief, acceptance criteria and missing questions for your review. This queues a separate definition review; it does not execute the task. Or queue your task directly below.</small>
    <Button disabled={!title.trim()||!brief.trim()||!parent||!assignee||!startDate||!deadline||!nextTaskAction.trim()||profile==='quality'&&!ciSourceUrl.trim()||profile==='coordinator'&&requestMode&&(!department.trim()||!deadline)} onClick={()=>void save('assign')}>{requestMode&&profile==='coordinator'?'Queue data request':'Queue assignment'}</Button>
   </fieldset></details>}
  </details><section className="workforce-detail">{task?<>
   <h3>{task.title}</h3><TaskSummary task={task} supervision={controlTask(data.tasks)?.assignment.supervision?.[task.assignment.profile]}/>{task.assignment.purpose==='definition_review'&&<p>Task definition review only · return a proposal for human review.</p>}<p>{STATE_LABELS[task.assignment.state]}</p><details className="ai-task-disclosure"><summary className="site-native-chevron">Assignment brief</summary><p className="workforce-text">{task.brief}</p></details><small>Task Management status: {task.taskStatus||'Unset'} · {task.id}</small>
   {task.assignment.request&&<article className="workforce-deliverable"><h4>Data request · {task.assignment.request.stage}</h4><p>{task.assignment.request.department} · {task.assignment.request.recipient}</p><p>Historical email record: {task.assignment.request.email?.status==='sent'?'Sent · recorded from provider evidence':task.assignment.request.email?.status==='unknown'?'Uncertain · reconcile Sent mail first':'Not sent'}</p>{task.assignment.request.email?.lastSentAt&&<small>Last sent: {task.assignment.request.email.lastSentAt} · {task.assignment.request.email.sentCount} recorded sends</small>}{task.assignment.request.evidenceUrl&&<a href={task.assignment.request.evidenceUrl} target="_blank" rel="noopener noreferrer">Open verified data source</a>}
    {email&&<details><summary className="site-native-chevron">Prepared email and delivery evidence</summary><p>From: {email.from}<br/>To: {email.to||'Missing directory email'}</p><strong>{email.subject}</strong><p className="workforce-text">{email.body}</p><small>{email.deliveryNote}</small>{email.blocked&&<p>{email.blocked}</p>}
     {data.canEdit&&<fieldset disabled={locked}><label>Gmail message reference<Input value={messageId} maxLength={200} onChange={e=>setMessageId(e.target.value)}/></label><label>Gmail thread reference (optional)<Input value={threadId} maxLength={200} onChange={e=>setThreadId(e.target.value)}/></label><small>Only record an actual Gmail send result. Preparing this draft does not send email.</small><Button disabled={!note.trim()||!messageId.trim()||!email.to} onClick={()=>void save('recordEmailSent')}>Record confirmed email</Button><Button variant="outline" disabled={!note.trim()} onClick={()=>void save('recordEmailUnknown')}>Record uncertain delivery</Button></fieldset>}
    </details>}
   </article>}
   {task.assignment.ciSourceUrl&&<p><a href={task.assignment.ciSourceUrl} target="_blank" rel="noopener noreferrer">Open this assignment’s CI reference</a></p>}
   {task.assignment.qualityReview&&<p>Quality outcome: {task.assignment.qualityReview.decision.replaceAll('_',' ')}. This report does not change graphic or publishing approval.</p>}
   {task.assignment.deliverable&&<details className="workforce-deliverable ai-task-disclosure"><summary className="site-native-chevron">Returned deliverable</summary><p className="workforce-text">{task.assignment.deliverable.text}</p>{task.assignment.deliverable.url&&<a href={task.assignment.deliverable.url} target="_blank" rel="noopener noreferrer">Open deliverable</a>}<small>Submitted by {task.assignment.deliverable.actor} · {task.assignment.deliverable.at}</small></details>}
   {data.canEdit&&<LiveActivityControls task={task} tasks={data.tasks} enabled={!!data.controls[task.assignment.profile]} actor={data.actorEmail} locked={locked} onSave={save}/>}
   <details className="ai-task-disclosure"><summary className="site-native-chevron">Messages and activity · {task.assignment.events.length}</summary><p>Updates are asynchronous and attributed to the signed-in member. Recorded work is not a live presence indicator.</p>
   <ol className="workforce-events">{task.assignment.events.map((e,i)=><li key={i}><strong>{e.action} · {e.actor}</strong><small>{e.at}</small><QuickReview brief={e.brief}/><details><summary className="site-native-chevron">Full record</summary><p className="workforce-text">{e.text}</p>{e.approvalVersion&&<ApprovedVersion snapshot={e.approvalVersion}/>}</details></li>)}</ol></details>
   {/* Completed and standing work can still receive progress: it adds a record and changes no status or decision. */}{data.canEdit&&<ProgressSummaryEditor key={task.id+(progressFor===task.id?':open':'')} open={progressFor===task.id} disabled={locked} onSave={extra=>save('message',extra)}/>}
   {data.canEdit&&<details className="ai-task-disclosure"><summary className="site-native-chevron">Update task</summary><fieldset disabled={locked}>
    <label>Message, progress evidence or review note<Textarea value={note} maxLength={10000} onChange={e=>setNote(e.target.value)}/></label>
    <label>{task.assignment.profile==='quality'?'Reviewed creative / evidence link (HTTPS)':'Deliverable / verified source link (HTTPS)'}<Input type="url" value={url} maxLength={2000} onChange={e=>setUrl(e.target.value)}/></label>
    {task.assignment.profile==='quality'&&<label>Quality outcome<select aria-label="Quality outcome" value={qualityDecision} onChange={e=>setQualityDecision(e.target.value as QualityDecision)}><option value="changes_requested">Changes requested</option><option value="pass">Pass</option><option value="blocked">Blocked / cannot verify</option></select></label>}
    <details><summary className="site-native-chevron">Ask the person who owns missing information</summary><label>Requested respondent<select value={questionRespondent} onChange={e=>setQuestionRespondent(e.target.value)}><option value="">Choose an existing member</option>{data.contacts.filter(c=>c.email).map(c=><option key={c.email} value={c.email}>{c.name} · {c.email}</option>)}</select></label><label>Why is the answer needed?<Input value={questionWhy} maxLength={1000} onChange={e=>setQuestionWhy(e.target.value)}/></label><label>What work is waiting?<Input value={waitingWork} maxLength={1000} onChange={e=>setWaitingWork(e.target.value)}/></label><label>Next action after answering<Input value={questionNext} maxLength={500} onChange={e=>setQuestionNext(e.target.value)}/></label><label>Proposed response checkpoint (Bangkok)<Input type="datetime-local" value={responseDate} onChange={e=>setResponseDate(e.target.value)}/></label><Button disabled={!note.trim()||!questionRespondent||!questionWhy.trim()||!waitingWork.trim()||!questionNext.trim()||!responseDate} onClick={()=>void save('ask',{questionRoute:{respondent:questionRespondent,why:questionWhy,waitingWork,nextAction:questionNext},answerAt:new Date(responseDate+'+07:00').toISOString(),answerReason:questionWhy,lateConsequence:waitingWork,nextAction:questionNext})}>Save linked question</Button><small>The question uses this task and history. The recipient must already have source access. No external message is sent.</small></details><div className="workforce-actions"><Button disabled={!note.trim()} onClick={()=>void save('message')}>Send update</Button>
     {actsAsAssignee&&['queued','revision','blocked'].includes(task.assignment.state)&&<Button disabled={!note.trim()} onClick={()=>void save('start')}>Record work started</Button>}
     {task.assignment.request&&task.assignment.request.stage!=='verified'&&task.assignment.state!=='approved'&&<><Button variant="outline" disabled={!note.trim()} onClick={()=>void save('followup')}>Record site follow-up</Button>{task.assignment.request.stage==='requested'&&<Button disabled={!note.trim()} onClick={()=>void save('receive')}>Record data received</Button>}{task.assignment.request.stage==='received'&&<Button disabled={!note.trim()||!url.trim()} onClick={()=>void save('verify')}>Verify received data</Button>}</>}
     {actsAsAssignee&&['working','revision'].includes(task.assignment.state)&&<Button disabled={!note.trim()||!!task.assignment.request&&task.assignment.request.stage!=='verified'} onClick={()=>void save('submit')}>Return deliverable</Button>}
     {!actsAsAssignee&&['queued','revision','blocked','working'].includes(task.assignment.state)&&<small>Only {task.assignee||'the assignee'} or an Admin can start or return this work. You can still add notes and questions.</small>}
     {task.assignment.state!=='approved'&&<Button variant="outline" disabled={!note.trim()} onClick={()=>void save('block')}>Report blocker</Button>}
     {task.assignment.state==='review'&&<><Button disabled={!note.trim()} onClick={()=>void save('approve')}>Approve deliverable</Button><Button variant="outline" disabled={!note.trim()} onClick={()=>void save('revise')}>Request revision</Button></>}
    </div>
   </fieldset></details>}
  </>:<div className="workforce-empty-detail"><AIOrb size={44}/><h3>Work, in focus.</h3><p>Select an assignment to read requests, messages and returned work.</p></div>}</section></div>}
 </div></DialogContent></Dialog></div>;
}
