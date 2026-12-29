import 'server-only';
import {finishDelivered} from './publishing/completion';
import {env} from 'cloudflare:workers';
import {requireProduction} from '@/lib/studio/auto-readiness';
import {CreativeError, studioAssetAccess, studioAssetAccessFor} from './creative-access';
import {loadCreative} from './creative-store';
import {creativeApproved,currentVersion} from './creative-model';
import {listPublishingJobs} from './publishing/database';
import {publishingPage} from './publishing/meta';
import {publishingAccess} from './publishing/service';
import {value} from './model';
import {destinationUrl, directDestination, plannedDestinations, videoFormat, type Destination} from './destinations';

async function read(content: string, write = false, actor?: string) {
 const access = actor ? await studioAssetAccessFor(content,actor,write) : await studioAssetAccess(content,write);
 const db = env.DB;
 if (!db) throw new CreativeError('Destination storage unavailable.', 503);
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_destinations (content_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, versions TEXT NOT NULL)').run();
 const row = await db.prepare('SELECT revision,versions FROM studio_destinations WHERE content_id=?').bind(content).first<{revision:number;versions:string}>();
 const table = access.data.tables.Planner!;
 const versions = row ? JSON.parse(row.versions) as Destination[] :
  plannedDestinations(value(table,access.record,'Platform'),value(table,access.record,'Caption'),value(table,access.record,'Words on Images/Videos'));
 return {access,db,versions,revision:row?.revision ?? 0};
}

export async function readPublishingDestination(content: string, id: string, actor?: string) {
 const {versions}=await read(content,false,actor);
 return versions.find(version=>version.id===id);
}

export async function destinationOverview(content: string) {
 const {access,versions,revision} = await read(content);
 const creative=await loadCreative(content);
 // Destinations whose final approval (Approve & schedule) still covers the saved package. Read-only.
 const {finalApprovalState}=await import('./publishing/plan-service');
 const final=await finalApprovalState(content,versions,creative).catch(()=>null);
 return {versions,revision,writable:access.writable,canApprove:access.canApprove,rights:access.rights,creative:{...creative,finalApproval:final?.media??null},finalApprovals:final?.destinations??{}};
}

export async function saveDestinations(content: string, revision: number, input: unknown, approve?: string, markPosted?: string, expectedCreativeRevision?:number) {
 const {access,db,versions,revision:current} = await read(content,true);
 if (revision !== current) throw new CreativeError('Destinations changed. Reload before saving.',409);
 if (!Array.isArray(input) || input.length > 32) throw new CreativeError('Choose up to 32 destinations.');
 if (approve && !access.canApprove) throw new CreativeError('Approval access required.',403);
 if(access.projectOnly){
  const rights=access.rights;
  const deny=()=>{throw new CreativeError('This change needs additional project access.',403)};
  if(markPosted&&!access.canPublish)deny();
  if(versions.some(v=>!input.some(x=>x?.id===v.id)))deny();
  for(const v of input){
   const old=versions.find(x=>x.id===v?.id);
   if(!v)deny();
   const changed=(keys:(keyof Destination)[])=>keys.some(k=>JSON.stringify(old?.[k]??'')!==JSON.stringify(v[k]??''));
   if(!rights?.destinations&&(!old||changed(['channel','caption','account','copy','brief','language','format','mediaUrl','pageId'])))deny();
   if(!rights?.media&&JSON.stringify(v.assets)!==JSON.stringify(old?.assets||[]))deny();
   if(changed(['liveUrl'])&&!access.canPublish)deny();
   if(changed(['plannedAt'])&&(!rights?.schedule||(v.plannedAt&&v.plannedAt<=Date.now())))deny();
   if((!!v.planCancelled!==!!old?.planCancelled||old?.autoPublish&&!v.autoPublish||old?.plannedAt&&!v.plannedAt)&&!rights?.cancel)deny();
   if(changed(['optionalTasks','resolvedTasks']))deny();
   if(old?.pageId&&!v.pageId&&!rights?.configure)deny();
   if((!!v.autoPublish!==!!old?.autoPublish||!!v.rightsConfirmed!==!!old?.rightsConfirmed||changed(['rightsNote']))&&!rights?.configure)deny();
   if(v.pageId&&changed(['channel','pageId'])){
    if(!rights?.configure||!['Facebook','Instagram'].includes(v.channel))deny();
    await publishingPage(v.pageId,v.channel.toLowerCase(),true);
   }
  }
 }
 const creative = await loadCreative(content);
 if(approve&&expectedCreativeRevision!==undefined&&expectedCreativeRevision!==creative.revision)throw new CreativeError('Media changed. Refresh and review again.',409);
 const next = input.map((raw): Destination => {
  if (!raw || typeof raw !== 'object') throw new CreativeError('Invalid destination.');
  const field = (key: string, max: number) => {
   const v = raw[key];
   if (typeof v !== 'string' || v.length > max) throw new CreativeError('Invalid destination ' + key + '.');
   return v.trim();
  };
  const item: Destination = {
   id:field('id',80),channel:field('channel',80),account:field('account',120),pageId:field('pageId',64),
   language:field('language',40),format:field('format',40),caption:field('caption',5000),copy:field('copy',8000),
   assets:raw.assets,mediaUrl:field('mediaUrl',2000),liveUrl:field('liveUrl',2000),
  };
  if(raw.autoVideo===true&&item.pageId&&videoFormat(item.format))item.autoVideo=true;
  if(raw.brief!==undefined)item.brief=field('brief',24000);
  if (!item.channel || !/^[\w-]+$/.test(item.id) || (item.pageId && !/^\d+$/.test(item.pageId))) throw new CreativeError('Choose a channel and account.');
  if (!Array.isArray(item.assets) || item.assets.length > 20 || item.assets.some(id=>typeof id !== 'string' || id.length>80) || new Set(item.assets).size !== item.assets.length) throw new CreativeError('Invalid media selection.');
  if ([item.mediaUrl,item.liveUrl].some(url=>url && !destinationUrl(url))) throw new CreativeError('Use a valid HTTP or HTTPS link.');
  if(item.assets.some(id=>creative.state.assets.some(asset=>asset.id===id&&asset.destinationId&&asset.destinationId!==item.id)))throw new CreativeError('Choose images uploaded for this destination.');
  const prior = versions.find(v=>v.id===item.id);
  if(raw.plannedAt!==undefined){
   if(!Number.isSafeInteger(raw.plannedAt)||raw.plannedAt<1||raw.plannedAt>253402214399999)throw new CreativeError('Invalid planned time.');
   item.plannedAt=raw.plannedAt;
  }
  // Conditional auto-publishing plan fields. The day-limit override is set only by an approver at approval time,
  // and "missed" is cleared only by choosing a new future time.
  if(raw.autoPublish===true)item.autoPublish=true;
  if(raw.ctaUrl!==undefined&&field('ctaUrl',2000)){if(!destinationUrl(field('ctaUrl',2000)))throw new CreativeError('Use a valid CTA or booking link.');item.ctaUrl=field('ctaUrl',2000);}
  if(raw.promoEndsAt!==undefined&&raw.promoEndsAt!==''){if(typeof raw.promoEndsAt!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(raw.promoEndsAt))throw new CreativeError('Invalid promotion end date.');item.promoEndsAt=raw.promoEndsAt;}
  if(raw.rightsConfirmed===true)item.rightsConfirmed=true;
  if(raw.rightsNote!==undefined&&field('rightsNote',500))item.rightsNote=field('rightsNote',500);
  for(const key of ['optionalTasks','resolvedTasks'] as const){
   const list=raw[key];
   if(list===undefined)continue;
   if(!Array.isArray(list)||list.length>100||list.some((id:unknown)=>typeof id!=='string'||!/^[\w:.-]{1,100}$/.test(id)))throw new CreativeError('Invalid task selection.');
   if(list.length)item[key]=[...new Set(list as string[])];
  }
  if(raw.planCancelled===true)item.planCancelled=true;
  const before=versions.find(v=>v.id===item.id);
  if(before?.dayLimitOverride)item.dayLimitOverride=before.dayLimitOverride;
  if(before?.missedAt&&!(item.plannedAt&&item.plannedAt!==before.plannedAt&&item.plannedAt>Date.now()))item.missedAt=before.missedAt;
  if (markPosted === item.id && (!item.liveUrl || directDestination(item))) throw new CreativeError('Add the live link for this manual post.');
  item.manualPosted = markPosted === item.id || (!!item.liveUrl && item.liveUrl === prior?.liveUrl && prior.manualPosted !== false);
  item.publishedAt = markPosted === item.id ? (prior?.liveUrl===item.liveUrl?prior?.publishedAt:undefined) || new Date().toISOString() : prior?.publishedAt;
  // Plan administration (mode, optional or resolved tasks, missed state, override) is not part of the approved content.
  const fingerprint = ({approvedRevision,liveUrl,manualPosted,autoPublish,optionalTasks,resolvedTasks,missedAt,dayLimitOverride,planCancelled,...draft}:Destination) => JSON.stringify(draft);
  if (prior && fingerprint(prior) === fingerprint(item) && prior.approvedRevision !== undefined) item.approvedRevision = prior.approvedRevision;
  if (approve === item.id) {
   if(item.pageId&&(!directDestination(item)||!item.caption.trim()||!item.assets.length))throw new CreativeError('Check format, caption and uploaded media.');
   if(directDestination(item)){
    const video=videoFormat(item.format);
    if(video||item.format==='Photo'){
     if(item.assets.length!==1)throw new CreativeError(video?'Choose one video.':'Choose one image.');
    }else if(item.assets.length<2)throw new CreativeError('Choose at least two images for a carousel.');
    if(creative.state.assets.some(asset=>item.assets.includes(asset.id)&&Boolean(currentVersion(asset).mediaType)!==video))
     throw new CreativeError(video?'Choose a video file.':'Choose image files.');
   }
   if (!item.assets.length && !item.mediaUrl) throw new CreativeError('Add media before approving.');
   if (item.assets.length && (!creativeApproved(creative.state) || item.assets.some(id=>!creative.state.assets.some(asset=>asset.id===id)))) throw new CreativeError('Approve the selected graphics in Creative first.');
   item.approvedRevision = creative.revision;
  }
  return item;
 });
 if(approve&&next.some(v=>v.id===approve&&v.pageId))await requireProduction(content,access.user.email);
 if (new Set(next.map(v=>v.id)).size!==next.length || ([approve,markPosted].some(id=>id&&!next.some(v=>v.id===id)))) throw new CreativeError('Invalid destination selection.');
 const changed=versions.filter(old=>old.pageId&&old.pageId!==next.find(v=>v.id===old.id)?.pageId);
 if(changed.length){
  const jobs=await listPublishingJobs(content);
  const guards:string[]=[];
  const args:(string|number)[]=[];
  const writes=[];
  for(const old of changed){
   const job=jobs.find(j=>j.status!=='cancelled'&&j.payload.destinationId===old.id);
   if(!job)continue;
   const item=next.find(v=>v.id===old.id);
   if(!item||job.status!=='ready'||job.payload.pageId!==old.pageId||job.checkpoint.inflight||job.checkpoint.postId)
    throw new CreativeError('This destination has publishing activity. Check its status before changing it.',409);
   const access=await publishingAccess(content,true,undefined,!item.pageId?'cancel':'manual');
   const payload={...job.payload};
   const manual=!item.pageId;
   if(item.channel!==old.channel||payload.platform!==item.channel.toLowerCase())
    throw new CreativeError('Choose an account on the same platform.',409);
   if(manual){
    item.plannedAt=payload.scheduledAt;
   }else{
    const draftFields=({approvedRevision,pageId,account,manualPosted,plannedAt,...rest}:Destination)=>JSON.stringify(rest);
    if(!directDestination(item)||draftFields(item)!==draftFields(old)||old.approvedRevision!==creative.revision||
       payload.creativeRevision!==creative.revision||payload.caption!==item.caption.trim()||JSON.stringify(payload.assets)!==JSON.stringify(item.assets)||
       item.liveUrl||!creativeApproved(creative.state))
     throw new CreativeError('Save the account change separately from edits to approved content.',409);
    if(next.some(v=>v.id!==item.id&&v.channel===item.channel&&v.pageId===item.pageId))
     throw new CreativeError('That account already has a destination.',409);
    const page=await publishingPage(item.pageId,payload.platform,true);
    const ig=payload.platform==='instagram';
    payload.pageId=page.id;
    payload.targetId=ig?page.instagram_business_account!.id!:page.id;
    item.account=payload.account=ig?'@'+page.instagram_business_account!.username:page.name||page.id;
    payload.approvedBy=access.user.email;
    payload.approvedAt=new Date().toISOString();
    item.approvedRevision=creative.revision;
   }
   guards.push("EXISTS(SELECT 1 FROM studio_publishing WHERE id=? AND content_id=? AND revision=? AND status='ready' AND lease_until<?)");
   args.push(job.id,content,job.revision,Date.now());
   writes.push(db.prepare('UPDATE studio_publishing SET page_id=?,payload_json=?,status=?,revision=revision+1,updated_at=? WHERE id=?')
    .bind(payload.pageId,JSON.stringify(payload),manual?'cancelled':'ready',new Date().toISOString(),job.id));
  }
  if(writes.length){
   // A failed compare must abort the whole D1 transaction. versions is NOT NULL.
   const save=db.prepare(`UPDATE studio_destinations SET revision=revision+1,versions=CASE WHEN revision=?
     AND EXISTS(SELECT 1 FROM studio_creative WHERE content_id=? AND revision=?) AND ${guards.join(' AND ')}
     THEN ? ELSE NULL END WHERE content_id=?`).bind(revision,content,creative.revision,...args,JSON.stringify(next),content);
   try{await db.batch([save,...writes]);}
   catch{throw new CreativeError('Account already in use or schedule changed. Refresh before trying again.',409);}
   if(markPosted)await finishDelivered(content,access.user.email);
 return {versions:next,revision:revision+1,writable:access.writable,canApprove:access.canApprove,rights:access.rights,creative};
  }
 }
 const result = await db.prepare('INSERT INTO studio_destinations(content_id,revision,versions) VALUES (?,1,?) ON CONFLICT(content_id) DO UPDATE SET revision=studio_destinations.revision+1, versions=excluded.versions WHERE studio_destinations.revision=?')
  .bind(content,JSON.stringify(next),revision).run();
 if (result.meta.changes !== 1) throw new CreativeError('Destinations changed. Reload before saving.',409);
 if(markPosted)await finishDelivered(content,access.user.email);
 return {versions:next,revision:revision+1,writable:access.writable,canApprove:access.canApprove,rights:access.rights,creative};
}
