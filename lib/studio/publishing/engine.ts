import type {PublishingJob} from './model';
import {livePostUrl} from './model';
export type PublishingPort={sendBefore?:number;save:()=>Promise<void>;post:(path:string,params:Record<string,string>)=>Promise<string>;read:(path:string,params:Record<string,string>)=>Promise<Record<string,unknown>>;mediaUrl:(index:number)=>Promise<string>};
export function facebookVideoReceipt(video:Record<string,unknown>,id:string){
 const status=video.status as {video_status?:string;publishing_phase?:{publish_status?:string}}|undefined;
 const link=String(video.permalink_url||'');
 const url=link.startsWith('/')&&!link.startsWith('//')?'https://www.facebook.com'+link:link;
 const phase=status?.publishing_phase?.publish_status;
 return String(video.id)===id&&status?.video_status==='ready'&&(!phase||phase==='published')&&livePostUrl('facebook',url)?url:'';
}
/** Meta errors that mean 'not now' rather than 'never': rate limits, temporary faults, a media download that failed. */
export const RECOVERABLE=new Set([1,2,4,17,32,341,613,80001,9007,324,9004]);
export const MAX_RETRIES=3;
/** 2, 4 and 8 minutes. Meta's rate limits clear within that, and the job stays well inside the 20:00 recovery. */
export const retryDelay=(attempt:number)=>2**attempt*60000;
// One durable step per request. A Graph POST is retried only after Meta definitely rejected it with a recoverable code,
// at most MAX_RETRIES times, and a public post only after the account's recent posts show it was not published.
export async function advancePublishing(job:PublishingJob,port:PublishingPort){
 const checkpoint=job.checkpoint,payload=job.payload;
 if(['published','uncertain','failed','cancelled'].includes(job.status))return;
 if(checkpoint.retryAt&&checkpoint.retryAt>Date.now())return;
 // Only preparation writes create private, unpublished media. Never replay a
 // public request whose response may have been lost. Resume on a fresh lease
 // so access, approvals and the immutable media snapshot are checked again.
 if(checkpoint.inflight){
  const privateStep=job.status==='preparing'&&!checkpoint.postId&&!checkpoint.permalink&&!checkpoint.linkSaved;
  checkpoint.inflight=false;
  if(!privateStep){
   job.status='uncertain';
   checkpoint.error='Meta may have published this post. Check the account and verify its live link; do not repost.';
  }else if((checkpoint.retries||0)<MAX_RETRIES){
   checkpoint.retries=(checkpoint.retries||0)+1;
   checkpoint.retryAt=Date.now()+retryDelay(checkpoint.retries);
   checkpoint.verifyHistory=true;
   checkpoint.error='Interrupted private upload. Automatic recovery '+checkpoint.retries+' of '+MAX_RETRIES+'.';
  }else{
   job.status='failed';
   checkpoint.error='Private media recovery limit reached. Review the upload and account history.';
  }
  await port.save();return;
 }
 checkpoint.error='';checkpoint.startedAt??=Date.now();
 const send=async(path:string,params:Record<string,string>,publicPost=false)=>{
  // Snapshot validation and media lookup can consume the remaining request
  // budget. Defer before recording a write that has not actually started.
  if(port.sendBefore!==undefined&&Date.now()>=port.sendBefore)return null;
  if(publicPost)checkpoint.verifyHistory=false;
  checkpoint.inflight=true;await port.save();
  let id:string;try{id=await port.post(path,params);}catch(error){
   const definite=error instanceof Error&&'definite' in error&&error.definite===true;
   const code=error instanceof Error&&'code' in error?Number(error.code):NaN,tries=checkpoint.retries||0;
   if(definite&&RECOVERABLE.has(code)&&tries<MAX_RETRIES){
    checkpoint.retries=tries+1;checkpoint.retryAt=Date.now()+retryDelay(tries+1);checkpoint.inflight=false;if(publicPost)checkpoint.verifyHistory=true;
    checkpoint.error=(error instanceof Error?error.message:'Meta asked to wait.')+' Retry '+(tries+1)+' of '+MAX_RETRIES+' is automatic.';
    await port.save();return null;
   }
   job.status=publicPost&&!definite?'uncertain':'failed';checkpoint.inflight=false;checkpoint.error=publicPost&&!definite?'Meta may have published this post. Check the account and verify its live link; do not repost.':error instanceof Error?error.message:'Meta did not confirm this step.';await port.save();return null;
  }
  checkpoint.inflight=false;return id;
 };
 if(job.status==='ready'){job.status='preparing';await port.save();return;}
 if(job.status==='preparing'){
  if(payload.video){
   if(payload.platform==='facebook'){job.status='publishing';await port.save();return;}
   const videoUrl=await port.mediaUrl(0);
   const id=await send(payload.targetId+'/media',{media_type:'REELS',video_url:videoUrl,caption:payload.caption});
   if(!id)return;
   checkpoint.container=id;job.status='processing';await port.save();return;
  }
  if(checkpoint.media.length<payload.graphics.length){
   const index=checkpoint.media.length,url=await port.mediaUrl(index),single=payload.graphics.length===1;
   const id=await send(payload.platform==='facebook'?payload.pageId+'/photos':payload.targetId+'/media',payload.platform==='facebook'?{url,published:'false'}:{image_url:url,...(single?{caption:payload.caption}:{is_carousel_item:'true'})});
   if(!id)return;checkpoint.media.push(id);if(payload.platform==='instagram'&&single){checkpoint.container=id;job.status='processing';}
   await port.save();return;
  }
  if(payload.platform==='facebook'){job.status='publishing';await port.save();return;}
  if(!checkpoint.container){
   // Confirm every carousel child is ready before creating the parent.
   const checked=checkpoint.checked||0;if(checked<checkpoint.media.length){const state=await port.read(checkpoint.media[checked],{fields:'status_code'});if(state.status_code==='FINISHED')checkpoint.checked=checked+1;else if(['ERROR','EXPIRED'].includes(String(state.status_code))){job.status='failed';checkpoint.error='An Instagram image failed processing. Cancel this draft and review the image.';}else if(Date.now()-(checkpoint.startedAt||0)>15*60*1000){job.status='failed';checkpoint.error='Instagram image processing timed out.';}await port.save();return;}
   const id=await send(payload.targetId+'/media',{media_type:'CAROUSEL',children:checkpoint.media.join(','),caption:payload.caption});if(!id)return;checkpoint.container=id;
  }
  job.status='processing';await port.save();return;
 }
 if(job.status==='processing'){
  const state=await port.read(checkpoint.container!,{fields:'status_code'});
  if(state.status_code==='FINISHED')job.status='publishing';
  else if(['ERROR','EXPIRED','PUBLISHED'].includes(String(state.status_code))){job.status=state.status_code==='PUBLISHED'?'uncertain':'failed';checkpoint.error=state.status_code==='PUBLISHED'?'Instagram reports this container was already published. Verify its live link.':'Instagram could not process this media. Cancel and prepare a new draft.';}
  else if(Date.now()-(checkpoint.startedAt||0)>15*60*1000){job.status='failed';checkpoint.error='Instagram processing timed out. Review this draft before retrying.';}
  await port.save();return;
 }
 if(job.status==='publishing'){
  // Before a public post is sent again, the account's own recent posts decide whether the first attempt went out.
  if(checkpoint.verifyHistory){
   const facebook=payload.platform==='facebook',list=await port.read(facebook?payload.pageId+'/published_posts':payload.targetId+'/media',{fields:facebook?'id,message,created_time,permalink_url':'id,caption,timestamp,permalink',limit:'25'});
   if(!Array.isArray(list.data)||list.paging&&typeof list.paging==='object'&&'next' in list.paging&&!(list.data as Array<Record<string,string>>).some(p=>Date.parse(p.created_time||p.timestamp)<(checkpoint.startedAt||0)-60000)){
    job.status='uncertain';checkpoint.error='Incomplete account history. Verify live posts before retrying.';await port.save();return;
   }
   const since=(checkpoint.startedAt||0)-60000,match=(list.data as Array<Record<string,string>>|undefined||[]).find(p=>String(p.message??p.caption??'').trim()===payload.caption.trim()&&Date.parse(p.created_time||p.timestamp)>=since);
   if(match){checkpoint.postId=match.id;job.status='checking';await port.save();return;}
  }
  if(payload.video&&payload.platform==='facebook'){
   const fileUrl=await port.mediaUrl(0);
   const id=await send(payload.pageId+'/videos',{file_url:fileUrl,description:payload.caption,published:'true'},true);
   if(!id)return;
   checkpoint.postId=id;job.status='checking';await port.save();return;
  }
  const id=await send(payload.platform==='facebook'?payload.pageId+'/feed':payload.targetId+'/media_publish',payload.platform==='facebook'?{message:payload.caption,attached_media:JSON.stringify(checkpoint.media.map(media_fbid=>({media_fbid})))}:{creation_id:checkpoint.container!},true);
  if(!id)return;checkpoint.postId=id;job.status='checking';await port.save();return;
 }
 if(job.status==='checking'){
  if(!checkpoint.postId){job.status='uncertain';checkpoint.error='Post receipt is unavailable. Verify the live link before continuing.';await port.save();return;}
  if(payload.video&&payload.platform==='facebook'){
   const video=await port.read(checkpoint.postId,{fields:'id,status,permalink_url'});
   const url=facebookVideoReceipt(video,checkpoint.postId);
   const state=video.status as {video_status?:string}|undefined;
   if(url){
    checkpoint.permalink=url;job.status='published';await port.save();
   }else if(state?.video_status==='error'||Date.now()-(checkpoint.startedAt||0)>15*60*1000){
    job.status='uncertain';checkpoint.error='Facebook accepted the video, but publication could not be verified. Check the Page before reposting.';await port.save();
   }
   return;
  }
  const post=await port.read(checkpoint.postId,{fields:payload.platform==='facebook'?'id,is_published,permalink_url':'id,permalink'}),url=String((payload.platform==='facebook'?post.permalink_url:post.permalink)||'');
  if(String(post.id)===checkpoint.postId&&livePostUrl(payload.platform,url)&&(payload.platform!=='facebook'||post.is_published===true)){checkpoint.permalink=url;job.status='published';await port.save();}
 }
}
