'use client';
import {useEffect,useRef,useState} from 'react';
import {Activity,ArrowUpRight,AudioLines,CheckCheck,ChevronDown,Compass,FlaskConical,Layers3,Lightbulb,ListChecks,Megaphone,RefreshCw,ShieldCheck,Sparkles,Users,Waypoints} from 'lucide-react';
import CoordinatorCommand from './coordinator-command';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {PROFILES,LEGACY_VIDEO,profileInfo,STATE_LABELS,type Assignment,type ProfileId,type QualityDecision} from '@/lib/workforce/model';
import {ROLE_BRIEFS} from '@/lib/workforce/briefs';
import type {Command} from '@/lib/workforce/service';
import type {Contact,requestEmail} from '@/lib/workforce/email';
import {pendingQuestions} from '@/lib/workforce/controls';
import './workforce.css';

type Task={id:string;title:string;brief:string;deadline:string;assignee:string;taskStatus:string;raw:string;assignment:Assignment;emailDraft:ReturnType<typeof requestEmail>};
type Data={controls:Partial<Record<ProfileId,boolean>>;controlTaskId?:string;canControl:boolean;tasks:Task[];parents:Array<{source:'Planner'|'Project';id:string;title:string}>;team:string[];contacts:Contact[];canEdit:boolean;execution:{detail:string}};
export default function WorkforcePage(){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[profile,setProfile]=useState<ProfileId>('coordinator'),[selected,setSelected]=useState('');
 const [title,setTitle]=useState(''),[brief,setBrief]=useState(''),[parent,setParent]=useState(''),[assignee,setAssignee]=useState(''),[deadline,setDeadline]=useState('');
 const [note,setNote]=useState(''),[url,setUrl]=useState(''),[filter,setFilter]=useState('all'),[saved,setSaved]=useState('');
 const [requestMode,setRequestMode]=useState(false),[department,setDepartment]=useState(''),[ciSourceUrl,setCiSourceUrl]=useState(''),[qualityDecision,setQualityDecision]=useState<QualityDecision>('changes_requested');
 const [messageId,setMessageId]=useState(''),[threadId,setThreadId]=useState('');

 const [savePending,setSavePending]=useState(false),[commandLocked,setCommandLocked]=useState(false);
 const roleIcons={coordinator:Waypoints,social:Megaphone,quality:ShieldCheck,research:FlaskConical,ads:Activity,join_tour:Compass,marketing_project:Layers3,fund_outreach:Users,proposal_fund:Lightbulb,video:AudioLines};
 const [answers,setAnswers]=useState<Record<string,string>>({});
 const assignForm=useRef<HTMLDetailsElement>(null);
 const [assignOpen,setAssignOpen]=useState(false);
 useEffect(()=>{if(assignOpen)assignForm.current?.scrollIntoView({behavior:'smooth',block:'start'});},[assignOpen,profile]);
 const pending=useRef<{body:Command;at:number}|null>(null);
 async function load(){
  setError('');try{const response=await fetch('/api/workforce',{cache:'no-store'}),result=await response.json() as Data & {error?:string};if(!response.ok)throw Error(result.error||'Unable to load workforce');setData(result);}catch(e){setError(e instanceof Error?e.message:'Unable to load workforce');}
 }
 useEffect(()=>{queueMicrotask(()=>void load());},[]);
 useEffect(()=>{function openLinkedTask(){const id=new URLSearchParams(window.location.search).get('task'),found=data?.tasks.find(t=>t.id===id);if(found){setProfile(found.assignment.profile);setSelected(found.id);}}openLinkedTask();window.addEventListener('popstate',openLinkedTask);return()=>window.removeEventListener('popstate',openLinkedTask);},[data]);
 const task=data?.tasks.find(t=>t.id===selected),role=profileInfo(profile);
 const visible=data?.tasks.filter(t=>t.assignment.profile===profile&&(filter==='all'||t.assignment.state===filter))||[];
 const profiles:ReadonlyArray<ReturnType<typeof profileInfo>>=data?.tasks.some(t=>t.assignment.profile==='video')?[...PROFILES,LEGACY_VIDEO]:PROFILES;
 const locked=busy||savePending||commandLocked;
 const questions=data?.tasks.flatMap(t=>pendingQuestions(t.assignment))||[],openTasks=data?.tasks.filter(t=>t.assignment.state!=='approved')||[],reviewTasks=openTasks.filter(t=>t.assignment.state==='review');
 const RoleIcon=roleIcons[profile];
 const email=task?.emailDraft;
 function resetEvidence(){setNote('');setUrl('');setMessageId('');setThreadId('');setQualityDecision('changes_requested');}
 function choose(id:ProfileId){setProfile(id);setSelected('');setRequestMode(false);setDepartment('');resetEvidence();}
 function template(){const t=ROLE_BRIEFS[profile];if(t){setTitle(t.title);setBrief(t.brief);}}
 async function save(action:string,extra:Partial<Command>={}){
  if(busy||commandLocked)return;setBusy(true);setError('');setSaved('');
  try{
   if(!pending.current){
    const p=data?.parents.find(p=>p.source+':'+p.id===parent);
    pending.current={at:Date.now(),body:{action,requestId:crypto.randomUUID(),...(action==='assign'?{profile,title,brief,assignee,deadline,parentId:p?.id,parentSource:p?.source,...(profile==='coordinator'&&requestMode&&extra.purpose!=='definition_review'?{requestDepartment:department}:{}),...(profile==='quality'?{ciSourceUrl}:{})}:{id:task?.id,expectedRemarks:task?.raw,text:note,url,qualityDecision,...(action==='recordEmailSent'?{providerMessageId:messageId,...(threadId?{providerThreadId:threadId}:{}),recipientEmail:email?.to,senderEmail:email?.from,emailKind:email?.kind}:{})}),...extra}};
   }
   if(Date.now()-pending.current.at>5*60*60*1000)throw Error('The retry window has ended. Check Task Management for the saved result before creating another assignment.');
   const response=await fetch('/api/workforce',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pending.current.body)}),result=await response.json() as {error?:string;id?:string};
   if(!response.ok){if(response.status<500)pending.current=null;throw Error(result.error||'Save not confirmed.');}
   const assigned=pending.current.body.action==='assign';pending.current=null;setSaved('Saved to Task Management.');
   if(assigned){setTitle('');setBrief('');if(result.id)setSelected(result.id);}
   if(pending.current===null&&action==='answer')setAnswers(a=>({...a,[String(extra.questionRef)]:''}));
   resetEvidence();window.dispatchEvent(new Event('la-task-notices-change'));await load();
  }catch(e){setError(e instanceof Error?e.message:'Save not confirmed. Retry the same request.');}finally{setSavePending(!!pending.current);setBusy(false);}
 }
 return <div className="workforce">
  <header className="workforce-heading"><div className="workforce-title"><span className="ai-workspace-mark"><Sparkles size={25}/></span><div><span className="eyebrow">Local Alike · Intelligence workspace</span><h1>Your AI team.</h1><p>One place to direct work and review what comes back.</p></div></div><Button variant="ghost" disabled={busy||commandLocked} onClick={()=>void load()}><RefreshCw size={15}/>Refresh</Button></header>
  <section className="workforce-overview" aria-label="Workspace summary"><article className="workforce-coordinator-card"><span className="workforce-card-label"><Waypoints size={16}/>Team Coordinator</span><strong>Clarity across every project.</strong><p>Follow-ups, evidence and decisions, brought together.</p><span className="workforce-live-state"><i className={data?.controls.coordinator?'is-enabled':''}/>{data?(data.controls.coordinator?'Enabled for assigned work':'Paused'):'Loading status…'}</span></article><article><span className="workforce-card-label">Needs your answer</span><strong>{data?questions.length:'—'}</strong><p>Decisions waiting for you</p></article><article><span className="workforce-card-label">Open work</span><strong>{data?openTasks.length:'—'}</strong><p>{data?reviewTasks.length+' ready for review':'Reading assignments…'}</p></article></section>
  <details className="workforce-guidance"><summary><ShieldCheck size={15}/>Ownership & execution<span>Human decisions. Recorded progress.</span></summary><section className="workforce-ownership" aria-label="Team structure"><div><strong>You · Marketing Lead</strong><p>Direction, priorities, budgets and final decisions.</p></div><div><strong>P’A · Human Creative Owner</strong><p>Planner member A owns graphics, video and creative production. AI checks the finished work against your CI.</p></div><div><strong>Team Coordinator</strong><p>Requests data, follows up, checks evidence and brings decisions to you.</p></div></section><aside className="workforce-connection"><strong>Automatic execution · not verified</strong><p>{data?.execution.detail||'Checking existing task sources. Profiles describe responsibilities, not live presence.'}</p><small>Existing task permissions and accountable team members apply. No paid AI API, credits or extra service is configured. Ad spending and launches need your explicit approval.</small></aside></details>
  {error&&<p role="alert" className="workforce-error">{error}</p>}{saved&&<p role="status">{saved}</p>}
  {savePending&&<p role="status">Save confirmation is pending. <Button disabled={busy} onClick={()=>void save(pending.current!.body.action)}>Retry original save</Button></p>}
  {data&&<section className="workforce-inbox" aria-label="Needs your answer"><div className="workforce-section-title"><h2><MessageInbox/>Needs your answer</h2><span>{questions.length} waiting</span></div><p>Your answer returns to the linked task. Approval stays separate.</p>
   {data.tasks.flatMap(t=>pendingQuestions(t.assignment).map(q=><details className="workforce-question" key={t.id+q.ref}><summary><span><strong>{t.title}</strong><small>{t.id} · {q.text.slice(0,110)}{q.text.length>110?'…':''}</small></span><ChevronDown size={15}/></summary><article><strong>{t.title} · {t.id}</strong><small>{q.at}</small><details><summary>{q.text.slice(0,160)}{q.text.length>160?'…':''}</summary><p className="workforce-text">{q.text}</p></details><Button variant="outline" onClick={()=>{setProfile(t.assignment.profile);setSelected(t.id);}}>Open task</Button>{data.canControl&&<><label>Your answer<Textarea maxLength={3000} value={answers[q.ref]||''} disabled={locked} onChange={e=>setAnswers(a=>({...a,[q.ref]:e.target.value}))}/></label><Button disabled={locked||!answers[q.ref]?.trim()} onClick={()=>void save('answer',{id:t.id,expectedRemarks:t.raw,questionRef:q.ref,text:answers[q.ref]})}>Send answer to Coordinator</Button></>}</article></details>))}
   {!data.tasks.some(t=>pendingQuestions(t.assignment).length>0)&&<p>You’re all caught up. New questions will appear here.</p>}
  </section>}
  <div className="workforce-section-title workforce-agents-title"><h2>Agents</h2><span>{data?Object.values(data.controls).filter(Boolean).length:0} enabled · select a role to see its work</span></div><div className="workforce-profiles" aria-label="AI roles">{profiles.map(p=>{const Icon=roleIcons[p.id];return <article key={p.id} className={profile===p.id?'is-selected':''}><button aria-pressed={profile===p.id} disabled={locked} onClick={()=>choose(p.id)}><span className="workforce-agent-top"><span className="workforce-agent-icon"><Icon size={19}/></span><ArrowUpRight size={14}/></span><strong>{p.name}</strong><span>{p.responsibility}</span><small>{data?data.tasks.filter(t=>t.assignment.profile===p.id&&t.assignment.state!=='approved').length+' open assignments':'Loading assignments…'}</small></button><div className="workforce-agent-actions"><span className="workforce-agent-state"><i className={data?.controls[p.id]?'is-enabled':''}/>{data?(data.controls[p.id]?'Enabled':'Paused'):'Loading…'}</span>{data?.canControl&&p.id!=='video'&&<Button variant="outline" role="switch" aria-checked={!!data.controls[p.id]} aria-label={p.name+' on or off'} disabled={locked||!data.controlTaskId} onClick={()=>{const control=data.tasks.find(t=>t.id===data.controlTaskId);if(control)void save('setAgent',{id:control.id,expectedRemarks:control.raw,profile:p.id,enabled:!data.controls[p.id]});}}>{data.controls[p.id]?'Turn off':'Turn on'}</Button>}{data?.canEdit&&p.id!=='video'&&<Button variant="outline" disabled={locked} onClick={()=>{choose(p.id);setAssignOpen(true);}}>Assign task</Button>}</div></article>;})}</div>
  <section className="workforce-role-brief" aria-label="Selected role responsibilities"><span className="workforce-agent-icon"><RoleIcon size={21}/></span><div><h2>{role.name}</h2><p>{role.deliverables}</p><details><summary>Scope & boundaries</summary><small>{role.boundary}</small></details></div></section>
  {!data&&!error&&<p role="status">Loading task records…</p>}
  {data&&<div className="workforce-columns"><section>
   <div className="workforce-queue-head"><h3><ListChecks size={17}/>Task queue</h3><label>Show<select aria-label="Task state filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All states</option>{Object.entries(STATE_LABELS).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>
   {visible.length?visible.map(t=><button className="workforce-task" key={t.id} aria-pressed={selected===t.id} disabled={locked} onClick={()=>{setSelected(t.id);resetEvidence();}}><strong>{t.title}</strong><span>{STATE_LABELS[t.assignment.state]}</span>{t.assignment.request&&<span>Data · {t.assignment.request.stage}{t.assignment.request.email?' · email '+t.assignment.request.email.status:' · planner coordination'}</span>}<small>{t.id} · {t.assignee} · {t.deadline||'No deadline'}</small><small>Last record: {t.assignment.events.at(-1)?.at||'Unavailable'}</small></button>):<p>No assignments in this view.</p>}
   {data.canEdit&&profile!=='video'&&<details ref={assignForm} open={assignOpen} onToggle={e=>setAssignOpen(e.currentTarget.open)} className="workforce-assign"><summary>Assign new work</summary><fieldset disabled={locked}>
    {ROLE_BRIEFS[profile]&&<Button variant="outline" onClick={template}>Use role brief</Button>}
    {profile==='coordinator'&&<label className="workforce-checkbox"><input type="checkbox" checked={requestMode} onChange={e=>setRequestMode(e.target.checked)}/>This is a data request</label>}
    <label>Title<Input value={title} maxLength={200} onChange={e=>setTitle(e.target.value)}/></label>
    <label>{requestMode&&profile==='coordinator'?'Exact information needed and acceptance criteria':'Brief and acceptance criteria'}<Textarea value={brief} maxLength={6000} onChange={e=>setBrief(e.target.value)}/></label>
    {requestMode&&profile==='coordinator'&&<label>Department / team<Input value={department} maxLength={100} onChange={e=>setDepartment(e.target.value)}/></label>}
    {profile==='quality'&&<label>Current CI reference (HTTPS)<Input type="url" value={ciSourceUrl} maxLength={2000} onChange={e=>setCiSourceUrl(e.target.value)}/></label>}
    <label>Related record<select aria-label="Related record" value={parent} onChange={e=>setParent(e.target.value)}><option value="">Select content or project</option>{data.parents.map(p=><option key={p.source+':'+p.id} value={p.source+':'+p.id}>{p.title} · {p.id}</option>)}</select></label>
    <label>{requestMode&&profile==='coordinator'?'Data owner / recipient':'Accountable team member'}<select aria-label="Accountable team member" value={assignee} onChange={e=>setAssignee(e.target.value)}><option value="">Choose existing member</option>{data.team.map(n=><option key={n}>{n}</option>)}</select></label>
    {requestMode&&profile==='coordinator'&&<small>Requests and follow-ups stay in planner tasks and notifications. The selected member remains the named data owner.</small>}
    <small>Roles receive no separate login or additional access. The Coordinator can receive Local Alike work from bass@localalike.com; outgoing coordination stays in the planner.</small>
    <label>Deadline<Input type="date" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>
    <p><small>{data.controls[profile]?'This agent is on. Work can be picked up within its approved scope.':'This agent is off. Assignments are saved and wait until you turn it on.'}</small></p>
    <Button variant="outline" disabled={!title.trim()||!brief.trim()||!parent||!assignee} onClick={()=>void save('assign',{purpose:'definition_review'})}>Request AI improve task definition</Button><small>Optional: return a clearer brief, acceptance criteria and missing questions for your review. This queues a separate definition review; it does not execute the task. Or queue your task directly below.</small>
    <Button disabled={!title.trim()||!brief.trim()||!parent||!assignee||profile==='quality'&&!ciSourceUrl.trim()||profile==='coordinator'&&requestMode&&(!department.trim()||!deadline)} onClick={()=>void save('assign')}>{requestMode&&profile==='coordinator'?'Queue data request':'Queue assignment'}</Button>
   </fieldset></details>}
  </section><section className="workforce-detail">{task?<>
   <h3>{task.title}</h3>{task.assignment.purpose==='definition_review'&&<p>Task definition review only · return a proposal for human review.</p>}<p>{STATE_LABELS[task.assignment.state]}</p><p className="workforce-text">{task.brief}</p><small>Task Management status: {task.taskStatus||'Unset'} · {task.id}</small>
   {task.assignment.request&&<article className="workforce-deliverable"><h4>Data request · {task.assignment.request.stage}</h4><p>{task.assignment.request.department} · {task.assignment.request.recipient}</p><p>Historical email record: {task.assignment.request.email?.status==='sent'?'Sent · recorded from provider evidence':task.assignment.request.email?.status==='unknown'?'Uncertain · reconcile Sent mail first':'Not sent'}</p>{task.assignment.request.email?.lastSentAt&&<small>Last sent: {task.assignment.request.email.lastSentAt} · {task.assignment.request.email.sentCount} recorded sends</small>}{task.assignment.request.evidenceUrl&&<a href={task.assignment.request.evidenceUrl} target="_blank" rel="noopener noreferrer">Open verified data source</a>}
    {email&&<details><summary>Prepared email and delivery evidence</summary><p>From: {email.from}<br/>To: {email.to||'Missing directory email'}</p><strong>{email.subject}</strong><p className="workforce-text">{email.body}</p><small>{email.deliveryNote}</small>{email.blocked&&<p>{email.blocked}</p>}
     {data.canEdit&&<fieldset disabled={locked}><label>Gmail message reference<Input value={messageId} maxLength={200} onChange={e=>setMessageId(e.target.value)}/></label><label>Gmail thread reference (optional)<Input value={threadId} maxLength={200} onChange={e=>setThreadId(e.target.value)}/></label><small>Only record an actual Gmail send result. Preparing this draft does not send email.</small><Button disabled={!note.trim()||!messageId.trim()||!email.to} onClick={()=>void save('recordEmailSent')}>Record confirmed email</Button><Button variant="outline" disabled={!note.trim()} onClick={()=>void save('recordEmailUnknown')}>Record uncertain delivery</Button></fieldset>}
    </details>}
   </article>}
   {task.assignment.ciSourceUrl&&<p><a href={task.assignment.ciSourceUrl} target="_blank" rel="noopener noreferrer">Open this assignment’s CI reference</a></p>}
   {task.assignment.qualityReview&&<p>Quality outcome: {task.assignment.qualityReview.decision.replaceAll('_',' ')}. This report does not change graphic or publishing approval.</p>}
   {task.assignment.deliverable&&<article className="workforce-deliverable"><h4>Returned deliverable</h4><p className="workforce-text">{task.assignment.deliverable.text}</p>{task.assignment.deliverable.url&&<a href={task.assignment.deliverable.url} target="_blank" rel="noopener noreferrer">Open deliverable</a>}<small>Submitted by {task.assignment.deliverable.actor} · {task.assignment.deliverable.at}</small></article>}
   <h4>Messages and activity</h4><p>Updates are asynchronous and attributed to the signed-in member. Recorded work is not a live presence indicator.</p>
   <ol className="workforce-events">{task.assignment.events.map((e,i)=><li key={i}><strong>{e.action} · {e.actor}</strong><small>{e.at}</small><p className="workforce-text">{e.text}</p></li>)}</ol>
   {data.canEdit&&<fieldset disabled={locked}>
    <label>Message, progress evidence or review note<Textarea value={note} maxLength={10000} onChange={e=>setNote(e.target.value)}/></label>
    <label>{task.assignment.profile==='quality'?'Reviewed creative / evidence link (HTTPS)':'Deliverable / verified source link (HTTPS)'}<Input type="url" value={url} maxLength={2000} onChange={e=>setUrl(e.target.value)}/></label>
    {task.assignment.profile==='quality'&&<label>Quality outcome<select aria-label="Quality outcome" value={qualityDecision} onChange={e=>setQualityDecision(e.target.value as QualityDecision)}><option value="changes_requested">Changes requested</option><option value="pass">Pass</option><option value="blocked">Blocked / cannot verify</option></select></label>}
    <div className="workforce-actions"><Button disabled={!note.trim()} onClick={()=>void save('message')}>Send update</Button><Button variant="outline" disabled={!note.trim()} onClick={()=>void save('ask')}>Ask Bass · add to daily inbox</Button>
     {['queued','revision','blocked'].includes(task.assignment.state)&&<Button disabled={!note.trim()} onClick={()=>void save('start')}>Record work started</Button>}
     {task.assignment.request&&task.assignment.request.stage!=='verified'&&task.assignment.state!=='approved'&&<><Button variant="outline" disabled={!note.trim()} onClick={()=>void save('followup')}>Record site follow-up</Button>{task.assignment.request.stage==='requested'&&<Button disabled={!note.trim()} onClick={()=>void save('receive')}>Record data received</Button>}{task.assignment.request.stage==='received'&&<Button disabled={!note.trim()||!url.trim()} onClick={()=>void save('verify')}>Verify received data</Button>}</>}
     {['working','revision'].includes(task.assignment.state)&&<Button disabled={!note.trim()||!!task.assignment.request&&task.assignment.request.stage!=='verified'} onClick={()=>void save('submit')}>Return deliverable</Button>}
     {task.assignment.state!=='approved'&&<Button variant="outline" disabled={!note.trim()} onClick={()=>void save('block')}>Report blocker</Button>}
     {task.assignment.state==='review'&&<><Button disabled={!note.trim()} onClick={()=>void save('approve')}>Approve deliverable</Button><Button variant="outline" disabled={!note.trim()} onClick={()=>void save('revise')}>Request revision</Button></>}
    </div>
   </fieldset>}
  </>:<div className="workforce-empty-detail"><Sparkles size={30}/><h3>Work, in focus.</h3><p>Select an assignment to read requests, messages and returned work.</p></div>}</section></div>}
 {data&&<CoordinatorCommand tasks={data.tasks} controlTaskId={data.controlTaskId} canEdit={data.canEdit} enabled={!!data.controls.coordinator} locked={busy||savePending} onLock={setCommandLocked} onRefresh={load}/>}
 </div>;
}
function MessageInbox(){return <CheckCheck size={17}/>;}
