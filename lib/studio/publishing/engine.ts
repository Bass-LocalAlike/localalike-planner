import type {PublishingJob} from './model';
import {livePostUrl} from './model';
export type PublishingPort={save:()=>Promise<void>;post:(path:string,params:Record<string,string>)=>Promise<string>;read:(path:string,params:Record<string,string>)=>Promise<Record<string,unknown>>;mediaUrl:(index:number)=>Promise<string>};
export function facebookVideoReceipt(video:Record<string,unknown>,id:string){
 const status=video.status as {video_status?:string;publishing_phase?:{publish_status?:string}}|undefined;
 const link=String(video.permalink_url||'');
 const url=link.startsWith('/')&&!link.startsWith('//')?'https://www.facebook.com'+link:link;
 const phase=status?.publishing_phase?.publish_status;
 return String(video.id)===id&&status?.video_status==='ready'&&(!phase||phase==='published')&&livePostUrl('facebook',url)?url:'';
}
// One durable step per request. No Graph POST is automatically retried.
export async function advancePublishing(job:PublishingJob,port:PublishingPort){
 const checkpoint=job.checkpoint,payload=job.payload;
 if(['published','uncertain','failed','cancelled'].includes(job.status))return;
 if(checkpoint.inflight){job.status=job.status==='publishing'?'uncertain':'failed';checkpoint.error=job.status==='uncertain'?'Meta may have published this post. Check the account and verify its live link; do not repost.':'Media preparation was interrupted. Retry can resume without reposting a confirmed post.';checkpoint.inflight=false;await port.save();return;}
 checkpoint.error='';checkpoint.startedAt??=Date.now();
 const send=async(path:string,params:Record<string,string>,publicPost=false)=>{
  checkpoint.inflight=true;await port.save();
  let id:string;try{id=await port.post(path,params);}catch(error){
   const definite=error instanceof Error&&'definite' in error&&error.definite===true;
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
