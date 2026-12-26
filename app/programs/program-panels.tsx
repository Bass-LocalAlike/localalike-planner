"use client";
import {useState,useEffect,type ReactNode} from "react";
import {Button} from "@/components/ui/button";
import DirectTasks from "./direct-tasks";
import {TaskCard} from "../studio/task-presentation";
import {openAssignWork} from "../assignments/assign-work-popup";
import {loadWorkspace,type Workspace} from "../assignments/request-api";
import {useStudio} from "../studio/use-studio";
import RecordEditor,{type EditTarget} from "../studio/record-editor";
import {mergeNativeTasks} from "@/lib/work/studio-adapter";
import {WorkRecordDialog} from "../work/record-dialog";
import RequestDetail from "../assignments/request-detail";
import {usePeople} from "../assignments/use-people";
import "../assignments/request-workspace.css";
import "../studio/studio-ux.css";
import {entries,value} from "@/lib/studio/model";
import {contentProjectId,taskProjectId} from "@/lib/studio/project-scope";
import {status} from "@/lib/assignments/request-views";

export function PartnerPanel({children,action}:{children:ReactNode;action:(f:FormData)=>Promise<void>}){
 const [message,set]=useState(""),[busy,wait]=useState(false);
 return <form className="pm-box" onChange={()=>set("")} onSubmit={async e=>{
 e.preventDefault();const data=new FormData(e.currentTarget);wait(true);
 try{await action(data);set("Partner access saved.")}catch{set("Could not save access. Refresh and retry.")}finally{wait(false)}
 }}><fieldset disabled={busy}>{children}<Button>Save partner access</Button></fieldset><p role="status">{message}</p></form>
}

export function ItineraryEditor({initial,edit}:{initial:string;edit:boolean}){
 const [value,set]=useState(initial);
 return <div className="pm-split"><label>Itinerary<textarea className="block w-full rounded-xl border p-3" rows={12} name="description" value={value} onChange={e=>set(e.target.value)} readOnly={!edit}/></label>
 <section className="pm-box"><b>Guest preview</b>{value.split(/\n+/).filter(Boolean).map((line,i)=>{
 const time=line.match(/^\s*(\d{1,2}[:.]\d{2})\s+/);
 return <div key={i} className="pm-stop">{time&&<strong>{time[1].replace(".",":")}</strong>}<p>{line.slice(time?.[0].length||0)}</p></div>
 })}</section></div>
}

function LinkedStudio({projects,marketing}:{projects:string[];marketing:boolean}){
 const base=useStudio();
 const native=useStudio("/api/work/studio?scope=marketing&native=1",!marketing);
 const [target,open]=useState<EditTarget|null>(null);
 const [taskId,setTaskId]=useState("");
 const data=mergeNativeTasks(base.data,marketing?null:native.data);
 async function refresh(){await Promise.all([base.refresh(),...(!marketing?[native.refresh()]:[])])}
 if(base.error&&!data)return <p role="alert">Could not load Studio records. <Button onClick={refresh}>Retry</Button></p>;
 if(!data)return <p role="status">Loading linked records…</p>;
 const ids=new Set(projects);
 const rows=entries(data).filter(e=>e.source==="Planner"?ids.has(contentProjectId(data,e.record)):!marketing&&(e.source==="Project"?ids.has(e.record.id):e.source==="Tracker"&&ids.has(taskProjectId(data,e))));
 function edit(next:EditTarget){
   const table=data?.tables[next.source];
   if(next.record&&table&&value(table,next.record,"Work key").startsWith("work.task:")){
     setTaskId(value(table,next.record,"Original ID"));return;
   }
   open(next);
 }
 return <section className="space-y-2"><h3 className="pm-heading">{marketing?"Linked content":"Studio task management"}</h3>
 {rows.map(e=><TaskCard key={e.key} className="pm-box"><button type="button" className="flex w-full flex-wrap items-center justify-between gap-3 text-left" onClick={()=>edit({source:e.source,record:e.record,tab:marketing?"Creative":"Tasks"})}><span><small>{e.category}</small><strong className="block">{e.title}</strong>{[e.status,e.start].filter(Boolean).join(" · ")}</span><span className="text-primary">{marketing?"View content":e.source==="Tracker"?"Open task":"Open task flow"}</span></button></TaskCard>)}
 {!rows.length&&<p>No linked records visible.</p>}
 {target&&<RecordEditor key={target.source+":"+target.record?.id+":"+target.tab+":"+target.focusTaskId} contentWorkspace target={target} data={data} onOpen={edit} onClose={()=>open(null)} onSaved={refresh}/>}
 {taskId&&<WorkRecordDialog item={null} taskId={taskId} onClose={()=>setTaskId("")} onSaved={()=>void refresh()}/>}
 </section>
}
export function ProgramWork({slug,title,marketing,sales,projects,studio}:{projects:string[];studio:boolean;slug:string;title:string;marketing:boolean;sales:boolean}){
 const [selected,select]=useState(""),[activeTask,setTask]=useState("");
 const [data,set]=useState<Workspace>(),[failed,fail]=useState(false);
 const names=usePeople(data?.context??null);
 useEffect(()=>{
 let controller=new AbortController();
 function refresh(){controller.abort();controller=new AbortController();const signal=controller.signal;fail(false);loadWorkspace(signal).then(w=>{if(!signal.aborted)set(w)}).catch(()=>{if(!signal.aborted)fail(true)})}
 refresh();window.addEventListener("la-work-change",refresh);
 return ()=>{controller.abort();window.removeEventListener("la-work-change",refresh)}
 },[]);
 const items=data?.requests.filter(r=>r.origin.source?.system==="Sales & Operations"&&r.origin.source.kind==="Tour program"&&r.origin.source.id===slug&&(!marketing||r.brief.requestType==="content"));
 function request(content:boolean){
 openAssignWork({title:(content?"Content for ":"")+title,...(sales?{source:{system:"Sales & Operations",kind:"Tour program",id:slug}}:{}),...(content?{department:"marketing" as const,contentBrief:"Topic: "+title+"\nAudience: Prospective travellers\nKey points: \nProgram: /trips/p/"+slug}:{})})
 }
 return <section className="space-y-3">{sales&&!marketing&&<DirectTasks key={slug} slug={slug}/>}<div className="flex flex-wrap items-center gap-2 border-t pt-3"><h3 className="pm-heading mr-auto">{marketing?"Content requests":"Team requests"}</h3>
 {!marketing&&<Button onClick={()=>request(false)}>Assign work</Button>}
 {sales&&<Button variant="outline" onClick={()=>request(true)}>Request content</Button>}</div>
 {studio&&projects.length>0&&<LinkedStudio projects={projects} marketing={marketing}/>}
 {marketing&&!projects.length&&<p>No Studio projects linked to this program.</p>}
 {failed?<p role="alert">Could not load linked requests.</p>:!items?<p role="status">Loading requests…</p>:!items.length?<p className="pm-empty">No linked {marketing?"content ":""}requests in your current workspace.</p>:items.map(r=><TaskCard key={r.id} className="pm-box"><details><summary><b>{r.brief.outcome}</b> · {status(r).label}</summary><p className="whitespace-pre-wrap">{r.brief.deliverables}</p><p>{r.currentTask?.ownerEmail||r.origin.receivingDepartment} · {r.brief.requestedDate||"No deadline"}</p>{r.currentTask?.approval?.reviewer&&<p>Reviewer · {r.currentTask.approval.reviewer}</p>}{r.currentTask&&<Button onClick={()=>setTask(r.currentTask!.id)}>Open task</Button>}<Button variant="outline" onClick={()=>select(r.id)}>Manage request</Button></details></TaskCard>)}
 {selected&&data&&<RequestDetail onTask={setTask} key={selected} id={selected} actorEmail={data.context.actorEmail} context={data.context} names={names} onClose={()=>select("")} onChanged={()=>window.dispatchEvent(new Event("la-work-change"))} onEdit={draft=>{select("");openAssignWork({draft})}} onAgain={again=>{select("");openAssignWork({again})}}/>}
 {activeTask&&<WorkRecordDialog item={null} taskId={activeTask} onClose={()=>setTask("")} onSaved={()=>window.dispatchEvent(new Event("la-work-change"))}/>}
 {data?.truncated&&<small>Only recent requests are shown.</small>}</section>
}
