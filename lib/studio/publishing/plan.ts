// Conditional auto-publishing: the rules, with no I/O, so every decision is testable.
// A destination's plannedAt is the proposed publishing time. It may be saved at any stage; it publishes only when
// every requirement below passes, and the scheduler re-checks the same rules immediately before posting.
import {currentVersion,type CreativeState} from '../creative-model';
import {directDestination,videoFormat,type Destination} from '../destinations';

export type PlanStatus='planned'|'in_production'|'awaiting_approval'|'approved'|'scheduled'|'at_risk'|'publishing'|'published'|'failed'|'missed'|'cancelled';
export const PLAN_STATUS_LABEL:Record<PlanStatus,string>={planned:'Planned',in_production:'In production',awaiting_approval:'Awaiting approval',approved:'Approved',scheduled:'Scheduled',at_risk:'At risk',publishing:'Publishing',published:'Published',failed:'Failed',missed:'Missed',cancelled:'Cancelled'};
/** Planner status palette: ready blue, done green, urgent orange, danger red, draft grey, review purple. */
export const PLAN_STATUS_TONE:Record<PlanStatus,'ready'|'done'|'urgent'|'danger'|'draft'|'review'>={planned:'draft',in_production:'draft',awaiting_approval:'review',approved:'review',scheduled:'ready',at_risk:'urgent',publishing:'ready',published:'done',failed:'danger',missed:'danger',cancelled:'draft'};

/**
 * The one publishing status every screen shows for a destination (Studio overview, Creative, Tasks, calendar, content
 * list, My Approvals, AI Workforce). It reads only the server's saved evaluation: its status and its blockers. An
 * outstanding approval comes before unfinished tasks, a changed package reads "Reapproval required", and a missing
 * check (media, rights, account) names its reason. Facebook and Instagram are each given their own.
 */
export type PublishDisplay={key:'waiting_approval'|'reapproval'|'waiting_tasks'|'blocked'|'approved'|'planned'|'scheduled'|'publishing'|'published'|'failed'|'cancelled';label:string;tone:'ready'|'done'|'urgent'|'danger'|'draft'|'review';reason:string};
export function publishDisplay(status:string|null|undefined,blockers:Array<Pick<Blocker,'kind'|'label'|'owner'>>=[]):PublishDisplay{
 const first=(kind:Blocker['kind'][])=>blockers.find(b=>kind.includes(b.kind));
 const who=(b?:{label:string;owner?:string})=>b?b.label+(b.owner?' ('+b.owner+')':''):'';
 if(!status)return {key:'planned',label:'Not planned',tone:'draft',reason:''};
 if(status==='published')return {key:'published',label:'Published',tone:'done',reason:''};
 if(status==='publishing')return {key:'publishing',label:'Publishing',tone:'ready',reason:''};
 if(status==='scheduled')return {key:'scheduled',label:'Scheduled',tone:'ready',reason:''};
 if(status==='cancelled')return {key:'cancelled',label:'Cancelled',tone:'draft',reason:''};
 if(status==='failed'||status==='missed'){const b=first(['check']);return {key:'failed',label:status==='missed'?'Missed':'Failed',tone:'danger',reason:b?.label||(status==='missed'?'The planned time passed. Choose a new time.':'Publishing failed.')};}
 const urgent=status==='at_risk',approval=first(['approval']),task=first(['task','cancelled_task']),check=first(['check']);
 if(approval&&/^Approval invalidated/i.test(approval.label))return {key:'reapproval',label:'Reapproval required',tone:urgent?'urgent':'review',reason:approval.label.replace(/^Approval invalidated:\s*/i,'')};
 if(approval)return {key:'waiting_approval',label:'Waiting for approval',tone:urgent?'urgent':'review',reason:who(approval)};
 if(task)return {key:'waiting_tasks',label:'Waiting for tasks',tone:urgent?'urgent':'draft',reason:who(task)};
 if(check)return {key:'blocked',label:'Blocked',tone:urgent?'danger':'urgent',reason:check.label};
 if(first(['mode']))return {key:'planned',label:'Manual posting',tone:'draft',reason:''};
 if(status==='approved')return {key:'approved',label:'Approved',tone:'review',reason:'Scheduling at the next check'};
 return {key:'planned',label:status==='in_production'?'Waiting for tasks':'Planned',tone:'draft',reason:''};
}

export const DAY_LIMIT=2;
export const OVERLAP_MS=15*60000;
export const AT_RISK_MS=24*3600000;
export const ESCALATE_MS=4*3600000;
/** A job is created only for a time at least this far ahead, so the preflight and media preparation can run. */
export const QUEUE_LEAD_MS=2*60000;

export type PlanTask={id:string;title:string;owner:string;done:boolean;cancelled:boolean;approval?:boolean};
export type PlanApproval={id:string;contentId:string;destinationId:string;approvalTask:string;fingerprint:string;snapshot:string;approvedBy:string;approvedAt:string;state:'valid'|'invalidated';invalidatedAt?:string;reason?:string};
export type PlanJob={id:string;status:string;scheduledAt?:number;destinationId?:string;planApproval?:string;error?:string};
export type DayPost={contentId:string;destinationId:string;at:number};
export type Check={id:'time'|'account'|'caption'|'language'|'media'|'rights'|'cta'|'promo'|'duplicate'|'daily'|'overlap';label:string;ok:boolean;detail?:string};
export type Blocker={kind:'task'|'cancelled_task'|'approval'|'check'|'mode';label:string;owner?:string;taskId?:string;check?:Check['id']};
export type PlanAction={kind:'none'}|{kind:'queue'}|{kind:'cancel_job';jobId:string;reason:string}|{kind:'mark_missed';reason:string};
export type PlanEvaluation={
 status:PlanStatus|null;base:PlanStatus|null;blockers:Blocker[];checks:Check[];
 progress:{done:number;total:number};approvalValid:boolean;eligible:boolean;
 invalidate?:{approvalId:string;changes:string[]};action:PlanAction;
};

const bangkokDay=(at:number)=>new Date(at+25200000).toISOString().slice(0,10);

// ---- Material package -------------------------------------------------------------------------
/** Everything an approver signs off. Any change here invalidates the approval; notes and admin settings do not. */
export function packageSnapshot(d:Destination,creative:CreativeState,cta=''){
 return {
  channel:d.channel,pageId:d.pageId,account:d.account,format:d.format,caption:(d.caption||'').trim(),
  assets:(d.assets||[]).map(id=>{const asset=creative.assets.find(a=>a.id===id);const v=asset&&currentVersion(asset);return v?{id,version:v.id,digest:v.digest}:{id,version:'',digest:''};}),
  mediaUrl:d.mediaUrl||'',plannedAt:d.plannedAt||0,ctaUrl:(d.ctaUrl||'').trim(),cta:cta.trim(),
  promoEndsAt:d.promoEndsAt||'',rightsConfirmed:!!d.rightsConfirmed,rightsNote:(d.rightsNote||'').trim(),
 };
}
export type PackageSnapshot=ReturnType<typeof packageSnapshot>;
export const fingerprint=(s:PackageSnapshot)=>JSON.stringify(s);
const FIELD_LABELS:Array<[keyof PackageSnapshot,string]>=[
 ['caption','Caption'],['assets','Artwork, video or media order'],['pageId','Destination account'],['account','Destination account'],['channel','Destination account'],
 ['format','Format'],['mediaUrl','Media link'],['plannedAt','Publishing date or time'],['ctaUrl','CTA or booking link'],['cta','CTA or booking link'],
 ['promoEndsAt','Promotional information'],['rightsConfirmed','Rights information'],['rightsNote','Rights information'],
];
/** Human labels for what changed between the approved package and now. */
export function changedFields(approved:string,current:PackageSnapshot){
 let before:Partial<PackageSnapshot>;try{before=JSON.parse(approved);}catch{return ['Approved package'];}
 const out=new Set<string>();
 for(const [key,label] of FIELD_LABELS)if(JSON.stringify(before[key])!==JSON.stringify(current[key]))out.add(label);
 return [...out];
}

// ---- Tasks ------------------------------------------------------------------------------------
/**
 * Required work: every non-approval task that is not marked optional. A cancelled required task blocks until someone
 * resolves it explicitly; a cancelled optional task never blocks. Approval steps count toward progress only.
 */
export function taskState(tasks:PlanTask[],d:Destination){
 const optional=new Set(d.optionalTasks||[]),resolved=new Set(d.resolvedTasks||[]);
 const blockers:Blocker[]=[];let done=0,total=0;
 for(const t of tasks){
  const counts=!(t.cancelled&&(optional.has(t.id)||resolved.has(t.id)||t.approval));
  if(counts){total++;if(t.done)done++;}
  if(t.approval||optional.has(t.id))continue;
  if(t.cancelled){if(!resolved.has(t.id))blockers.push({kind:'cancelled_task',label:t.title+' was cancelled. Resolve it or mark it optional.',owner:t.owner,taskId:t.id});continue;}
  if(!t.done)blockers.push({kind:'task',label:t.title,owner:t.owner,taskId:t.id});
 }
 return {blockers,progress:{done,total}};
}

// ---- Technical and policy checks --------------------------------------------------------------
const THAI=/[\u0E00-\u0E7F]/g;
export function languageOk(platform:string,caption:string){
 const letters=caption.replace(/[\s\d\p{P}\p{S}]/gu,'');
 if(!letters)return false;
 const thai=(letters.match(THAI)||[]).length/letters.length;
 // Local Alike default: Facebook in Thai, Instagram in English. Place names in the other script are fine.
 // Facebook: at least 30% Thai letters. Instagram: English is the majority (a Thai place name is fine).
 return platform==='facebook'?thai>=0.3:thai<0.5;
}
const httpsUrl=(v:string)=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};

export type CheckContext={
 contentId:string;now:number;connected:boolean;hasLiveLink:boolean;otherActiveJob:boolean;
 /** Planned posts of OTHER content, any platform. Cross-platform posts of one content count once. */
 otherPosts:DayPost[];
 /** Immediately before publishing the time check is skipped: the scheduler runs at the planned minute. */
 atPublish?:boolean;
};
export function planChecks(d:Destination,creative:CreativeState,ctx:CheckContext):Check[]{
 const platform=d.channel.toLowerCase(),at=d.plannedAt||0,caption=(d.caption||'').trim(),checks:Check[]=[];
 const push=(id:Check['id'],label:string,ok:boolean,detail?:string)=>checks.push({id,label,ok,...(ok||!detail?{}:{detail})});
 push('time','Publishing time',ctx.atPublish?at>0:at>ctx.now+QUEUE_LEAD_MS,at?'The publishing time has passed. Choose a new time.':'Choose a publishing date and time.');
 push('account','Connected account',directDestination(d)&&ctx.connected,!d.pageId?'Choose a connected Facebook Page or Instagram account.':!directDestination(d)?'This format cannot be auto-published to '+d.channel+'.':'Reconnect '+(d.account||d.channel)+' in Settings.');
 const max=platform==='instagram'?2200:5000;
 push('caption','Caption',!!caption&&Array.from(caption).length<=max,!caption?'Write the caption.':'Shorten the caption to '+max.toLocaleString('en-US')+' characters.');
 push('language',platform==='facebook'?'Thai caption':'English caption',!caption||languageOk(platform,caption),platform==='facebook'?'Facebook captions are in Thai.':'Instagram captions are in English.');
 push('media','Media',...mediaCheck(d,creative));
 push('rights','Media rights',!!d.rightsConfirmed,'Confirm the media usage rights.');
 push('cta','CTA or booking link',!d.ctaUrl||httpsUrl(d.ctaUrl),'Use a full https:// link.');
 push('promo','Promotion dates',!d.promoEndsAt||!at||d.promoEndsAt>=bangkokDay(at),'The promotion ends '+(d.promoEndsAt||'')+', before the publishing day.');
 push('duplicate','No duplicate post',!ctx.hasLiveLink&&!ctx.otherActiveJob,ctx.hasLiveLink?'This destination already has a live post.':'Another publishing job already exists for this destination.');
 // Each content item counts once per day, at its earliest post. Items planned earlier keep their place; later ones wait.
 const day=at?bangkokDay(at):'',first=new Map<string,number>();
 for(const p of ctx.otherPosts)if(p.at&&bangkokDay(p.at)===day)first.set(p.contentId,Math.min(first.get(p.contentId)??Infinity,p.at));
 const items=new Set([...first].filter(([id,t])=>t<at||t===at&&id<ctx.contentId).map(([id])=>id));
 push('daily','Two posts a day',!at||!!d.dayLimitOverride||items.size<DAY_LIMIT,items.size+' other content '+(items.size===1?'item is':'items are')+' already planned for '+day+'. Bass can allow an extra post.');
 const near=at?ctx.otherPosts.filter(p=>p.at&&Math.abs(p.at-at)<OVERLAP_MS):[];
 push('overlap','No overlapping time',!near.length,'Another content item is planned within 15 minutes ('+[...new Set(near.map(p=>p.contentId))].join(', ')+').');
 return checks;
}
function mediaCheck(d:Destination,creative:CreativeState):[boolean,string]{
 const ids=d.assets||[];
 if(!ids.length)return [false,'Upload and select the media.'];
 const versions=ids.map(id=>{const a=creative.assets.find(x=>x.id===id);return a?currentVersion(a):undefined;});
 if(versions.some(v=>!v))return [false,'A selected file was removed. Select the media again.'];
 const list=versions as NonNullable<typeof versions[number]>[],video=videoFormat(d.format);
 if(video){
  if(list.length!==1||list[0].mediaType!=='video')return [false,'Choose one video.'];
  return [true,''];
 }
 if(list.some(v=>v.mediaType==='video'))return [false,'Choose image files for this format.'];
 if(d.format==='Photo'&&list.length!==1)return [false,'Choose one image.'];
 if(d.format==='Carousel'&&(list.length<2||list.length>20))return [false,'Choose 2 to 20 images for a carousel.'];
 if(list.some(v=>/\.webp$/i.test(v.name)||/\.webp$/i.test(v.original)))return [false,'Replace WebP images with PNG or JPEG.'];
 if(list.some(v=>v.width&&v.height&&v.width*v.height>9_000_000))return [false,'Export images at 3000×3000 or smaller.'];
 if(d.channel==='Instagram'){
  if(list.some(v=>v.width<320||v.width/v.height<.8||v.width/v.height>1.91))return [false,'Instagram images need 320px width and a 4:5 to 1.91:1 ratio.'];
  if(list.some(v=>Math.abs(v.width/v.height-list[0].width/list[0].height)>.005))return [false,'Use one aspect ratio for every carousel image.'];
 }
 return [true,''];
}

// ---- Evaluation -------------------------------------------------------------------------------
export type PlanInput={
 destination:Destination;creative:CreativeState;cta:string;tasks:PlanTask[];
 /** The latest plan approval recorded for this destination, if any. */
 approval?:PlanApproval;
 /** Who must approve when no valid approval exists: the final approval step's approver. */
 approver?:{name:string;task?:string};
 job?:PlanJob;ctx:CheckContext;
};
const ACTIVE=['ready','preparing','processing','publishing','checking'];
export function evaluatePlan(i:PlanInput):PlanEvaluation{
 const d=i.destination,now=i.ctx.now,at=d.plannedAt||0;
 const {blockers:taskBlockers,progress}=taskState(i.tasks,d);
 const current=packageSnapshot(d,i.creative,i.cta),print=fingerprint(current);
 const approval=i.approval&&i.approval.state==='valid'?i.approval:undefined;
 const stale=approval&&approval.fingerprint!==print;
 const approvalValid=!!approval&&!stale;
 const invalidate=stale?{approvalId:approval!.id,changes:changedFields(approval!.snapshot,current)}:undefined;
 const checks=planChecks(d,i.creative,i.ctx);
 const empty={blockers:[],checks,progress,approvalValid,eligible:false,...(invalidate?{invalidate}:{})};
 if(!at&&!i.job)return {...empty,status:null,base:null,action:{kind:'none'}};
 const job=i.job&&i.job.status!=='cancelled'?i.job:undefined;
 if(d.liveUrl||d.manualPosted||job?.status==='published')return {...empty,status:'published',base:'published',action:{kind:'none'}};
 if(job&&job.status!=='ready'&&ACTIVE.includes(job.status))return {...empty,status:'publishing',base:'publishing',action:{kind:'none'}};
 if(job&&['failed','uncertain'].includes(job.status))return {...empty,status:'failed',base:'failed',blockers:[{kind:'check',label:job.error||(job.status==='uncertain'?'Verify the live post before doing anything else.':'Publishing failed.')}],action:{kind:'none'}};
 if(d.planCancelled){
  return {...empty,status:'cancelled',base:'cancelled',action:job?.status==='ready'?{kind:'cancel_job',jobId:job.id,reason:'Publication cancelled'}:{kind:'none'}};
 }
 // A queued job stays queued only while its approval still covers the exact package and time.
 let cancel:PlanAction|undefined;
 if(job?.status==='ready'&&job.planApproval){
  const reason=!d.autoPublish?'Auto-publish turned off':!approvalValid||job.planApproval!==approval?.id?'Approval no longer matches the content':job.scheduledAt!==at?'Publishing time changed':'';
  if(reason)cancel={kind:'cancel_job',jobId:job.id,reason};
  else return {...empty,status:'scheduled',base:'scheduled',eligible:true,action:{kind:'none'}};
 }else if(job?.status==='ready')return {...empty,status:'scheduled',base:'scheduled',action:{kind:'none'}};
 if(d.missedAt&&!cancel)return {...empty,status:'missed',base:'missed',blockers:[{kind:'check',label:'The planned time passed. Choose a new time.'}],action:{kind:'none'}};
 const blockers:Blocker[]=[...taskBlockers];
 if(!approvalValid)blockers.push({kind:'approval',label:invalidate?'Approval invalidated: '+invalidate.changes.join(', ')+' changed':'Final creative & auto-publish approval',owner:i.approver?.name,taskId:i.approver?.task});
 // The time check is reported separately below: a passed time is "missed", not a production blocker.
 for(const c of checks)if(!c.ok&&c.id!=='time')blockers.push({kind:'check',label:c.detail||c.label,check:c.id});
 if(!d.autoPublish&&d.pageId)blockers.push({kind:'mode',label:'Manual posting'});
 const timeOk=checks.find(c=>c.id==='time')!.ok;
 const base:PlanStatus=taskBlockers.length?'in_production':!approvalValid?'awaiting_approval':'approved';
 const eligible=!!d.autoPublish&&!blockers.length&&timeOk;
 if(!d.autoPublish){
  const status:PlanStatus=at&&at<=now?'missed':taskBlockers.length?'in_production':'planned';
  return {...empty,status,base:status,blockers,eligible:false,action:cancel||{kind:'none'}};
 }
 if(at<=now)return {...empty,status:'missed',base:'missed',blockers,action:cancel||{kind:'mark_missed',reason:blockers.length?'Not ready at the planned time':'The planned time passed before scheduling'}};
 const risky=at-now<=AT_RISK_MS&&!eligible;
 return {...empty,status:risky?'at_risk':base,base,blockers,eligible,action:cancel||(eligible?{kind:'queue'}:{kind:'none'})};
}

/** Which deadline notice applies now. Each fires once per planned time. */
export function deadlineStage(at:number,now:number):'24h'|'4h'|null{
 if(!at||at<=now)return null;
 if(at-now<=ESCALATE_MS)return '4h';
 if(at-now<=AT_RISK_MS)return '24h';
 return null;
}

/** Destinations an approval covers: the listed ones, else every auto-publishable planned destination. */
export function approvalTargets(list:Destination[],ids:string[]){
 const chosen=ids.length?list.filter(d=>ids.includes(d.id)):list.filter(d=>d.pageId&&d.plannedAt&&!d.planCancelled&&!d.liveUrl);
 return chosen;
}
/** What must exist before an exact package can be approved. Tasks may still be open. */
export function approvable(d:Destination,creative:CreativeState){
 const missing:string[]=[];
 if(!d.pageId)missing.push('connected account');
 if(!d.plannedAt)missing.push('publishing time');
 if(!(d.caption||'').trim())missing.push('caption');
 const [media]=mediaCheck(d,creative);if(!media)missing.push('media');
 return missing;
}
