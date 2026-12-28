"use client";
import { askConfirm } from "@/components/ui/ask";
import {useState,useEffect} from "react";
import {ArrowUp,ArrowDown,Plus} from "lucide-react";
import RecordPopup from "../studio/record-popup";
import {DialogTitle} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import RecordEditor from "../studio/record-editor";
import {TaskCard} from "../studio/task-presentation";
import {programTasksChanged,type StudioData} from "../studio/use-studio";
import {fields,priorities,statuses,type Step} from "@/lib/programs/direct-tasks";

type Flow={steps:Step[];revision:number;people:string[];edit:boolean};
export default function DirectTasks({slug,focusId,onDismiss}:{slug:string;focusId?:string;onDismiss?:()=>void}){
 const url="/api/program-tasks?slug="+encodeURIComponent(slug);
 const [flow,setFlow]=useState<Flow>(),[error,fail]=useState(""),[pending,busy]=useState(false);
 const [editor,open]=useState<{id:string;before?:string}|null>(focusId?{id:focusId}:null);
 const [reload,refresh]=useState(0);
 useEffect(()=>{
  const control=new AbortController();
  fail("");
  fetch(url,{signal:control.signal,cache:"no-store"}).then(async r=>{
   const data=await r.json() as Flow&{error?:string};
   if(!r.ok)throw Error(data.error);
   if(!control.signal.aborted)setFlow(data);
  }).catch(()=>{if(!control.signal.aborted)fail("Could not load program tasks.")});
  return ()=>control.abort();
 },[url,reload]);
 useEffect(()=>{
  if(editor||pending)return;
  const update=()=>refresh(n=>n+1);
  window.addEventListener("program-tasks-updated",update);
  window.addEventListener("focus",update);
  return ()=>{window.removeEventListener("program-tasks-updated",update);window.removeEventListener("focus",update)};
 },[editor,pending]);
 async function save(input:Record<string,unknown>){
  busy(true);
  try{
   const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...input,revision:flow?.revision,mutation:crypto.randomUUID()})});
   const data=await response.json() as Flow&{error?:string};
   if(!response.ok)throw Error(data.error||"Save failed.");
   setFlow(data);fail("");
   programTasksChanged();
   return {};
  }finally{busy(false)}
 }
 if(focusId&&(!flow||error||!flow.steps.some(step=>step.id===focusId))){
  return <RecordPopup onClose={()=>onDismiss?.()}><DialogTitle>Program task</DialogTitle><p role="status">{error||(flow?"This task is no longer available.":"Loading task…")}</p></RecordPopup>
 }
 if(error)return <div role="alert">{error} <Button variant="outline" onClick={()=>{setFlow(undefined);refresh(n=>n+1)}}>Refresh tasks</Button></div>;
 if(!flow)return <p role="status">Loading program tasks…</p>;
 const {steps,edit,people}=flow;
 const options:Record<string,string[]>={Status:statuses,Priority:priorities,"Assigned Email":people};
 const rows=steps.map((s,i)=>({id:s.id,row:i+2,values:fields.map(k=>s.values[k]||"")}));
 const data:StudioData={tables:{Tracker:{sheet:"Tracker",rows,schema:{headers:fields,fields:fields.map((name,i)=>({name,column:i+1,editable:edit,options:options[name],type:["Start Date","Deadline"].includes(name)?"date":"text"}))}}},permissions:{Tracker:{view:true,edit}},completedStatuses:["done"],syncedAt:String(flow.revision)};
 function add(before?:string){open({id:"PT-"+crypto.randomUUID(),before})}
 const dialog=editor&&<RecordEditor key={editor.id} target={{source:"Tracker",programTask:true,record:rows.find(r=>r.id===editor.id),defaults:{Status:"Not started",Priority:"Normal"}}} data={data} onClose={()=>{if(!pending){if(focusId)onDismiss?.();else open(null)}}} onSaved={async()=>{}} onOpen={()=>{}} saveOverride={payload=>save({...editor,changes:payload.changes})}/>;
 if(focusId)return dialog;
 return <section className="studio-linked-tasks space-y-3">
 <div className="content-timeline-toolbar flex items-center justify-between"><h3 className="pm-heading">Program tasks · {steps.filter(s=>s.values.Status==="Done").length}/{steps.length} done</h3>
 {edit&&<Button onClick={()=>add()} disabled={pending}><Plus/>Add task</Button>}</div>
 {!steps.length&&<p className="text-sm text-muted-foreground">No tasks yet.</p>}
 {steps.map(({id,values:v},i)=><div key={id} className="task-timeline-step">
 <span className="task-timeline-number">{i+1}</span>
 <TaskCard className="pm-box">
 <button type="button" className="block w-full text-left" disabled={pending} onClick={()=>open({id})}>
 <strong className="block">{v["Task Description"]}</strong>
 <span className="pm-status">{v.Status}</span> · {v.Priority} priority
 <p>{v["Assigned Email"]||"Unassigned"} · {v.Deadline||"No deadline"}</p>
 </button>
 {edit&&<div className="pm-task-actions mt-2 flex flex-wrap gap-2">
 <Button variant="outline" disabled={pending} onClick={()=>open({id})}>Edit task</Button>
 <Button variant="ghost" disabled={pending} onClick={()=>add(id)}>Insert before</Button>
 {[-1,1].map(move=><Button key={move} variant="ghost" aria-label={move<0?"Move up":"Move down"} disabled={pending||!steps[i+move]} onClick={()=>void save({id,move}).catch(e=>fail(e.message))}>{move<0?<ArrowUp/>:<ArrowDown/>}</Button>)}
 <Button type="button" variant="ghost" className="text-destructive" disabled={pending} onClick={async()=>{
  if(await askConfirm("Remove “"+v["Task Description"]+"” from this program and both task lists?","Remove task",true))void save({id,remove:true}).catch(e=>fail(e.message))
 }}>Remove task</Button>
 </div>}
 </TaskCard></div>)}
 {dialog}
 </section>
}
