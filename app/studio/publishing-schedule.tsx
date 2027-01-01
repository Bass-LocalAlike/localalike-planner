'use client';
import {createContext,useContext,useState,type ReactNode} from 'react';
import {Popover} from 'radix-ui';
import {AlertTriangle,Link2,Lock} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {bangkokLabel,ruleText,taskDeadline,type DeadlineRule,type Milestone} from '@/lib/studio/publishing-schedule';
import './publishing-schedule.css';

export const destinationName=(item:Pick<Milestone,'channel'|'account'>)=>item.account?item.channel+' · '+item.account:item.channel;

// ---- Production task deadlines ----
export type TaskDeadlines={enabled:boolean;deadline?:ReactNode;rules:DeadlineRule[];list:Milestone[];writable:boolean;busy:string;save:(task:string,days:number|null,destination:string)=>Promise<void>};
export const TaskDeadlineContext=createContext<TaskDeadlines|null>(null);

/** The content deadline on the Tasks tab: read from the schedule inside the content editor, read-only everywhere. */
export function ContentDeadline({fallback}:{fallback:ReactNode}){
 const context=useContext(TaskDeadlineContext);
 return <>{context?.deadline??fallback}</>;
}

/** Wraps a task's date control. A fixed task keeps the control; a relative task shows the calculated date instead. */
export function TaskDeadlineField({task,label,children}:{task:string;label:string;children:ReactNode}){
 const context=useContext(TaskDeadlineContext);
 if(!context?.enabled||!context.rules.some(item=>item.task===task))return <>{children}</>;
 return <span className="task-deadline-derived" title="Calculated from the publishing schedule">{label}</span>;
}

/** The chip beside a task's title: says whether its deadline is fixed or relative, and opens the rule. */
export function TaskDeadlineRule({task,closed}:{task:string;closed:boolean}){
 const context=useContext(TaskDeadlineContext);
 const [open,setOpen]=useState(false);
 const [days,setDays]=useState(1),[destination,setDestination]=useState('');
 if(!context?.enabled)return null;
 const rule=context.rules.find(item=>item.task===task),result=taskDeadline(rule,context.list);
 const relative=result.mode==='relative';
 const scheduled=context.list.filter(item=>item.at>0&&item.kind!=='cancelled');
 const target=relative&&result.destination?context.list.find(item=>item.id===result.destination):undefined;
 const missing=relative&&result.review;
 return <Popover.Root open={open} onOpenChange={next=>{setOpen(next);if(next){setDays(rule?.days??1);setDestination(rule?.destination??'');}}}>
   <Popover.Trigger asChild><button type="button" className={'task-deadline-rule'+(missing?' needs-review':relative?' is-relative':'')} aria-label={'Deadline rule for '+task+': '+ruleText(result)}>{relative?<Link2 size={12} aria-hidden="true"/>:<Lock size={12} aria-hidden="true"/>}{missing?'Needs review':relative?(result.days===0?'Publishing day':result.days+'d before')+(target?' · '+target.channel:''):'Fixed'}</button></Popover.Trigger>
   <Popover.Portal><Popover.Content className="task-deadline-popover" sideOffset={6} collisionPadding={12} align="end">
    <strong>Deadline for {task}</strong>
    {missing&&<p className="task-deadline-warning" role="alert"><AlertTriangle size={14} aria-hidden="true"/>{result.destination?'Its destination is no longer scheduled.':'No destination is scheduled.'} The saved date is kept until you choose again.</p>}
    {closed&&<p className="task-deadline-hint">This task is closed. Its date will not be recalculated.</p>}
    <label>Days before publishing<input type="number" min={0} max={365} value={days} disabled={!context.writable} onChange={event=>setDays(Math.max(0,Math.min(365,Math.round(Number(event.target.value)||0))))}/></label>
    <label>Follows<select value={destination} disabled={!context.writable} onChange={event=>setDestination(event.target.value)}>
     <option value="">Earliest destination (shared task)</option>
     {destination&&!scheduled.some(item=>item.id===destination)&&<option value={destination}>Removed or unscheduled destination</option>}
     {scheduled.map(item=><option key={item.id} value={item.id}>{destinationName(item)} · {bangkokLabel(item.at)}</option>)}
    </select></label>
    {!scheduled.length&&<p className="task-deadline-hint">Set a publishing time in Creative first.</p>}
    <div className="task-deadline-actions">
     <Button type="button" size="sm" disabled={!context.writable||!!context.busy||!scheduled.length} onClick={()=>void context.save(task,days,destination).then(()=>setOpen(false))}>{relative?'Update rule':'Use relative deadline'}</Button>
     {relative&&<Button type="button" size="sm" variant="outline" disabled={!context.writable||!!context.busy} onClick={()=>void context.save(task,null,'').then(()=>setOpen(false))}>Keep as fixed date</Button>}
    </div>
    <p className="task-deadline-hint">A fixed date never moves. A relative date is recalculated when the publishing time changes.</p>
   </Popover.Content></Popover.Portal>
  </Popover.Root>;
}