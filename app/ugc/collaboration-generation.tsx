'use client';
import {useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import type {GenerationPlan} from '@/lib/ugc/generation-plan';
import type {GenerationJob} from '@/lib/ugc/generation-run';
type Job=GenerationJob&{canResume?:boolean};
type Result={owners?:string[];job?:Job|null;plan?:GenerationPlan;token?:string;canResume?:boolean;error?:string};
export default function CollaborationGeneration({id,onChanged,autoOpen=false}:{id:string;onChanged:()=>void;autoOpen?:boolean}){
 const [open,setOpen]=useState(false),[owners,setOwners]=useState<string[]>([]),[owner,setOwner]=useState(''),[plan,setPlan]=useState<GenerationPlan|null>(null),[token,setToken]=useState(''),[job,setJob]=useState<Job|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const mounted=useRef(true);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 async function request(body?:Record<string,unknown>):Promise<Result>{const r=await fetch('/api/ugc/generation'+(body?'':'?'+new URLSearchParams({collaborationId:id})),{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({collaborationId:id,...body})}:{})});const d=await r.json() as Result;if(!r.ok)throw Error(d.error||'Generation could not be confirmed.');return d;}
 async function load(){setOpen(true);setBusy(true);setError('');try{const d=await request();if(!mounted.current)return;setOwners(d.owners||[]);setJob(d.job||null);if(d.job)setPlan(d.job.plan);}catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Could not load generation.');}finally{if(mounted.current)setBusy(false);}}
 useEffect(()=>{if(autoOpen)void load();},[id,autoOpen]);
 async function preview(){setBusy(true);setError('');try{const d=await request({mode:'preview',owner});if(!mounted.current)return;if(d.job){setJob({...d.job,canResume:d.canResume});setPlan(d.job.plan);}else{setPlan(d.plan||null);setToken(d.token||'');}}catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Preview failed.');}finally{if(mounted.current)setBusy(false);}}
 async function run(start:boolean){setBusy(true);setError('');try{
  let current=start?await request({mode:'start',token}) as unknown as Job:job;
  if(!current)throw Error('Reload the saved generation.');
  if(mounted.current)setJob(current);
  // Each request commits one bounded step. Closing the dialog stops further calls;
  // the server keeps the current request for a later explicit resume.
  for(let n=0;mounted.current&&!current.complete&&n<100;n++){
   current=await request({mode:'step',requestId:current.requestId}) as unknown as Job;
   if(mounted.current){setJob(current);setPlan(current.plan);}
  }
  if(mounted.current&&current.complete){window.dispatchEvent(new Event('la-ugc-saved'));window.dispatchEvent(new CustomEvent('la-save-complete',{detail:{url:'/api/ugc/generation'}}));onChanged();}
 }catch(e){if(mounted.current){setError(e instanceof Error?e.message:'Generation paused. Reload the saved request to resume.');try{const d=await request();if(mounted.current&&d.job){setJob(d.job);setPlan(d.job.plan);}}catch{/* Preserve the original error and existing job. */}}}
 finally{if(mounted.current)setBusy(false);}}
 return <section className="ugc-panel ugc-generation"><h3>Planner content & follow-up tasks</h3><p>Create the missing linked content and reporting/review tasks from these confirmed deliverables. Existing content, tasks, results and approvals are kept.</p>
 {!open?<Button type="button" variant="outline" onClick={()=>void load()}>Preview content & tasks</Button>:<>
 {busy&&<p role="status">{job?.message||'Loading the reviewed workflow…'}</p>}
 {error&&<p role="alert" className="ugc-error">{error}</p>}
 {!job&&<><label className="ugc-field"><span>Follow-up task owner</span><select aria-label="Generation task owner" value={owner} disabled={busy} onChange={e=>{setOwner(e.target.value);setPlan(null);setToken('');}}><option value="">Select an existing team member</option>{owners.map(o=><option key={o} value={o}>{o}</option>)}</select></label><Button type="button" variant="outline" disabled={busy||!owner} onClick={()=>void preview()}>Build preview</Button></>}
 {plan&&<><p>Content: {plan.steps.filter(s=>s.kind==='content').length} · Follow-up tasks: {plan.steps.filter(s=>s.kind==='task').length} · Existing records kept: {plan.existing.length}</p>
 {plan.warnings.map(w=><p className="ugc-info" key={w}>{w}</p>)}
 <ul>{plan.steps.map(s=><li key={s.key}><strong>{s.deliverableId}</strong> · {s.kind==='relationship'?'Link content and deliverable':s.changes['Topic / Campaign']||s.changes['Task Description']}<small> {s.kind==='content'?`${s.changes.Platform||'Platform blank'} · ${s.changes['Content Type']||'Content type blank'} · ${s.changes['Publish Date']||'Unscheduled'}`:s.kind==='task'?`${s.changes['Assigned To']} · ${s.changes.Deadline||'No deadline'} · ${s.changes['Workflow Stage']||'Stage blank'}`:''} {s.state==='done'?(s.reused?'Existing task kept':'Confirmed'):''}</small>{s.resultId&&s.kind!=='relationship'&&<> · <a href={'/studio?item='+encodeURIComponent((s.kind==='content'?'Planner:':'Tracker:')+s.resultId)}>Open {s.resultId}</a></>}</li>)}</ul>
 {!plan.steps.length&&<p role="status">No missing work to generate.</p>}
 {!job&&plan.steps.length>0&&<><p>Generate exactly this preview. It sends no emails and does not approve or publish content.</p><Button type="button" disabled={busy||!token} onClick={()=>void run(true)}>Generate reviewed content & tasks</Button></>}
 </>}
 {job&&<><p role="status">{job.message}</p>{!job.complete&&<Button type="button" disabled={busy||job.canResume===false} onClick={()=>void run(false)}>Resume saved generation</Button>}{job.canResume===false&&<p>Resume with {job.actor}, the staff account that started this request.</p>}</>}
 {!busy&&<Button type="button" variant="ghost" onClick={()=>void load()}>Reload generation status</Button>}
 </>}
 </section>;
}
