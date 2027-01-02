import 'server-only';
import {finishDelivered} from './completion';
import {canManageRoles,getRole,pageAccess} from '@/lib/access';
import {graph} from '@/lib/meta/connections';
import {studioAssetAccess,studioAssetAccessFor,CreativeError} from '../creative-access';
import {creativeApproved,creativeManifest} from '../creative-model';
import {loadCreative} from '../creative-store';
import {callStudio} from '../server';
import {value,type Table,type RecordRow} from '../model';
import {readPublishingDestination} from '../destination-store';
import {directDestination,videoFormat} from '../destinations';
import {advancePublishing,facebookVideoReceipt} from './engine';
import {publishingAccounts,publishingPage,metaPublishPost,MetaPublishingError} from './meta';
import {MAX_PIXELS} from './jpeg';
import {publishingCopyReady,publishingJpeg,publishingMediaUrl,verifyPublishingVideo} from './media';
import {claimPublishingJob,getPublishingJob,listPublishingJobs,publishingDb,updatePublishingJob} from './database';
import {validateDraft,livePostUrl,type PublishingDraft,type PublishingPayload,type PublishingJob} from './model';
export async function publishingAccess(content:string,write=false,actor?:string,operation:"manual"|"schedule"|"cancel"=actor?"schedule":"manual"){
 // A project grant publishes only with authority delegated for that project; department access is unchanged.
 const access=actor?await studioAssetAccessFor(content,actor,write):await studioAssetAccess(content,write,true),permission=access.projectOnly?{edit:false}:await pageAccess(access.user.email,'marketing.post_today');
 const canPublish=access.projectOnly?!!access.canPublish:access.canApprove&&permission.edit;
 const canSchedule=access.projectOnly?!!(access.writable&&access.rights?.automatic&&access.rights.schedule):canPublish;
 const canCancel=access.projectOnly?!!(access.writable&&access.rights?.cancel):canPublish;
 if(write&&!(operation==='schedule'?canSchedule:operation==='cancel'?canCancel:canPublish))throw new CreativeError(access.projectOnly?'Publishing authority for this project is not assigned.':'Publishing requires a marketing head or administrator with Post Today edit access.',403);
 return {...access,canPublish,canSchedule,canCancel,canConnect:!access.projectOnly&&canManageRoles(await getRole(access.user.email))};
}
const sourceSignature=(table:Table,row:RecordRow)=>JSON.stringify(['Caption','Platform','Publish Date','Prior/Status','Content Title'].map(name=>value(table,row,name)));
const linkField=(platform:string)=>platform==='facebook'?'FB Post':'IG Post';
export function schedulingAvailable(){return process.env.PLANNER_PUBLISH_SCHEDULER_ENABLED==='true'&&((process.env.PLANNER_PUBLISH_SIGNING_KEY||process.env.PLANNER_META_SCHEDULER_SECRET)?.length||0)>=32;}
export async function publishingOverview(content:string){const access=await publishingAccess(content),creative=await loadCreative(content);const {finalApprovalState}=await import('./plan-service');const final=await finalApprovalState(content,undefined,creative).catch(()=>null);return {finalApprovals:final?.destinations??{},schedulingAvailable:schedulingAvailable(),jobs:await listPublishingJobs(content),accounts:await publishingAccounts(),canSchedule:access.canSchedule,canCancel:access.canCancel,canPublish:access.canPublish,canConnect:access.canConnect,creative,sourceCaption:value(access.data.tables.Planner!,access.record,'Caption')};}
async function otherReceipt(content:string,platform:string,url:string,id?:string){
 return (await listPublishingJobs(content)).some(j=>j.status==='published'&&j.payload.platform===platform&&
  !!j.payload.destinationId&&j.payload.destinationId!==id&&j.checkpoint.permalink===url);
}
import {requireProduction} from '@/lib/studio/auto-readiness';
async function checkProjectApprovals(content:string,destination:string,actor:string,execution=false){
 const {recordApprovals}=await import('@/lib/approvals/store');
 const {isPublishing,isFinalPublish}=await import('@/lib/approvals/model');
 for(const step of await recordApprovals('Content',content)){
  if(step.state==='cancelled'||step.state==='approved'||(step.destinations.length&&!step.destinations.includes(destination)))continue;
  if(isPublishing(step.purpose)&&!execution&&step.approver.toLowerCase()===actor.toLowerCase()&&step.state!=='rejected')continue;
  if(step.blocking||isPublishing(step.purpose)||isFinalPublish(step.purpose))
   throw new CreativeError('Complete the assigned approval before automatic publishing.',409);
 }
}
export async function preparePublishing(content:string,revision:number,drafts:PublishingDraft[],options?:{destinationId:string;scheduledAt?:number;video?:boolean;replace?:{id:string;revision:number}}){
 const access=await publishingAccess(content,true,undefined,options?.scheduledAt!==undefined?'schedule':'manual'),creative=await loadCreative(content);
 if(access.projectOnly){
  if(!options?.destinationId)throw new CreativeError('Choose the approved project destination.',403);
  await checkProjectApprovals(content,options.destinationId,access.user.email);
  const v=options.destinationId&&await readPublishingDestination(content,options.destinationId);
  if(!v||(options.scheduledAt!==undefined&&!access.canApprove)||!v.rightsConfirmed||v.planCancelled||!v.pageId||v.approvedRevision!==revision||
    (options.scheduledAt!==undefined&&!options.replace&&v.plannedAt!==options.scheduledAt)||drafts.length!==1||drafts[0].pageId!==v.pageId||
    drafts[0].platform!==v.channel.toLowerCase()||drafts[0].caption!==v.caption||JSON.stringify(drafts[0].assets)!==JSON.stringify(v.assets))
    throw new CreativeError('Confirm rights and approve the saved destination and time first.',403);
 }
 if(access.projectOnly||options?.scheduledAt!==undefined)await requireProduction(content,access.user.email);
 if(creative.revision!==revision||!creativeApproved(creative.state))throw new CreativeError('Approve the current graphics before reviewing a publishing draft.',409);
 if(!Array.isArray(drafts)||!drafts.length||drafts.length>8||new Set(drafts.map(d=>d.pageId+':'+d.platform)).size!==drafts.length)throw new CreativeError('Choose distinct publishing destinations.');
 if(options?.scheduledAt!==undefined&&(!schedulingAvailable()||!Number.isSafeInteger(options.scheduledAt)||options.scheduledAt<=Date.now()))throw new CreativeError('Choose a future time when auto-publishing is available.');
 const table=access.data.tables.Planner!,record=access.record;
 if(/^(posted|published|cancell?ed)$/i.test(value(table,record,'Prior/Status').trim()))throw new CreativeError('This content is already posted or cancelled.');
 await publishingMediaUrl(crypto.randomUUID(),0); // fail closed before approval if media signing is not configured
 const db=await publishingDb(),now=new Date().toISOString(),signature=sourceSignature(table,record);
 const jobs:PublishingJob[]=[];
 for(const draft of drafts){
  const graphics=validateDraft(draft,creative.state,options?.video);
  if(options?.video)await verifyPublishingVideo(content,graphics[0]);
  else for(const g of graphics){
   // Checked again, from the file itself, by the scheduled preflight; this refuses the known problems before approval.
   if(/\.webp$/i.test(g.name)||/\.webp$/i.test(g.original))throw new CreativeError('WebP images cannot be published automatically. Replace them with PNG or JPEG.',422);
   if(g.width&&g.height&&g.width*g.height>MAX_PIXELS)throw new CreativeError('An image is '+g.width+'×'+g.height+'. Export images at 3000×3000 or smaller for publishing.',422);
  }
  const page=await publishingPage(draft.pageId,draft.platform,true);
  const existingUrl=value(table,record,linkField(draft.platform)).trim();
  if(existingUrl&&!(options?.destinationId&&await otherReceipt(content,draft.platform,existingUrl,options.destinationId)))throw new CreativeError('This content already has a live '+draft.platform+' link. Review it before creating another post.');
  const payload:PublishingPayload={...(access.projectOnly&&options?.scheduledAt?{projectSchedule:true}:{}),pageId:draft.pageId,platform:draft.platform,assets:[...draft.assets],caption:draft.caption.trim(),graphics,account:draft.platform==='instagram'?'@'+page.instagram_business_account?.username:page.name||page.id,targetId:draft.platform==='instagram'?page.instagram_business_account!.id!:page.id,creativeRevision:revision,creativeManifest:creativeManifest(creative.state),approvedBy:access.user.email,approvedAt:now,sourceSignature:signature,...(options?{destinationId:options.destinationId,scheduledAt:options.scheduledAt,...(options.video?{video:true as const}:{})}:{})};
  jobs.push({id:crypto.randomUUID(),contentId:content,status:'ready',payload,checkpoint:{media:[]},revision:0,lease:'',leaseUntil:0,createdAt:now});
 }
 if(options?.replace){
  const {id,revision:expected}=options.replace;
  const old=await getPublishingJob(id), next=jobs[0].payload;
  if(!next.scheduledAt||jobs.length!==1||old.contentId!==content||old.status!=='ready'||old.revision!==expected||
     old.payload.destinationId!==next.destinationId||old.payload.pageId!==next.pageId||old.payload.platform!==next.platform||
     old.payload.targetId!==next.targetId||old.payload.caption!==next.caption||old.payload.sourceSignature!==signature||
     old.payload.creativeManifest!==next.creativeManifest||JSON.stringify(old.payload.assets)!==JSON.stringify(next.assets))
    throw new CreativeError('Review changed. Refresh before scheduling.',409);
  const payload={...old.payload,...(next.projectSchedule?{projectSchedule:true}:{}),scheduledAt:next.scheduledAt,approvedBy:next.approvedBy,approvedAt:now};
  const result=await db.prepare(`UPDATE studio_publishing SET payload_json=?,revision=revision+1,updated_at=?
    WHERE id=? AND content_id=? AND revision=? AND status='ready' AND lease_until<? AND
    EXISTS(SELECT 1 FROM studio_creative WHERE content_id=? AND revision=?)`)
    .bind(JSON.stringify(payload),now,id,content,expected,Date.now(),content,revision).run();
  if(result.meta.changes!==1)throw new CreativeError('Publishing started or changed. Refresh to check.',409);
  return listPublishingJobs(content);
 }
 const existing=await listPublishingJobs(content);if(jobs.some(job=>existing.some(old=>old.payload.pageId===job.payload.pageId&&old.payload.platform===job.payload.platform&&old.status!=='cancelled')))throw new CreativeError('A draft or receipt already exists for this destination. Continue, retry or cancel that draft.',409);
 const results=await db.batch(jobs.map(job=>db.prepare("INSERT INTO studio_publishing (id,content_id,page_id,platform,status,payload_json,checkpoint_json,created_at,updated_at) SELECT ?,?,?,?,'ready',?,'{\"media\":[]}',?,? WHERE EXISTS(SELECT 1 FROM studio_creative WHERE content_id=? AND revision=?)").bind(job.id,content,job.payload.pageId,job.payload.platform,JSON.stringify(job.payload),now,now,content,revision)));
 if(results.some(r=>r.meta.changes!==1))throw new CreativeError('Graphics changed while preparing this draft. Refresh before publishing.',409);
 return listPublishingJobs(content);
}
async function validateSnapshot(job:PublishingJob,access:Awaited<ReturnType<typeof publishingAccess>>,actor?:string){
 const content=job.contentId;
 if(job.payload.planApproval){
  // Conditional auto-publishing: the plan's own approval, tasks, rules and exact package are re-checked instead.
  const {assertPlanJob}=await import('./plan-service');
  await assertPlanJob(job);
  const existing=value(access.data.tables.Planner!,access.record,linkField(job.payload.platform)).trim();
  if(existing&&!(job.payload.destinationId&&await otherReceipt(content,job.payload.platform,existing,job.payload.destinationId)))throw new CreativeError('A live link already exists for this platform. Verify it before posting.',409);
  return;
 }
 if(job.payload.projectSchedule||access.projectOnly&&!job.payload.scheduledAt)await checkProjectApprovals(content,job.payload.destinationId||'',access.user.email,true);
 if(access.projectOnly||job.payload.scheduledAt)await requireProduction(content,access.user.email);
   const creative=await loadCreative(content);
   if(!creativeApproved(creative.state)||creativeManifest(creative.state)!==job.payload.creativeManifest||sourceSignature(access.data.tables.Planner!,access.record)!==(job.payload as PublishingPayload&{sourceSignature:string}).sourceSignature)throw new CreativeError('Content or approved graphics changed. Cancel this draft and review again.',409);
   if(job.payload.destinationId){
    const v=await readPublishingDestination(content,job.payload.destinationId,actor);
    if(access.projectOnly&&job.payload.scheduledAt&&(!v?.rightsConfirmed||v.planCancelled)&&job.payload.projectSchedule)throw new CreativeError('Confirm media rights and review the scheduled post.',409);
    if(!v||!directDestination(v)||videoFormat(v.format)!==!!job.payload.video||v.liveUrl||v.approvedRevision!==creative.revision||v.pageId!==job.payload.pageId||v.channel.toLowerCase()!==job.payload.platform||v.caption.trim()!==job.payload.caption||JSON.stringify(v.assets)!==JSON.stringify(job.payload.assets))throw new CreativeError('The destination changed. Cancel and review a new draft.',409);
   }
   const existingUrl=value(access.data.tables.Planner!,access.record,linkField(job.payload.platform)).trim();
   if(existingUrl&&!(job.payload.destinationId&&await otherReceipt(content,job.payload.platform,existingUrl,job.payload.destinationId)))throw new CreativeError('A live link already exists for this platform. Verify it before posting.',409);
}
/**
 * The scheduled preflight: approval, source snapshot, a live Meta permission check, and the media Meta will download.
 * A request that has to make a publishing JPEG does only that (one image, inside the Worker's CPU limit) and reports
 * 'warming'; the scheduler asks again a minute later. Once every image is ready the full check runs, so a conversion
 * or permission problem fails here, hours before the post is due.
 */
export async function checkSchedule(job:PublishingJob):Promise<'validated'|'warming'>{
 if(job.status!=='ready'||!job.payload.scheduledAt||!job.payload.approvedBy)throw new CreativeError('No scheduled review.',409);
 const access=await publishingAccess(job.contentId,true,job.payload.approvedBy);
 if(!job.payload.video)for(const graphic of job.payload.graphics){
  if(await publishingCopyReady(job.contentId,graphic))continue;
  await publishingJpeg(job.contentId,graphic);
  return 'warming';
 }
 await validateSnapshot(job,access,job.payload.approvedBy);
 await publishingPage(job.payload.pageId,job.payload.platform,true);
 if(job.payload.video)await verifyPublishingVideo(job.contentId,job.payload.graphics[0]);
 return 'validated';
}
export async function advancePublishingJob(content:string,id:string,action:'advance'|'retry'|'cancel'|'reconcile'|'saveLink',url?:string,scheduled=false,sendBefore?:number):Promise<PublishingJob>{
 const initial=await getPublishingJob(id);
 if(scheduled&&(!schedulingAvailable()||!['advance','saveLink'].includes(action)||!initial.payload.scheduledAt||initial.payload.scheduledAt>Date.now()))throw new CreativeError('This post is not due.',409);
 const access=await publishingAccess(content,true,scheduled?initial.payload.approvedBy:undefined,scheduled?'schedule':action==='cancel'?'cancel':'manual');if(initial.contentId!==content)throw new CreativeError('Publishing job not found.',404);
 if(action==='advance'&&['published','cancelled','uncertain','failed'].includes(initial.status))return initial;
 const {job,lease}=await claimPublishingJob(id);
 const commit=async()=>{
  await updatePublishingJob(job,lease,true);
  if(job.status!=='published'||!job.payload.destinationId||!job.checkpoint.permalink)return job;
  try{
   return await advancePublishingJob(content,id,'saveLink',undefined,scheduled);
  }catch{
   // A verified post must never be sent again because a Planner write failed.
   job.checkpoint.error='Published. Retry saving the live link and task progress.';
   return job;
  }
 };
 try{
  if(scheduled&&(job.payload.scheduledAt!==initial.payload.scheduledAt||job.payload.approvedBy!==initial.payload.approvedBy))throw new CreativeError('Schedule changed.',409);
  if(action==='cancel'){
   if(job.checkpoint.postId||job.status==='published'||job.status==='checking'||job.status==='uncertain'||job.status==='publishing'&&job.checkpoint.inflight)throw new CreativeError('This post may already be public. Verify its live link before changing it.',409);
   job.status='cancelled';job.checkpoint.inflight=false;return await commit();
  }
  if(action==='saveLink'){
   if(job.status!=='published'||!job.checkpoint.permalink)throw new CreativeError('Wait for a verified live post.');
   const table=access.data.tables.Planner!,field=linkField(job.payload.platform),before=value(table,access.record,field);
   if(before&&before!==job.checkpoint.permalink&&!(job.payload.destinationId&&await otherReceipt(content,job.payload.platform,before,job.payload.destinationId)))throw new CreativeError('A different live link is already saved. Review the content links instead of overwriting it.',409);
   if(!before)await callStudio({action:'v4.writeRecord',sheet:'Planner',id:content,changes:{[field]:job.checkpoint.permalink},expectedValues:{[field]:before},requestId:'social-link:'+job.id,actorEmail:access.user.email,actorName:access.user.email},1,access.user.email);
   if(job.payload.destinationId)await finishDelivered(content,access.user.email);
   job.checkpoint.error='';
   job.checkpoint.linkSaved=true;await updatePublishingJob(job,lease,true);return job;
  }
  const readOnly=action==='reconcile'||['published','checking','cancelled','uncertain'].includes(job.status)||!!job.checkpoint.inflight;
  const page=await publishingPage(job.payload.pageId,job.payload.platform,!readOnly);
  if(job.payload.targetId!==(job.payload.platform==='facebook'?page.id:page.instagram_business_account?.id))throw new CreativeError('The connected destination changed. Cancel and review a new draft.',409);
  if(action==='reconcile'){
   if(!['uncertain','checking'].includes(job.status)||!url||!livePostUrl(job.payload.platform,url))throw new CreativeError('Paste the live post link for this publishing attempt.');
   const normalized=(v:string)=>{const u=new URL(v);return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'');};
   if(job.payload.video&&job.payload.platform==='facebook'&&job.checkpoint.postId){
    const video=await graph(job.checkpoint.postId,page.access_token!,{fields:'id,status,permalink_url'});
    const permalink=facebookVideoReceipt(video,job.checkpoint.postId);
    if(!permalink||normalized(permalink)!==normalized(url))throw new CreativeError('That link was not verified for the Facebook video.',409);
    job.status='published';job.checkpoint={...job.checkpoint,inflight:false,permalink,error:''};
    return await commit();
   }
   const result=await graph(job.payload.targetId+(job.payload.platform==='facebook'?'/published_posts':'/media'),page.access_token!,{fields:job.payload.platform==='facebook'?'id,message,created_time,permalink_url':'id,caption,timestamp,permalink',limit:'50'});
   const post=(result.data as Array<Record<string,string>>).find(p=>{try{return (!job.checkpoint.postId||p.id===job.checkpoint.postId)&&normalized(p.permalink_url||p.permalink)===normalized(url)&&String(p.message||p.caption||'').trim()===job.payload.caption.trim()&&Date.parse(p.created_time||p.timestamp)>=Date.parse(job.createdAt)-60000;}catch{return false;}});
   if(!post)throw new CreativeError('That link was not verified on the selected account with this caption and publishing time. Keep the job on hold.',409);
   job.status='published';job.checkpoint={...job.checkpoint,inflight:false,postId:post.id,permalink:post.permalink_url||post.permalink,error:''};return await commit();
  }
  // Persisted post receipts only need read-only verification; never send them again.
  if(!['published','checking','cancelled','uncertain'].includes(job.status)&&!job.checkpoint.inflight){
   await validateSnapshot(job,access,scheduled?job.payload.approvedBy:undefined);
   if(action==='retry'){if(job.status!=='failed')throw new CreativeError('Only a confirmed failed attempt can be retried.');job.checkpoint.error='';job.status=job.payload.platform==='instagram'&&job.checkpoint.container?'processing':'preparing';}

  }
  await advancePublishing(job,{sendBefore,save:()=>updatePublishingJob(job,lease),post:(path,params)=>{if(readOnly)throw new MetaPublishingError('Check the existing receipt before publishing.',true);return metaPublishPost(path,page.access_token!,params)},read:(path,params)=>graph(path,page.access_token!,params),mediaUrl:index=>publishingMediaUrl(job.id,index)});
  return await commit();
 }catch(error){
  // Release only our own lease. An uncertain metadata response is inspected by the next request.
  try{await(await publishingDb()).prepare('UPDATE studio_publishing SET lease_until=0,lease=\'\' WHERE id=? AND lease=?').bind(job.id,lease).run();}catch{}
  if(error instanceof MetaPublishingError)throw new CreativeError(error.message,403);
  throw error;
 }
}
export async function assertNoPendingPublishing(content:string){if(await(await publishingDb()).prepare("SELECT 1 AS pending FROM studio_publishing WHERE content_id=? AND status NOT IN ('published','cancelled') LIMIT 1").bind(content).first())throw new CreativeError('Finish or cancel each publishing destination before marking the whole content Posted.',409);}
export async function assertPublishingEditable(content:string){if(await(await publishingDb()).prepare("SELECT 1 AS pending FROM studio_publishing WHERE content_id=? AND status NOT IN ('published','cancelled','failed') LIMIT 1").bind(content).first())throw new CreativeError('Cancel the active publishing draft before editing this content.',409);}
