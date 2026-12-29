import {currentVersion,type CreativeState,type CreativeVersion} from '../creative-model';
export type SocialPlatform='facebook'|'instagram';
export type PublishingStatus='ready'|'preparing'|'processing'|'publishing'|'checking'|'published'|'failed'|'uncertain'|'cancelled';
export type PublishingDraft={pageId:string;platform:SocialPlatform;caption:string;assets:string[]};
export type PublishingPayload=PublishingDraft&{account:string;targetId:string;graphics:CreativeVersion[];creativeRevision:number;creativeManifest:string;approvedBy:string;approvedAt:string;sourceSignature:string;destinationId?:string;scheduledAt?:number;projectSchedule?:boolean;video?:true;/** Created by conditional auto-publishing from this plan approval (studio_publish_approvals.id). */planApproval?:string};
export type PublishingCheckpoint={media:string[];publishedAt?:string;checked?:number;container?:string;postId?:string;permalink?:string;inflight?:boolean;error?:string;linkSaved?:boolean;startedAt?:number;retries?:number;retryAt?:number;verifyHistory?:boolean};
export type PublishingJob={id:string;contentId:string;status:PublishingStatus;payload:PublishingPayload;checkpoint:PublishingCheckpoint;revision:number;lease:string;leaseUntil:number;createdAt:string};
export type PublishingAccount={pageId:string;name:string;instagramId?:string;instagramName?:string;facebook:boolean;instagram:boolean;issue?:string};
export function validateDraft(input:PublishingDraft,state:CreativeState,video=false){
 if(!input||!['facebook','instagram'].includes(input.platform)||!/^\d+$/.test(input.pageId))throw Error('Choose a connected Facebook Page or Instagram account.');
 if(typeof input.caption!=='string'||!input.caption.trim()||Array.from(input.caption).length>(input.platform==='instagram'?2200:5000))throw Error(input.platform==='instagram'?'Write an Instagram caption up to 2,200 characters.':'Write a Facebook caption up to 5,000 characters.');
 if(!Array.isArray(input.assets)||!input.assets.length||input.assets.length>20||new Set(input.assets).size!==input.assets.length)throw Error('Select between 1 and 20 approved images.');
 const graphics=input.assets.map(id=>{const asset=state.assets.find(a=>a.id===id);if(!asset)throw Error('A selected image changed. Review the graphics again.');return currentVersion(asset);});
 if(video){
  if(graphics.length!==1||graphics[0].mediaType!=='video')throw Error('Choose one approved video.');
  return graphics;
 }
 if(graphics.some(graphic=>graphic.mediaType==='video'))throw Error('Choose image files for this format.');
 if(input.platform==='instagram'){
  for(const graphic of graphics)if(graphic.width<320||graphic.width/graphic.height<.8||graphic.width/graphic.height>1.91)throw Error('Instagram images need a width of at least 320px and a ratio between 4:5 and 1.91:1. Upload an appropriate export.');
  if(graphics.some(g=>Math.abs(g.width/g.height-graphics[0].width/graphics[0].height)>.005))throw Error('Use the same aspect ratio for all Instagram carousel images to avoid automatic cropping.');
 }
 return graphics;
}
export function livePostUrl(platform:SocialPlatform,url:string){try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname!=='/'&&(platform==='instagram'?['instagram.com','www.instagram.com'].includes(u.hostname):['facebook.com','www.facebook.com','m.facebook.com'].includes(u.hostname));}catch{return false;}}
export const publishingLocked=(status:PublishingStatus)=>!['published','failed','cancelled'].includes(status);
