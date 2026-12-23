'use client';
// A department Work hub's main "Add" button: assign work to a department (in a popup, no page change),
// or add a task, project or content directly. The hub's own department comes first; others stay available.
import {useState} from 'react';
import {ClipboardList,FileText,FolderPlus,ListPlus,Plus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import RequestWorkspace from '@/app/assignments/request-workspace';
import {DEPARTMENTS} from '@/app/navigation/company-structure';
import type {Department} from '@/lib/assignments/model';
import './work-hub-add.css';

export type HubAddKind='task'|'project'|'content';
export default function WorkHubAdd({department,actorEmail,can,onAdd}:{department:string;actorEmail:string;can:Partial<Record<HubAddKind,boolean>>;onAdd:(kind:HubAddKind)=>void}){
 const [assigning,setAssigning]=useState(false),[target,setTarget]=useState(department);
 const own=DEPARTMENTS.find(d=>d.id===department),choice=DEPARTMENTS.find(d=>d.id===target);
 const items:[HubAddKind,string,string,typeof ListPlus][]=[['task','Add task','A task in '+(own?.name||'this department'),ListPlus],['project','Add project','A new project or campaign',FolderPlus],...(department==='marketing'?[['content','Add content','A post, video or article',FileText] as [HubAddKind,string,string,typeof ListPlus]]:[])];
 return <>
  <DropdownMenu><DropdownMenuTrigger asChild><Button className="studio-new-record work-hub-add"><Plus/><span>Add</span></Button></DropdownMenuTrigger>
   <DropdownMenuContent align="end" className="work-hub-add-menu">
    <DropdownMenuItem onSelect={()=>{setTarget(department);setAssigning(true);}}><ClipboardList/><span><b>Assign work</b><small>Send a request to {own?.name||'a department'} or another department</small></span></DropdownMenuItem>
    {items.filter(([kind])=>can[kind]).map(([kind,label,hint,Icon])=><DropdownMenuItem key={kind} onSelect={()=>onAdd(kind)}><Icon/><span><b>{label}</b><small>{hint}</small></span></DropdownMenuItem>)}
   </DropdownMenuContent></DropdownMenu>
  {assigning&&<Dialog open onOpenChange={setAssigning}><DialogContent className="work-hub-assign">
   <DialogHeader><DialogTitle>Assign work</DialogTitle><DialogDescription>Save a draft, then send it to the department head, who confirms the owner, scope and date.</DialogDescription></DialogHeader>
   <label className="work-hub-assign-department">Department<select value={target} onChange={e=>setTarget(e.target.value)}>{DEPARTMENTS.map(d=><option key={d.id} value={d.id}>{d.name}{d.id===department?' (this hub)':''}</option>)}</select></label>
   {choice&&<RequestWorkspace key={choice.id+actorEmail} actorEmail={actorEmail} initialDepartment={choice.id as Department}/>}
  </DialogContent></Dialog>}
 </>;
}
