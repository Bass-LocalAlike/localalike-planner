// One place that turns a content record's destinations into publishing milestones and deadlines.
// The destination schedule is the only source: nothing here reads the Planner "Publish Date" cell.
import {bangkokDay,bangkokTime,urgentWindow,type contentPlan} from './content-plan';

export type PlanPost=ReturnType<typeof contentPlan>['posts'][number];
export type MilestoneKind='published'|'cancelled'|'unscheduled'|'failed'|'overdue'|'missing'|'approval'|'production'|'scheduled'|'draft';
// Tones follow the Planner status palette: ready blue, done green, urgent orange, danger red, draft grey, review purple.
export type MilestoneTone='ready'|'done'|'urgent'|'danger'|'draft'|'review';
export type Milestone={id:string;channel:string;account:string;at:number;auto:boolean;kind:MilestoneKind;tone:MilestoneTone;label:string;outstanding:boolean;reason?:string};

const capital=(text:string)=>text.charAt(0).toUpperCase()+text.slice(1);

/** A destination still owes a publishing deadline until it has evidence of publication or is cancelled. */
export const outstanding=(post:PlanPost,cancelled=false)=>!cancelled&&!post.posted;

export function milestone(post:PlanPost,now:number,options:{tasksReady?:boolean;cancelled?:boolean}={}):Milestone{
 const base={id:post.id||'',channel:post.channel,account:post.account||'',at:post.at,auto:post.auto};
 const soon=post.at>0&&post.at-now<=urgentWindow;
 // Auto-publish destinations: the saved server evaluation decides, exactly as on the Tasks tab and in My Approvals.
 if(post.display&&!post.posted&&!options.cancelled){
  const d=post.display,kind:MilestoneKind=({published:'published',cancelled:'cancelled',failed:'failed',scheduled:'scheduled',publishing:'scheduled',waiting_approval:'approval',reapproval:'approval',waiting_tasks:'production',blocked:'missing',approved:'draft',planned:'draft'} as const)[d.key];
  return {...base,kind,tone:d.tone,label:d.label,reason:d.reason,outstanding:!['published','cancelled'].includes(d.key)};
 }
 if(post.posted)return {...base,kind:'published',tone:'done',label:'Published',outstanding:false};
 if(options.cancelled)return {...base,kind:'cancelled',tone:'draft',label:'Cancelled',outstanding:false};
 if(!post.at)return {...base,kind:'unscheduled',tone:'draft',label:'Unscheduled',outstanding:true};
 if(post.error)return {...base,kind:'failed',tone:'danger',label:'Publishing failed',outstanding:true};
 if(post.at<=now)return {...base,kind:'overdue',tone:'danger',label:'Overdue',outstanding:true};
 if(post.reason.startsWith('Missing'))return {...base,kind:'missing',tone:soon?'urgent':'draft',label:capital(post.reason),outstanding:true};
 if(options.tasksReady===false)return {...base,kind:'production',tone:soon?'urgent':'draft',label:'In production',outstanding:true};
 if(post.auto&&!post.approved)return {...base,kind:'approval',tone:'review',label:'Waiting for approval',outstanding:true};
 if(post.auto&&!post.ready)return {...base,kind:'draft',tone:soon?'urgent':'draft',label:'Awaiting scheduling',outstanding:true};
 return {...base,kind:'scheduled',tone:'ready',label:post.auto?'Scheduled':'Ready to post',outstanding:true};
}

/** Milestones in publishing order; unscheduled destinations come last, in their saved order. */
export function milestones(posts:PlanPost[]|undefined,now:number,options:{tasksReady?:boolean;cancelled?:boolean}={}){
 return (posts||[]).map(post=>milestone(post,now,options)).sort((a,b)=>(a.at||Infinity)-(b.at||Infinity));
}

/** The content deadline: the earliest publishing time that is still owed. An overdue one stays first until resolved. */
export function nextDeadline(posts:PlanPost[]|undefined,cancelled=false){
 return (posts||[]).filter(post=>post.at>0&&outstanding(post,cancelled)).sort((a,b)=>a.at-b.at)[0];
}

export function publishedCount(list:Milestone[]){
 const required=list.filter(item=>item.kind!=='cancelled');
 return {published:required.filter(item=>item.kind==='published').length,total:required.length,complete:required.length>0&&required.every(item=>item.kind==='published')};
}

/** Destinations that publish at the same minute share one row of time; each keeps its own status. */
export function groupByTime(list:Milestone[]){
 const groups:{at:number;items:Milestone[]}[]=[];
 for(const item of list){
  const last=groups[groups.length-1];
  if(last&&item.at>0&&Math.floor(last.at/60000)===Math.floor(item.at/60000))last.items.push(item);
  else groups.push({at:item.at,items:[item]});
 }
 return groups;
}

const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
/** "12 Jan · 18:00", always Bangkok time. */
export function bangkokLabel(at:number,withTime=true){
 if(!at)return 'Unscheduled';
 const day=bangkokDay(at);
 return Number(day.slice(8))+' '+months[Number(day.slice(5,7))-1]+(withTime?' · '+bangkokTime(at):'');
}

/** Which destination a card opens: the earliest one still owed on that day, else the earliest on that day, else the next one owed. */
export function destinationFor(posts:PlanPost[]|undefined,day?:string){
 const list=(posts||[]).filter(post=>post.id);
 const onDay=day?list.filter(post=>post.at>0&&bangkokDay(post.at)===day).sort((a,b)=>a.at-b.at):[];
 return (onDay.find(post=>!post.posted)||onDay[0]||nextDeadline(list)||list[0])?.id||'';
}

// ---- Production task deadlines -------------------------------------------------------------
// A task without a rule has a fixed deadline. A rule makes it relative: so many days before a publishing time.
export type DeadlineRule={task:string;days:number;destination:string};
export type TaskDeadline={mode:'fixed'}|{mode:'relative';days:number;destination:string;date:string;reference?:Milestone;review:boolean};

export function shiftDay(day:string,days:number){
 const date=new Date(day+'T00:00:00Z');
 date.setUTCDate(date.getUTCDate()+days);
 return date.toISOString().slice(0,10);
}

/** A shared task follows the earliest scheduled destination; a destination task follows its own destination. */
export function referenceFor(rule:Pick<DeadlineRule,'destination'>,list:Milestone[]){
 const scheduled=list.filter(item=>item.at>0&&item.kind!=='cancelled');
 return rule.destination?scheduled.find(item=>item.id===rule.destination):scheduled[0];
}

/** `review` means the rule has lost its schedule: the saved date is kept and nothing is invented. */
export function taskDeadline(rule:DeadlineRule|undefined,list:Milestone[]):TaskDeadline{
 if(!rule)return {mode:'fixed'};
 const reference=referenceFor(rule,list);
 return {mode:'relative',days:rule.days,destination:rule.destination,reference,review:!reference,date:reference?shiftDay(bangkokDay(reference.at),-rule.days):''};
}

export type TaskRow={id:string;title:string;deadline:string;closed:boolean};
/** What a schedule change does to the tasks. Closed tasks are never touched, so nothing is reopened. */
export function recalculate(tasks:TaskRow[],rules:DeadlineRule[],list:Milestone[],today:string){
 const changes:{id:string;title:string;from:string;to:string;overdue:boolean}[]=[],review:TaskRow[]=[],late:TaskRow[]=[];
 const first=list.find(item=>item.at>0&&item.kind!=='cancelled');
 for(const task of tasks){
  if(task.closed)continue;
  const rule=rules.find(item=>item.task===task.id),result=taskDeadline(rule,list);
  const reference=result.mode==='relative'?result.reference:first;
  let date=task.deadline;
  if(result.mode==='relative'){
   if(result.review){review.push(task);continue;}
   date=result.date;
   if(date!==task.deadline)changes.push({id:task.id,title:task.title,from:task.deadline,to:date,overdue:date<today&&!(task.deadline&&task.deadline<today)});
  }
  if(date&&reference&&date>bangkokDay(reference.at))late.push(task);
 }
 return {changes,review,late};
}

export function ruleText(result:TaskDeadline){
 if(result.mode==='fixed')return 'Fixed date';
 return result.days===0?'On the publishing day':result.days+(result.days===1?' day':' days')+' before publishing';
}
