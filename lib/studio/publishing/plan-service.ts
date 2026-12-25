import 'server-only';
// Conditional auto-publishing, server side. Rules live in ./plan.ts; this file reads the records, records approvals,
// and performs the one action an evaluation asks for. It runs after every Studio save that touches the content
// (event-driven), and from the existing minute scheduler as a safety net for deadlines and missed events.
import {env} from 'cloudflare:workers';
import {callStudio} from '../server';
import {entries,value,type Dataset} from '../model';
import {preparationTasks} from '../workflow';
import {loadCreative} from '../creative-store';
import {creativeManifest} from '../creative-model';
import {CreativeError} from '../creative-access';
import {videoFormat,type Destination} from '../destinations';
import {listPublishingJobs,publishingDb} from './database';
import {publishingPage} from './meta';
import {publishingMediaUrl,verifyPublishingVideo} from './media';
import {validateDraft,type PublishingJob,type PublishingPayload,type SocialPlatform} from './model';
import {
 approvable,approvalTargets,deadlineStage,evaluatePlan,fingerprint,packageSnapshot,PLAN_STATUS_LABEL,PLAN_STATUS_TONE,publishDisplay,taskState,
 type DayPost,type PlanApproval,type PlanEvaluation,type PlanTask,
} from './plan';
import type {Approval} from '@/lib/approvals/model';

export const FINAL_PUBLISH='final_publish';
const schema=[
 `CREATE TABLE IF NOT EXISTS studio_publish_approvals (id TEXT PRIMARY KEY, content_id TEXT NOT NULL, destination_id TEXT NOT NULL,
  approval_task TEXT NOT NULL, fingerprint TEXT NOT NULL, snapshot TEXT NOT NULL, approved_by TEXT NOT NULL, approved_at TEXT NOT NULL,
  state TEXT NOT NULL, invalidated_at TEXT, reason TEXT)`,
 'CREATE INDEX IF NOT EXISTS studio_publish_approvals_content ON studio_publish_approvals(content_id,destination_id)',
 `CREATE TABLE IF NOT EXISTS studio_plan_state (content_id TEXT NOT NULL, destination_id TEXT NOT NULL, platform TEXT NOT NULL,
  at INTEGER NOT NULL, status TEXT NOT NULL, done INTEGER NOT NULL, total INTEGER NOT NULL, blockers TEXT NOT NULL, owners TEXT NOT NULL,
  updated_at INTEGER NOT NULL, PRIMARY KEY(content_id,destination_id))`,
 `CREATE TABLE IF NOT EXISTS studio_plan_events (id INTEGER PRIMARY KEY AUTOINCREMENT, content_id TEXT NOT NULL, destination_id TEXT NOT NULL,
  kind TEXT NOT NULL, actor TEXT NOT NULL, summary TEXT NOT NULL, detail TEXT, at TEXT NOT NULL, dedupe TEXT UNIQUE)`,
 'CREATE INDEX IF NOT EXISTS studio_plan_events_content ON studio_plan_events(content_id,id)',
];
let ready=false;
export async function planDb(){
 const db=env.DB;if(!db)throw new CreativeError('Publishing storage is unavailable.',503);
 if(!ready){for(const s of schema)await db.prepare(s).run();ready=true;}
 return db;
}

type ApprovalRow={id:string;content_id:string;destination_id:string;approval_task:string;fingerprint:string;snapshot:string;approved_by:string;approved_at:string;state:'valid'|'invalidated';invalidated_at:string|null;reason:string|null};
const toApproval=(r:ApprovalRow):PlanApproval=>({id:r.id,contentId:r.content_id,destinationId:r.destination_id,approvalTask:r.approval_task,fingerprint:r.fingerprint,snapshot:r.snapshot,approvedBy:r.approved_by,approvedAt:r.approved_at,state:r.state,...(r.invalidated_at?{invalidatedAt:r.invalidated_at}:{}),...(r.reason?{reason:r.reason}:{})});

export async function planEvent(content:string,destination:string,kind:string,actor:string,summary:string,detail?:Record<string,unknown>,dedupe?:string){
 const db=await planDb();
 const r=await db.prepare('INSERT OR IGNORE INTO studio_plan_events(content_id,destination_id,kind,actor,summary,detail,at,dedupe) VALUES (?,?,?,?,?,?,?,?)')
  .bind(content,destination,kind,actor,summary.slice(0,600),detail?JSON.stringify(detail):null,new Date().toISOString(),dedupe??null).run();
 return r.meta.changes===1;
}

async function readDestinations(content:string){
 const db=await planDb();
 const row=await db.prepare("SELECT revision,versions FROM studio_destinations WHERE content_id=? AND json_valid(versions)").bind(content).first<{revision:number;versions:string}>().catch(()=>null);
 return {revision:row?.revision??0,versions:row?JSON.parse(row.versions) as Destination[]:[]};
}
/** One compare-and-set write of destination fields the system owns (missed state). Never touches content fields. */
async function patchDestination(content:string,revision:number,id:string,patch:Partial<Destination>){
 const db=await planDb(),{revision:current,versions}=await readDestinations(content);
 if(current!==revision)return false;
 const next=versions.map(v=>v.id===id?{...v,...patch}:v);
 const r=await db.prepare('UPDATE studio_destinations SET revision=revision+1,versions=? WHERE content_id=? AND revision=?').bind(JSON.stringify(next),content,revision).run();
 return r.meta.changes===1;
}

/** Planned posts of other content on the given Bangkok days (both platforms, published included, cancelled excluded). */
async function otherPosts(content:string,days:string[],cancelledContent:Set<string>):Promise<DayPost[]>{
 if(!days.length)return [];
 const db=await planDb(),like=days.map(()=>'versions LIKE ?').join(' OR ');
 const rows=await db.prepare(`SELECT content_id,versions FROM studio_destinations WHERE content_id<>? AND json_valid(versions) AND (${like})`)
  .bind(content,...days.map(()=>'%plannedAt%')).all<{content_id:string;versions:string}>().catch(()=>({results:[] as {content_id:string;versions:string}[]}));
 const out:DayPost[]=[];
 for(const r of rows.results){
  if(cancelledContent.has(r.content_id))continue;
  for(const v of JSON.parse(r.versions) as Destination[]){
   if(!v.plannedAt||v.planCancelled)continue;
   if(days.includes(new Date(v.plannedAt+25200000).toISOString().slice(0,10)))out.push({contentId:r.content_id,destinationId:v.id,at:v.plannedAt});
  }
 }
 return out;
}

/** Cheap guard: only content with a planned destination is evaluated after a save. */
export async function hasPlans(content:string){
 const db=await planDb();
 return !!await db.prepare("SELECT 1 AS ok FROM studio_destinations WHERE content_id=? AND versions LIKE '%plannedAt%'").bind(content).first();
}
export type PlanContext=Awaited<ReturnType<typeof loadPlanContext>>;
export async function loadPlanContext(content:string,data?:Dataset){
 const dataset=data||await callStudio({action:'v4.studio',sheets:['Planner','Tracker','Project']}) as unknown as Dataset;
 const table=dataset.tables.Planner,entry=entries(dataset).find(e=>e.source==='Planner'&&e.record.id===content);
 if(!table||!entry)throw new CreativeError('Content not found.',404);
 const [{revision,versions},creative,jobs,db]=await Promise.all([readDestinations(content),loadCreative(content),listPublishingJobs(content),planDb()]);
 const approvals=(await db.prepare('SELECT * FROM studio_publish_approvals WHERE content_id=? ORDER BY approved_at DESC').bind(content).all<ApprovalRow>()).results.map(toApproval);
 const {recordApprovals}=await import('@/lib/approvals/store');
 const steps=(await recordApprovals('Content',content)).filter(a=>a.purpose===FINAL_PUBLISH&&a.state!=='cancelled');
 const tasks:(PlanTask&{ownerEmail:string})[]=preparationTasks(dataset,entry);
 const cancelled=new Set(table.rows.filter(r=>/^cancell?ed$/i.test(value(table,r,'Prior/Status').trim())).map(r=>r.id));
 const days=[...new Set(versions.filter(v=>v.plannedAt).map(v=>new Date(v.plannedAt!+25200000).toISOString().slice(0,10)))];
 return {
  content,dataset,entry,revision,versions,creative,jobs,approvals,steps,tasks,
  title:value(table,entry.record,'Content Title'),project:value(table,entry.record,'Project')||value(table,entry.record,'Project Name'),
  cta:value(table,entry.record,'Call to Action'),contentCancelled:cancelled.has(content),
  others:await otherPosts(content,days,cancelled),
 };
}

function jobFor(ctx:PlanContext,d:Destination){
 return ctx.jobs.find(j=>j.status!=='cancelled'&&j.payload.platform===d.channel.toLowerCase()&&(j.payload.destinationId?j.payload.destinationId===d.id:j.payload.pageId===d.pageId));
}
function stepFor(ctx:PlanContext,d:Destination){
 return ctx.steps.find(a=>!a.destinations.length||a.destinations.includes(d.id));
}
export function evaluateDestination(ctx:PlanContext,d:Destination,now=Date.now(),atPublish=false):PlanEvaluation{
 const job=jobFor(ctx,d),step=stepFor(ctx,d),platform=d.channel.toLowerCase();
 const approval=ctx.approvals.find(a=>a.destinationId===d.id);
 const otherActiveJob=ctx.jobs.some(j=>j!==job&&j.status!=='cancelled'&&j.payload.platform===platform&&j.payload.pageId===d.pageId&&j.status!=='published');
 const evaluation=evaluatePlan({
  destination:ctx.contentCancelled?{...d,planCancelled:true}:d,creative:ctx.creative.state,cta:ctx.cta,tasks:ctx.tasks,
  ...(approval?{approval}:{}),...(step?{approver:{name:step.approverName,task:step.task}}:{}),
  ...(job?{job:{id:job.id,status:job.status,scheduledAt:job.payload.scheduledAt,destinationId:job.payload.destinationId,planApproval:job.payload.planApproval,error:job.checkpoint.error}}:{}),
  ctx:{contentId:ctx.content,now,connected:!!d.pageId,hasLiveLink:!!d.liveUrl,otherActiveJob,otherPosts:ctx.others,atPublish},
 });
 if(!step&&!evaluation.approvalValid&&d.autoPublish)for(const b of evaluation.blockers)if(b.kind==='approval')b.label='Add a Final creative & auto-publish approval step';
 return evaluation;
}

/** Owners who see this destination's blockers in their notices: task owners, the approver, and the requester. */
function owners(ctx:PlanContext,d:Destination,e:PlanEvaluation){
 const list=new Set<string>();
 for(const b of e.blockers){
  const task=ctx.tasks.find(t=>t.id===b.taskId);if(task?.ownerEmail)list.add(task.ownerEmail);
  const step=ctx.steps.find(a=>a.task===b.taskId);if(step)list.add(step.approver.toLowerCase());
 }
 const step=stepFor(ctx,d);if(step){list.add(step.requester.toLowerCase());if(e.blockers.some(b=>b.kind==='approval'))list.add(step.approver.toLowerCase());}
 return [...list].filter(Boolean);
}

async function invalidate(ctx:PlanContext,approvalId:string,changes:string[],actor:string){
 const db=await planDb(),now=new Date().toISOString(),reason=changes.join(', ')+' changed';
 const r=await db.prepare("UPDATE studio_publish_approvals SET state='invalidated',invalidated_at=?,reason=? WHERE id=? AND state='valid'").bind(now,reason,approvalId).run();
 if(r.meta.changes!==1)return;
 const row=ctx.approvals.find(a=>a.id===approvalId)!;row.state='invalidated';
 await planEvent(ctx.content,row.destinationId,'invalidated',actor,'Approval invalidated: '+reason,{approval:approvalId,changes});
 // The approval step goes back to waiting; its decision stays in history and a new round starts when it is sent again.
 const {getApproval,updateApproval,addEvent}=await import('@/lib/approvals/store');
 const step=await getApproval(row.approvalTask).catch(()=>null);
 if(step?.state==='approved'&&await updateApproval(step.task,{revision:step.revision,state:'approved'},{state:'planned',round:step.round+1,decidedBy:null,decidedAt:null,activatedAt:null,dueAt:null,attention:'Approval invalidated: '+reason})){
  await addEvent({task:step.task,round:step.round,kind:'invalidated',actor,summary:'Approval invalidated: '+reason+'. The previous decision stays in history.',detail:{changes}});
  const {setTaskStatus}=await import('@/lib/approvals/engine');
  await setTaskStatus(ctx.dataset,step.task,'open',{email:actor,name:'Publishing schedule'}).catch(()=>null);
 }
}

async function cancelJob(ctx:PlanContext,d:Destination,jobId:string,reason:string,actor:string){
 const db=await publishingDb();
 const r=await db.prepare("UPDATE studio_publishing SET status='cancelled',revision=revision+1,updated_at=? WHERE id=? AND status='ready' AND lease_until<?").bind(new Date().toISOString(),jobId,Date.now()).run();
 if(r.meta.changes===1){const job=ctx.jobs.find(j=>j.id===jobId);if(job)job.status='cancelled';await planEvent(ctx.content,d.id,'unscheduled',actor,'Removed from the publishing queue: '+reason,{job:jobId});}
}

/** Creates the publishing job for an approved, ready destination. The approver's authority is re-checked now. */
async function queue(ctx:PlanContext,d:Destination,actor:string){
 const approval=ctx.approvals.find(a=>a.destinationId===d.id&&a.state==='valid');
 if(!approval)return;
 const {schedulingAvailable,publishingAccess}=await import('./service');
 if(!schedulingAvailable())throw new CreativeError('Auto-publishing is unavailable right now.',503);
 await publishingAccess(ctx.content,true,approval.approvedBy);
 const platform=d.channel.toLowerCase() as SocialPlatform,video=videoFormat(d.format);
 const graphics=validateDraft({pageId:d.pageId,platform,caption:d.caption,assets:d.assets},ctx.creative.state,video);
 if(video)await verifyPublishingVideo(ctx.content,graphics[0]);
 const page=await publishingPage(d.pageId,platform,true);
 await publishingMediaUrl(crypto.randomUUID(),0);
 const now=new Date().toISOString(),id=crypto.randomUUID();
 const payload:PublishingPayload={pageId:d.pageId,platform,assets:[...d.assets],caption:d.caption.trim(),graphics,
  account:platform==='instagram'?'@'+page.instagram_business_account?.username:page.name||page.id,
  targetId:platform==='instagram'?page.instagram_business_account!.id!:page.id,
  creativeRevision:ctx.creative.revision,creativeManifest:creativeManifest(ctx.creative.state),approvedBy:approval.approvedBy,approvedAt:approval.approvedAt,
  sourceSignature:'',destinationId:d.id,scheduledAt:d.plannedAt,planApproval:approval.id,...(video?{video:true as const}:{})};
 const db=await publishingDb();
 // One statement: the approval must still be valid for this exact package, and the unique index allows one active job.
 const r=await db.prepare(`INSERT OR IGNORE INTO studio_publishing (id,content_id,page_id,platform,status,payload_json,checkpoint_json,created_at,updated_at)
  SELECT ?,?,?,?,'ready',?,'{"media":[]}',?,? WHERE EXISTS(SELECT 1 FROM studio_publish_approvals WHERE id=? AND state='valid' AND fingerprint=?)`)
  .bind(id,ctx.content,d.pageId,platform,JSON.stringify(payload),now,now,approval.id,approval.fingerprint).run();
 if(r.meta.changes!==1)return;
 ctx.jobs.unshift({id,contentId:ctx.content,status:'ready',payload,checkpoint:{media:[]},revision:0,lease:'',leaseUntil:0,createdAt:now} as PublishingJob);
 await planEvent(ctx.content,d.id,'scheduled',actor,'Scheduled automatically: '+d.channel+' · '+d.account+' · '+bangkok(d.plannedAt!)+' · approved by '+approval.approvedBy,{job:id,approval:approval.id});
}

export const bangkok=(at:number)=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(at)+' Bangkok';

async function saveState(ctx:PlanContext,d:Destination,e:PlanEvaluation){
 const db=await planDb();
 // Only auto-publish plans get saved state (calendar status and deadline notices). Existing manual posts are untouched.
 if(!e.status||!d.autoPublish){await db.prepare('DELETE FROM studio_plan_state WHERE content_id=? AND destination_id=?').bind(ctx.content,d.id).run();return;}
 await db.prepare(`INSERT INTO studio_plan_state(content_id,destination_id,platform,at,status,done,total,blockers,owners,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)
  ON CONFLICT(content_id,destination_id) DO UPDATE SET platform=excluded.platform,at=excluded.at,status=excluded.status,done=excluded.done,total=excluded.total,blockers=excluded.blockers,owners=excluded.owners,updated_at=excluded.updated_at`)
  .bind(ctx.content,d.id,d.channel.toLowerCase(),d.plannedAt||0,e.status,e.progress.done,e.progress.total,JSON.stringify(e.blockers.slice(0,12)),JSON.stringify(owners(ctx,d,e)),Date.now()).run();
}

/**
 * Evaluate every planned destination of one content item and take the single action each needs:
 * invalidate a stale approval, unqueue a job that no longer matches, queue an eligible post, or (from the scheduler)
 * record a missed time. Facebook and Instagram are evaluated independently.
 */
export async function evaluateContentPlans(content:string,actor='system',options:{sweep?:boolean;now?:number;data?:Dataset}={}){
 const ctx=await loadPlanContext(content,options.data),now=options.now??Date.now(),results:Array<{destination:Destination;evaluation:PlanEvaluation}>=[];
 for(const d of ctx.versions){
  if(!d.plannedAt&&!jobFor(ctx,d))continue;
  let e=evaluateDestination(ctx,d,now);
  if(e.invalidate){await invalidate(ctx,e.invalidate.approvalId,e.invalidate.changes,actor);e=evaluateDestination(ctx,d,now);}
  if(e.action.kind==='cancel_job'){await cancelJob(ctx,d,e.action.jobId,e.action.reason,actor);e=evaluateDestination(ctx,d,now);}
  if(e.action.kind==='queue'){
   try{await queue(ctx,d,actor);e=evaluateDestination(ctx,d,now);}
   catch(error){
    // Connection, permission or media problems found at scheduling time stay visible as blockers; nothing is queued.
    const message=error instanceof Error?error.message:'Could not schedule this post.';
    await planEvent(content,d.id,'blocked',actor,'Not scheduled: '+message,undefined,'blocked:'+d.id+':'+(d.plannedAt||0)+':'+message.slice(0,80));
    e={...e,blockers:[...e.blockers,{kind:'check',label:message}],eligible:false,action:{kind:'none'}};
   }
  }
  if(options.sweep&&e.action.kind==='mark_missed'&&!d.missedAt){
   if(await patchDestination(content,ctx.revision,d.id,{missedAt:new Date(now).toISOString()})){
    ctx.revision++;d.missedAt=new Date(now).toISOString();
    await planEvent(content,d.id,'missed',actor,'Missed: '+d.channel+' was not ready at '+bangkok(d.plannedAt!)+'. Choose a revised schedule.',{blockers:e.blockers.map(b=>b.label)});
    e=evaluateDestination(ctx,d,now);
   }
  }
  if(options.sweep&&d.autoPublish&&!e.eligible&&e.status&&['in_production','awaiting_approval','approved','at_risk'].includes(e.status)){
   const stage=deadlineStage(d.plannedAt||0,now);
   if(stage)await planEvent(content,d.id,'deadline_'+stage,actor,(stage==='4h'?'Escalated: due within 4 hours · ':'Due within 24 hours · ')+'waiting for '+e.blockers.slice(0,4).map(b=>b.label+(b.owner?' ('+b.owner+')':'')).join(', '),{blockers:e.blockers},stage+':'+d.id+':'+d.plannedAt);
  }
  await saveState(ctx,d,e);
  results.push({destination:d,evaluation:e});
 }
 return {ctx,results};
}

/** Re-checked immediately before each publishing step of a plan job. Throws a hold reason; never publishes on doubt. */
export async function assertPlanJob(job:PublishingJob){
 const ctx=await loadPlanContext(job.contentId),d=ctx.versions.find(v=>v.id===job.payload.destinationId);
 if(!d)throw new CreativeError('The destination was removed. Held.',409);
 const e=evaluateDestination(ctx,d,Date.now(),true);
 const approval=ctx.approvals.find(a=>a.destinationId===d.id&&a.state==='valid');
 if(!approval||approval.id!==job.payload.planApproval||!e.approvalValid)throw new CreativeError('Held: the approval no longer matches the content.',409);
 if(job.payload.scheduledAt!==d.plannedAt)throw new CreativeError('Held: the publishing time changed.',409);
 if(!d.autoPublish||d.planCancelled||ctx.contentCancelled)throw new CreativeError('Held: auto-publishing was turned off or cancelled.',409);
 // A queued evaluation reports no blockers, so the rules are re-run directly here. The job itself is excluded from the
 // duplicate check (evaluateDestination never counts it); an existing live link is handled by the caller's receipt check.
 const tasks=taskState(ctx.tasks,d).blockers;
 if(tasks.length)throw new CreativeError('Held: '+(tasks[0].kind==='cancelled_task'?tasks[0].label:'waiting for '+tasks[0].label),409);
 const failed=e.checks.find(c=>!c.ok&&!(c.id==='duplicate'&&d.liveUrl));
 if(failed)throw new CreativeError('Held: '+(failed.detail||failed.label),409);
}

// ---- Approval ---------------------------------------------------------------------------------
/**
 * Prepare "Approve & schedule" for a Final creative & auto-publish step: checks every covered destination has a
 * complete package now (tasks may still be open), then returns a commit that records approval of that exact version.
 */
export async function prepareFinalPublish(a:Approval,approver:{email:string;name:string},input:{rightsConfirmed?:boolean;allowExtraPost?:boolean}){
 const ctx=await loadPlanContext(a.recordId),targets=approvalTargets(ctx.versions,a.destinations);
 if(!targets.length)throw new CreativeError('Add a platform, account and publishing time in the Publishing schedule before approving.',409);
 const changed=new Map<string,Partial<Destination>>();
 for(const d of targets){
  const missing=approvable(d,ctx.creative.state);
  if(missing.length)throw new CreativeError(d.channel+' needs '+missing.join(', ')+' before it can be approved.',409);
  const patch:Partial<Destination>={};
  if(!d.rightsConfirmed){if(!input.rightsConfirmed)throw new CreativeError('Confirm the media rights to approve.',409);patch.rightsConfirmed=true;patch.rightsNote=(d.rightsNote||'')||'Confirmed by '+approver.name+' at approval';}
  if(input.allowExtraPost&&!d.dayLimitOverride)patch.dayLimitOverride={by:approver.email,at:new Date().toISOString()};
  if(!d.autoPublish)patch.autoPublish=true;
  if(Object.keys(patch).length)changed.set(d.id,patch);
 }
 return async()=>{
  const db=await planDb();
  if(changed.size){
   const next=ctx.versions.map(v=>changed.has(v.id)?{...v,...changed.get(v.id)}:v);
   const r=await db.prepare('UPDATE studio_destinations SET revision=revision+1,versions=? WHERE content_id=? AND revision=?').bind(JSON.stringify(next),a.recordId,ctx.revision).run();
   if(r.meta.changes!==1)throw new CreativeError('The schedule changed while approving. Refresh and review again.',409);
   ctx.versions=next;
  }
  const now=new Date().toISOString(),recorded:string[]=[];
  for(const d of ctx.versions.filter(v=>targets.some(t=>t.id===v.id))){
   const snapshot=packageSnapshot(d,ctx.creative.state,ctx.cta);
   // An unchanged package keeps its approval (and any queued job); only a different package replaces it.
   if(ctx.approvals.some(x=>x.destinationId===d.id&&x.state==='valid'&&x.fingerprint===fingerprint(snapshot))){recorded.push(d.channel+' · '+d.account+' · '+bangkok(d.plannedAt!)+' (already approved)');continue;}
   await db.batch([
    db.prepare("UPDATE studio_publish_approvals SET state='invalidated',invalidated_at=?,reason='Replaced by a newer approval' WHERE content_id=? AND destination_id=? AND state='valid'").bind(now,a.recordId,d.id),
    db.prepare("INSERT INTO studio_publish_approvals(id,content_id,destination_id,approval_task,fingerprint,snapshot,approved_by,approved_at,state) VALUES (?,?,?,?,?,?,?,?,'valid')")
     .bind(crypto.randomUUID(),a.recordId,d.id,a.task,fingerprint(snapshot),JSON.stringify(snapshot),approver.email.toLowerCase(),now),
   ]);
   recorded.push(d.channel+' · '+d.account+' · '+bangkok(d.plannedAt!));
   await planEvent(a.recordId,d.id,'approved',approver.email,'Approved & scheduled by '+approver.name+' for this exact version ('+snapshot.assets.length+' media, caption, '+bangkok(d.plannedAt!)+')',{approvalTask:a.task});
  }
  return recorded;
 };
}

// ---- Read models ------------------------------------------------------------------------------
/**
 * Final approvals that still cover each destination's saved package, and whether they cover all the creative's media.
 * Read-only: screens use it to show approval consistently; nothing here schedules, cancels or publishes.
 */
export async function finalApprovalState(content:string,versions?:Destination[],creative?:Awaited<ReturnType<typeof loadCreative>>){
 const [saved,loaded,db]=await Promise.all([versions?null:readDestinations(content),creative?null:loadCreative(content),planDb()]);
 const list=versions??saved!.versions,state=(creative??loaded!).state;
 const rows=(await db.prepare("SELECT * FROM studio_publish_approvals WHERE content_id=? AND state='valid' ORDER BY approved_at DESC").bind(content).all<ApprovalRow>()).results.map(toApproval);
 const {finalApprovals,mediaFinalApproval}=await import('./final-approval');
 const destinations=finalApprovals(rows,list,state);
 return {destinations,media:mediaFinalApproval(state,list,destinations)};
}
export type PlanRow={
 id:string;channel:string;account:string;pageId:string;format:string;at:number;autoPublish:boolean;
 status:string|null;label:string;tone:string;reason:string;base:string|null;blockers:PlanEvaluation['blockers'];checks:PlanEvaluation['checks'];
 progress:{done:number;total:number};approval:{by:string;at:string}|null;approvalStep:{task:string;state:string;approver:string}|null;
 job:{status:string;scheduledAt?:number;error?:string;permalink?:string}|null;
 ctaUrl:string;promoEndsAt:string;rightsConfirmed:boolean;rightsNote:string;optionalTasks:string[];resolvedTasks:string[];
 dayLimitOverride:boolean;missedAt:string;planCancelled:boolean;liveUrl:string;caption:string;assets:string[];
};
export function planRows(ctx:PlanContext,results:Array<{destination:Destination;evaluation:PlanEvaluation}>):PlanRow[]{
 return results.map(({destination:d,evaluation:e})=>{
  const job=jobFor(ctx,d),approval=ctx.approvals.find(a=>a.destinationId===d.id&&a.state==='valid'&&e.approvalValid),step=stepFor(ctx,d);
  return {id:d.id,channel:d.channel,account:d.account,pageId:d.pageId,format:d.format,at:d.plannedAt||0,autoPublish:!!d.autoPublish,
   status:e.status,base:e.base,...(({label,tone,reason})=>({label,tone,reason}))(publishDisplay(e.status,e.blockers)),
   blockers:e.blockers,checks:e.checks,progress:e.progress,approval:approval?{by:approval.approvedBy,at:approval.approvedAt}:null,
   approvalStep:step?{task:step.task,state:step.state,approver:step.approverName}:null,
   job:job?{status:job.status,scheduledAt:job.payload.scheduledAt,...(job.checkpoint.error?{error:job.checkpoint.error}:{}),...(job.checkpoint.permalink?{permalink:job.checkpoint.permalink}:{})}:null,
   ctaUrl:d.ctaUrl||'',promoEndsAt:d.promoEndsAt||'',rightsConfirmed:!!d.rightsConfirmed,rightsNote:d.rightsNote||'',optionalTasks:d.optionalTasks||[],resolvedTasks:d.resolvedTasks||[],
   dayLimitOverride:!!d.dayLimitOverride,missedAt:d.missedAt||'',planCancelled:!!d.planCancelled,liveUrl:d.liveUrl||'',caption:d.caption||'',assets:d.assets||[]};
 });
}
export async function planEvents(content:string,limit=30){
 const db=await planDb();
 return (await db.prepare('SELECT destination_id AS destination,kind,actor,summary,at FROM studio_plan_events WHERE content_id=? ORDER BY id DESC LIMIT ?').bind(content,limit).all<{destination:string;kind:string;actor:string;summary:string;at:string}>()).results;
}

// ---- Scheduler sweep, deadline checks and the 20:00 reconciliation ------------------------------
/** Content with an auto-publish time within the next day or the past few hours. Bounded per run. */
export async function sweepPlans(now=Date.now(),limit=20){
 const db=await planDb();
 const rows=await db.prepare(`SELECT content_id,versions FROM studio_destinations WHERE json_valid(versions) AND versions LIKE '%"autoPublish":true%'`).all<{content_id:string;versions:string}>();
 const due=rows.results.map(r=>({content:r.content_id,at:Math.min(...(JSON.parse(r.versions) as Destination[]).filter(v=>v.autoPublish&&v.plannedAt&&!v.liveUrl&&!v.planCancelled&&!v.missedAt&&v.plannedAt>now-3*3600000&&v.plannedAt<now+25*3600000).map(v=>v.plannedAt!))}))
  .filter(r=>Number.isFinite(r.at)).sort((a,b)=>a.at-b.at).slice(0,limit);
 if(!due.length)return {checked:0};
 const data=await callStudio({action:'v4.studio',sheets:['Planner','Tracker','Project']}) as unknown as Dataset;
 let checked=0;
 for(const r of due){try{await evaluateContentPlans(r.content,'system',{sweep:true,now,data});checked++;}catch{/* One record's problem never stops the others. */}}
 return {checked};
}

/**
 * 20:00 Bangkok: compare today's scheduled posts with Meta's own publishing history. Read-only on Meta. A post whose
 * outcome was uncertain is marked published only when exactly one recent post on that account has the same caption.
 * Nothing is retried or reposted here.
 */
export async function reconcileDay(now=Date.now()){
 const day=new Date(now+25200000).toISOString().slice(0,10),start=Date.parse(day+'T00:00:00+07:00'),end=start+86400000;
 const db=await publishingDb(),{graph}=await import('@/lib/meta/connections');
 const jobs=(await db.prepare(`SELECT * FROM studio_publishing WHERE json_extract(payload_json,'$.scheduledAt') BETWEEN ? AND ? AND status<>'cancelled'`).bind(start,end-1).all<import('./database').JobRow>()).results;
 const {decodeJob}=await import('./database'),report:Array<{job:string;content:string;platform:string;result:string}>=[];
 for(const row of jobs){
  const job=decodeJob(row),p=job.payload,facebook=p.platform==='facebook';
  try{
   if(job.status==='ready'&&p.scheduledAt!<now-10*60000){report.push({job:job.id,content:job.contentId,platform:p.platform,result:'not run at the planned time'});continue;}
   if(!['published','uncertain'].includes(job.status)){report.push({job:job.id,content:job.contentId,platform:p.platform,result:job.status});continue;}
   const page=await publishingPage(p.pageId,p.platform,false);
   const list=await graph(p.targetId+(facebook?'/published_posts':'/media'),page.access_token!,{fields:facebook?'id,message,created_time,permalink_url':'id,caption,timestamp,permalink',limit:'50'});
   const posts=(list.data as Array<Record<string,string>>|undefined)||[];
   if(job.status==='published'){report.push({job:job.id,content:job.contentId,platform:p.platform,result:posts.some(x=>x.id===job.checkpoint.postId)?'verified':'live post not found in recent history'});continue;}
   const since=Date.parse(job.createdAt)-60000,matches=posts.filter(x=>String(x.message??x.caption??'').trim()===p.caption.trim()&&Date.parse(x.created_time||x.timestamp)>=since);
   if(matches.length!==1){report.push({job:job.id,content:job.contentId,platform:p.platform,result:matches.length?'several matching posts: verify by hand':'no matching post: still held'});continue;}
   const m=matches[0],checkpoint={...job.checkpoint,inflight:false,postId:m.id,permalink:m.permalink_url||m.permalink,error:''};
   const r=await db.prepare("UPDATE studio_publishing SET status='published',checkpoint_json=?,revision=revision+1,updated_at=? WHERE id=? AND status='uncertain'").bind(JSON.stringify(checkpoint),new Date().toISOString(),job.id).run();
   report.push({job:job.id,content:job.contentId,platform:p.platform,result:r.meta.changes===1?'confirmed from Meta history':'changed meanwhile'});
   if(r.meta.changes===1&&p.destinationId)await planEvent(job.contentId,p.destinationId,'reconciled','system','Confirmed published from Meta history at the 20:00 check',{job:job.id,permalink:checkpoint.permalink});
  }catch(error){report.push({job:job.id,content:job.contentId,platform:p.platform,result:'check failed: '+(error instanceof Error?error.message.slice(0,120):'unknown')});}
 }
 for(const r of report)if(!['verified','published','confirmed from Meta history'].includes(r.result)){
  const job=jobs.find(j=>j.id===r.job),dest=job?(JSON.parse(job.payload_json) as PublishingPayload).destinationId:'';
  if(dest)await planEvent(r.content,dest,'reconcile',"system",'20:00 check: '+r.result,{job:r.job},'reconcile:'+r.job+':'+day);
 }
 await env.DB!.prepare("INSERT INTO meta_settings(key,encrypted_value,updated_by,updated_at) VALUES (?,?,'publish-reconcile',?) ON CONFLICT(key) DO UPDATE SET encrypted_value=excluded.encrypted_value,updated_at=excluded.updated_at")
  .bind('publish:reconcile:'+day,JSON.stringify({at:now,report}),new Date().toISOString()).run().catch(()=>null);
 return {day,report};
}
export async function reconciledToday(now=Date.now()){
 const day=new Date(now+25200000).toISOString().slice(0,10);
 return !!await env.DB!.prepare('SELECT 1 FROM meta_settings WHERE key=?').bind('publish:reconcile:'+day).first().catch(()=>null);
}

// ---- Notices (read-only; computed from the saved state) ----------------------------------------
export async function planNotices(email:string,now:number){
 const db=await planDb().catch(()=>null);if(!db)return [];
 const rows=await db.prepare(`SELECT content_id,destination_id,platform,at,status,done,total,blockers FROM studio_plan_state
  WHERE at BETWEEN ? AND ? AND status IN ('in_production','awaiting_approval','approved','at_risk','missed','failed')
  AND EXISTS(SELECT 1 FROM json_each(owners) WHERE value=?) ORDER BY at LIMIT 30`).bind(now-3*86400000,now+86400000,email.toLowerCase()).all<{content_id:string;destination_id:string;platform:string;at:number;status:string;done:number;total:number;blockers:string}>().catch(()=>({results:[]}));
 return rows.results.map(r=>{
  const blockers=JSON.parse(r.blockers) as PlanEvaluation['blockers'],soon=r.at-now<=4*3600000,missed=r.status==='missed'||r.at<=now;
  return {taskId:r.content_id,threadId:'plan:'+r.content_id+':'+r.destination_id,id:'plan:'+r.content_id+':'+r.destination_id+':'+r.at+':'+r.status+(soon?':4h':''),
   category:'needs' as const,tone:(missed||soon?'blocker':'update') as 'blocker'|'update',overdue:missed,
   title:r.content_id+' — '+(r.platform==='facebook'?'Facebook':'Instagram')+' · '+(missed?'Missed':soon?'Due within 4 hours':'Due within 24 hours'),
   detail:(missed?'Choose a revised schedule. ':'')+'Waiting for: '+blockers.slice(0,3).map(b=>b.label+(b.owner?' ('+b.owner+')':'')).join(', ')+' · '+r.done+'/'+r.total+' steps',
   href:'/studio?item='+encodeURIComponent('Planner:'+r.content_id)+'&tab=Tasks'};
 });
}
