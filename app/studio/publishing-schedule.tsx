'use client';
import {createContext,useContext,useState,type ReactNode} from 'react';
import {Popover} from 'radix-ui';
import {AlertTriangle,Ban,CalendarClock,CheckCircle2,CircleAlert,CircleDashed,Clock,Hourglass,Link2,Lock,RefreshCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {dateLabel} from '@/lib/studio/model';
import {bangkokLabel,groupByTime,publishedCount,ruleText,taskDeadline,type DeadlineRule,type Milestone,type MilestoneKind} from '@/lib/studio/publishing-schedule';
import {Network} from './post-card';
import './publishing-schedule.css';

const icons:Record<MilestoneKind,typeof Clock>={published:CheckCircle2,cancelled:Ban,unscheduled:CircleDashed,failed:CircleAlert,overdue:CircleAlert,missing:AlertTriangle,approval:Hourglass,production:CircleDashed,scheduled:Clock,draft:CircleDashed};
export const destinationName=(item:Pick<Milestone,'channel'|'account'>)=>item.account?item.channel+' · '+item.account:item.channel;

export function MilestoneStatus({item}:{item:Milestone}){
 const Icon=icons[item.kind];
 return <span className={'publish-status tone-'+item.tone}><Icon size={14} aria-hidden="true"/>{item.label}</span>;
}

/** One row per destination. The times come from the destination schedule and can only be changed there. */
export default function PublishingSchedule({list,onEdit,canEdit,legacyDate}:{list:Milestone[];onEdit:(destination:string)=>void;canEdit:boolean;legacyDate?:string}){
 const count=publishedCount(list);
 return <section className="publish-schedule" aria-label="Publishing schedule">
  <header><h3>Publishing schedule</h3>{count.total>0&&<span className={'publish-count'+(count.complete?' is-complete':'')}>{count.published}/{count.total} Published</span>}</header>
  {!list.length&&<div className="publish-empty"><span><CircleDashed size={15} aria-hidden="true"/>Unscheduled{legacyDate?' · planned for '+dateLabel(legacyDate):''}</span>{canEdit&&<Button type="button" variant="outline" size="sm" onClick={()=>onEdit('')}><CalendarClock/>Set schedule</Button>}</div>}
  {list.length>0&&<ul>{groupByTime(list).map(group=><li key={group.items[0].id||group.items[0].channel} className={group.items.length>1?'publish-group':undefined}>
   {group.items.map((item,index)=><div className="publish-row" key={item.id||item.channel+index}>
    <span className="publish-destination" title={destinationName(item)}><Network channel={item.channel}/><span>{destinationName(item)}</span></span>
    <time className={index?'is-repeat':undefined} dateTime={item.at?new Date(item.at).toISOString():undefined} title={item.at?bangkokLabel(item.at)+' Bangkok time':undefined}>{bangkokLabel(item.at)}</time>
    <span className="publish-mode">{item.auto?<><RefreshCw size={12} aria-hidden="true"/>Auto</>:'Manual'}</span>
    <MilestoneStatus item={item}/>
    <Button type="button" variant="outline" size="sm" className="publish-edit" aria-label={(item.at?'Edit schedule for ':'Set schedule for ')+destinationName(item)} onClick={()=>onEdit(item.id)}>{item.at?'Edit schedule':'Set schedule'}</Button>
   </div>)}
  </li>)}</ul>}
  {list.length>0&&<p className="publish-note"><Lock size={12} aria-hidden="true"/>Bangkok time. Publishing times are set per destination in Creative; a destination counts as published only with its post link or publishing receipt.</p>}
 </section>;
}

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