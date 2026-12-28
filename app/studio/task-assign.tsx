'use client';
import {DateInput} from '@/components/ui/date-input';
// "Add step → Task" has two paths:
//  • Task for a person: choose a department or an active project, then the person. The usual task editor opens with them assigned.
//  • Task for AI: choose a department, then one of its agents, then the brief. Saved through AI Workforce (its rules apply).
import {useEffect,useMemo,useRef,useState} from 'react';
import {Building2,FolderKanban} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {DialogDescription,DialogTitle} from '@/components/ui/dialog';
import RecordPopup,{RecordPopupHeader} from './record-popup';
import AgentCharacter from '@/app/workforce/agent-character';
import {AGENT_IDENTITIES} from '@/app/workforce/agent-identity';
import type {AssignOptions,AssignPerson,AssignProject} from '@/lib/work/assign-options';
import type {ProfileId} from '@/lib/workforce/model';
import './approval-step.css';
import './task-assign.css';

async function load<T>(url:string):Promise<T>{const r=await fetch(url,{cache:'no-store'});const j=await r.json().catch(()=>({})) as T&{error?:string};if(!r.ok)throw Error(j.error||'Could not load.');return j;}
const today=()=>new Date(Date.now()+7*3600e3).toISOString().slice(0,10);

/** Why someone is listed here: lead of the department, on one of its projects, or from outside the company. Plain members carry no tag. */
const personTag=(p:AssignPerson)=>[p.role==='lead'?'Lead':p.role==='project'?(p.via?'Project · '+p.via:'Project'):'',p.external?'External':''].filter(Boolean).join(' · ');

/** Person path. onPick('') leaves the task unassigned. */
export function TaskForPerson({project,onPick,onClose}:{project?:{id:string;title:string};onPick:(name:string,department?:string)=>void;onClose:()=>void}){
 const [options,setOptions]=useState<AssignOptions|null>(null),[error,setError]=useState(''),[by,setBy]=useState<'department'|'project'>('department'),[department,setDepartment]=useState(''),[projectId,setProjectId]=useState(project?.id||''),[projectPeople,setProjectPeople]=useState<AssignPerson[]|null>(null),[person,setPerson]=useState('');
 useEffect(()=>{load<AssignOptions>('/api/work/assign-options').then(o=>{setOptions(o);if(!o.departments.length)setBy('project');}).catch(e=>setError(e.message));},[]);
 useEffect(()=>{setProjectPeople(null);setPerson('');if(by!=='project'||!projectId)return;let live=true;load<{people:AssignPerson[]}>('/api/work/assign-options?project='+encodeURIComponent(projectId)).then(r=>{if(live)setProjectPeople(r.people);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[by,projectId]);
 const projects=useMemo(()=>{const list=options?.projects||[];return project&&!list.some(p=>p.id===project.id)?[project,...list]:list;},[options,project]);
 const projectDepartment=(projects as AssignProject[]).find(p=>p.id===projectId)?.department||'';
 const people=by==='department'?options?.departments.find(d=>d.id===department)?.people||null:projectPeople;
 return <RecordPopup onClose={onClose} className="approval-editor task-assign" aria-describedby={undefined}>
  <RecordPopupHeader><DialogTitle>Task for a person</DialogTitle><DialogDescription>Choose a department or an active project, then who does the work.</DialogDescription></RecordPopupHeader>
  <div className="approval-form">
   {!options&&!error&&<p role="status">Loading people…</p>}
   {options&&<>
    <div className="task-assign-by" role="radiogroup" aria-label="Find the person by">
     {options.departments.length>0&&<button type="button" role="radio" aria-checked={by==='department'} onClick={()=>{setBy('department');setPerson('');}}><Building2 size={15}/>Department</button>}
     <button type="button" role="radio" aria-checked={by==='project'} onClick={()=>{setBy('project');setPerson('');}}><FolderKanban size={15}/>Active project</button>
    </div>
    {by==='department'?<label>Department<select data-plain value={department} onChange={e=>{setDepartment(e.target.value);setPerson('');}}><option value="">Choose a department</option>{options.departments.map(d=><option key={d.id} value={d.id}>{d.label} ({d.people.length?d.people.length:'nobody yet'})</option>)}</select></label>
    :<label>Project<select data-plain value={projectId} onChange={e=>setProjectId(e.target.value)}><option value="">Choose an active project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}
    {people&&(people.length?<fieldset className="task-assign-people"><legend>Person</legend>{people.map(p=><label key={p.email} className="approval-radio"><input type="radio" name="task-person" checked={person===p.name} onChange={()=>setPerson(p.name)}/><span>{p.name}</span>{personTag(p)&&<small className="task-assign-tag">{personTag(p)}</small>}</label>)}</fieldset>
     :<p className="approval-note">{by==='project'?'Nobody can open this project yet. Add them in the project’s access settings first.':'Nobody is in this department yet. Add people to it in People & Access, or choose an active project.'}</p>)}
    {by==='project'&&projectId&&!projectPeople&&!error&&<p role="status">Loading the project’s people…</p>}
   </>}
   {error&&<p role="alert" className="approval-error">{error}</p>}
  </div>
  <footer className="approval-footer"><Button type="button" variant="ghost" onClick={()=>onPick('')}>Skip, leave unassigned</Button><Button type="button" disabled={!person} onClick={()=>onPick(person,by==='department'?department:projectDepartment)}>Continue</Button></footer>
 </RecordPopup>;
}

/** AI path. parent is the saved content or project the task belongs to. */
export function TaskForAi({parent,onClose,onSaved}:{parent:{source:'Planner'|'Project';id:string;title:string};onClose:()=>void;onSaved:()=>void|Promise<void>}){
 const [options,setOptions]=useState<AssignOptions|null>(null),[error,setError]=useState(''),[department,setDepartment]=useState(''),[profile,setProfile]=useState<ProfileId|''>(''),[title,setTitle]=useState(''),[brief,setBrief]=useState(''),[start,setStart]=useState(today()),[deadline,setDeadline]=useState(''),[assignee,setAssignee]=useState(''),[next,setNext]=useState(''),[ci,setCi]=useState(''),[busy,setBusy]=useState(false);
 const requestId=useRef('assign-'+crypto.randomUUID());
 useEffect(()=>{load<AssignOptions>('/api/work/assign-options').then(setOptions).catch(e=>setError(e.message));},[]);
 const withAgents=options?.departments.filter(d=>d.agents.length)||[];
 const agents=withAgents.find(d=>d.id===department)?.agents||[];
 const everyone=useMemo(()=>[...new Map((options?.departments||[]).flatMap(d=>d.people).filter(p=>!p.external).map(p=>[p.email,p])).values()].sort((a,b)=>a.name.localeCompare(b.name)),[options]);
 const ready=profile&&title.trim()&&start&&deadline&&start<=deadline&&assignee&&next.trim()&&(profile!=='quality'||ci.trim());
 const save=async()=>{setBusy(true);setError('');try{
  const r=await fetch('/api/workforce',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'assign',requestId:requestId.current,profile,title:title.trim(),brief:brief.trim(),startDate:start,deadline,assignee,nextTaskAction:next.trim(),parentSource:parent.source,parentId:parent.id,...(profile==='quality'?{ciSourceUrl:ci.trim()}:{})})});
  const j=await r.json().catch(()=>({})) as {error?:string};if(!r.ok)throw Error(j.error||'The AI task could not be saved.');
  await onSaved();
 }catch(e){setError(e instanceof Error?e.message:'The AI task could not be saved.');}finally{setBusy(false);}};
 return <RecordPopup onClose={onClose} className="approval-editor task-assign" aria-describedby={undefined}>
  <RecordPopupHeader><DialogTitle>Task for AI</DialogTitle><DialogDescription>Choose a department, then one of its AI agents. The agent works on {parent.title||parent.id} and returns its work for approval.</DialogDescription></RecordPopupHeader>
  <div className="approval-form">
   {!options&&!error&&<p role="status">Loading agents…</p>}
   {options&&!options.canAssignAi&&<p className="approval-note">Assigning AI work needs task editing access in AI Workforce.</p>}
   {options?.canAssignAi&&<>
    <label>Department<select data-plain value={department} onChange={e=>{setDepartment(e.target.value);setProfile('');}}><option value="">Choose a department</option>{withAgents.map(d=><option key={d.id} value={d.id}>{d.label} ({d.agents.length} AI)</option>)}</select></label>
    {department&&<fieldset className="task-assign-agents"><legend>AI agent</legend>{agents.map(id=>{const who=AGENT_IDENTITIES[id as keyof typeof AGENT_IDENTITIES];return <label key={id} className="task-assign-agent" data-selected={profile===id||undefined}><input type="radio" name="task-agent" checked={profile===id} onChange={()=>setProfile(id)}/><AgentCharacter profile={id} size={34}/><span><b>{who?.name||id}</b><small>{who?.role||''}</small></span></label>;})}</fieldset>}
    {profile&&<>
     <label>Task<input data-plain type="text" value={title} maxLength={200} placeholder="What should the agent deliver?" onChange={e=>setTitle(e.target.value)}/></label>
     <label>Brief<textarea data-plain rows={4} value={brief} maxLength={6000} placeholder="Context, sources and what good looks like" onChange={e=>setBrief(e.target.value)}/></label>
     <div className="task-assign-dates"><label>Start<DateInput data-plain type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label>Deadline<DateInput data-plain type="date" value={deadline} min={start} onChange={e=>setDeadline(e.target.value)}/></label></div>
     <label>Accountable person<select data-plain value={assignee} onChange={e=>setAssignee(e.target.value)}><option value="">Who owns the result?</option>{everyone.map(p=><option key={p.email} value={p.name}>{p.name}</option>)}</select></label>
     <label>Next action<input data-plain type="text" value={next} maxLength={500} placeholder="The agent’s first step" onChange={e=>setNext(e.target.value)}/></label>
     {profile==='quality'&&<label>Current CI link<input data-plain type="url" value={ci} placeholder="https://…" onChange={e=>setCi(e.target.value)}/></label>}
     <p className="approval-note">The agent’s work comes back as an approval for the Marketing Lead. Nothing is published, sent or paid by assigning it.</p>
    </>}
   </>}
   {error&&<p role="alert" className="approval-error">{error}</p>}
  </div>
  <footer className="approval-footer"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="button" disabled={busy||!ready} onClick={()=>void save()}>{busy?'Assigning…':'Assign to AI'}</Button></footer>
 </RecordPopup>;
}
