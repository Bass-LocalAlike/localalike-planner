import type {Destination} from './destinations';
import {publishDisplay,type Blocker,type PublishDisplay} from './publishing/plan';
export const bangkokTime=(at:number)=>new Date(at+25200000).toISOString().slice(11,16);
export const bangkokDay=(at:number)=>new Date(at+25200000).toISOString().slice(0,10);
export function missingForPost(v:Destination){
 const missing=[];
 if(!v.caption?.trim())missing.push('caption');
 if(!v.format)missing.push('format');
 if(!v.account&&!v.pageId)missing.push('account');
 if(!(v.assets?.length||v.mediaUrl)||v.format==='Carousel'&&(v.assets?.length||0)<2||v.pageId&&!v.assets?.length)missing.push('media');
 return missing;
}
/** Saved conditional auto-publishing state for one destination (studio_plan_state). */
export type PlanState={status:string;done:number;total:number;blocker?:string;blockers?:Array<Pick<Blocker,'kind'|'label'|'owner'>>};
export function contentPlan(versions:Destination[],jobs:{id:string;at:number;status:string;approved?:number}[],revision?:number,states?:Map<string,PlanState>){
 const posts:{id:string;account:string;channel:string;at:number;auto:boolean;approved?:boolean;ready:boolean;error:boolean;posted:boolean;reason:string;status?:string;progress?:string;display?:PublishDisplay;blockers?:PlanState['blockers']}[]=[];
 const dates=new Set<string>(),alerts:{at:number;message:string}[]=[];
 for(const v of versions){
  const job=jobs.find(j=>j.id===v.id),at=job?.at||v.plannedAt||0;
  if(at)dates.add(bangkokDay(at));
  const posted=Boolean(v.liveUrl||v.manualPosted||job?.status==='published');
  const missing=missingForPost(v);
  const error=['failed','uncertain','blocked'].includes(job?.status||'');
  const approved=Boolean(revision && v.approvedRevision===revision && v.assets?.length && !missing.length);
  const ready=Boolean((revision===undefined||approved)&&at&&job?.approved&&job.status==='ready'&&!missing.length);
  const state=v.autoPublish?states?.get(v.id):undefined;
  if(state){
   // Conditional auto-publishing: one status shared with the Tasks tab, plus step progress and what blocks it.
   if(state.status==='cancelled'||v.planCancelled)continue;
   // The same status the Tasks tab shows (publishDisplay), read from the saved server evaluation, never re-derived here.
   const display=publishDisplay(state.status,state.blockers||(state.blocker?[{kind:'check',label:state.blocker}]:[]));
   const done=display.key==='published'||posted,failed=display.key==='failed';
   posts.push({id:v.id,account:v.account||'',channel:v.channel,at,auto:true,posted:done,approved:!['waiting_approval','reapproval'].includes(display.key),
    ready:display.key==='scheduled'||display.key==='publishing',error:failed,status:state.status,display,blockers:state.blockers,progress:state.total?state.done+'/'+state.total:undefined,
    reason:display.label+(display.reason&&!done?' · '+display.reason:'')});
   if(at&&!done&&(failed||state.status==='at_risk'))alerts.push({at,message:v.channel+' · '+display.label+(display.reason?' · '+display.reason:'')});
   continue;
  }
  posts.push({id:v.id,account:v.account||'',channel:v.channel,at,auto:Boolean(v.pageId||job),posted,approved,ready,error,
   reason:error?'Check publishing':missing.length?'Missing '+missing.join(', '):ready&&at>0?'Scheduled':'Awaiting scheduling'});
  if(!at||posted)continue;
  if(missing.length||job?.status==='failed'||!job)alerts.push({at,message:v.channel+' · '+(job?.status==='failed'?'Publishing failed':missing.length?'Missing '+missing.join(', '):'Planned time passed. Check publishing')});
 }
 return {dates:[...dates].sort(),alerts,posts};
}

/** The saved server states behind a plan the server built, so a page can recalculate without losing them. */
export function planStates(posts:ReturnType<typeof contentPlan>['posts']|undefined){
 const states=new Map<string,PlanState>();
 for(const p of posts||[])if(p.id&&p.status){const [done,total]=(p.progress||'0/0').split('/').map(Number);states.set(p.id,{status:p.status,done:done||0,total:total||0,blockers:p.blockers||[]});}
 return states;
}

export const urgentWindow=24*60*60*1000;
export function calendarSignal(posts:ReturnType<typeof contentPlan>['posts'],now:number){
 const active=posts.filter(p=>p.auto&&!p.posted);
 const error=active.some(p=>p.error||p.at>0&&p.at<=now);
 const urgent=active.some(p=>!p.ready&&p.at>0&&p.at-now<=urgentWindow);
 const tone=!active.length?null:error?'error':urgent?'urgent':active.every(p=>p.ready)?'ready':'pending';
 return {tone,label:active.map(p=>p.channel+' · '+(p.at>0&&p.at<=now?'Overdue · ':'')+p.reason).join(' / ')};
}
