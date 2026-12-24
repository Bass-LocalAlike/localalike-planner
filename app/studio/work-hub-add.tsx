'use client';
// A department Work hub's main "Add" button: assign work to a department (in a popup, no page change),
// or add a task, project or content directly. The hub's own department comes first; others stay available.
import {ClipboardList,FileText,FolderPlus,ListPlus,Plus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {openAssignWork} from '@/app/assignments/assign-work-popup';
import {ACCEPTANCE_DEPARTMENTS} from '@/lib/assignments/head-policy';
import {DEPARTMENTS} from '@/app/navigation/company-structure';
import type {Department} from '@/lib/assignments/model';
import './work-hub-add.css';

export type HubAddKind='task'|'project'|'content';
export default function WorkHubAdd({department,actorEmail,can,onAdd}:{department:string;actorEmail:string;can:Partial<Record<HubAddKind,boolean>>;onAdd:(kind:HubAddKind)=>void}){
 const own=DEPARTMENTS.find(d=>d.id===department);
 // One popup: the request form itself, with this hub's department chosen (it can still be changed there).
 const assign=()=>openAssignWork(ACCEPTANCE_DEPARTMENTS.some(d=>d.id===department)?{department:department as Department}:{});
 const items:[HubAddKind,string,string,typeof ListPlus][]=[['task','Add task','A task in '+(own?.name||'this department'),ListPlus],['project','Add project','A new project or campaign',FolderPlus],...(department==='marketing'?[['content','Add content','A post, video or article',FileText] as [HubAddKind,string,string,typeof ListPlus]]:[])];
 return <>
  <DropdownMenu><DropdownMenuTrigger asChild><Button className="studio-new-record work-hub-add"><Plus/><span>Add</span></Button></DropdownMenuTrigger>
   <DropdownMenuContent align="end" className="work-hub-add-menu">
    <DropdownMenuItem onSelect={assign}><ClipboardList/><span><b>Assign work</b><small>Send a request to {own?.name||'a department'} or another department</small></span></DropdownMenuItem>
    {items.filter(([kind])=>can[kind]).map(([kind,label,hint,Icon])=><DropdownMenuItem key={kind} onSelect={()=>onAdd(kind)}><Icon/><span><b>{label}</b><small>{hint}</small></span></DropdownMenuItem>)}
   </DropdownMenuContent></DropdownMenu>
 </>;
}
