import 'server-only';
import {env} from 'cloudflare:workers';
import {readBoundedStream} from '@/lib/platform/upload-policy';
import type {CreativeVersion} from './creative-model';
import {CreativeError} from './creative-access';
// Loaded on first use: the native image library is unavailable on Cloudflare Workers and must not break unrelated routes.
const loadSharp=async()=>(await import('sharp')).default;
// Previews are derived on the server from the actual original, never supplied separately by a client.
export async function prepareCreativeMedia(contentId:string,uploadId:string,actor:string,allowVideo=false):Promise<CreativeVersion>{
 if(!/^[a-f0-9-]{36}$/.test(uploadId)||!env.DB||!env.BUCKET)throw new CreativeError('Image storage unavailable.',503);
 const reservation=await env.DB.prepare("SELECT object_key,name,actor,completed FROM portable_uploads WHERE id=? AND kind='studio' AND record_id=?").bind(uploadId,contentId).first<{object_key:string;name:string;actor:string;completed:number}>();
 if(!reservation?.completed||reservation.actor!==actor)throw new CreativeError('Finish your image upload before adding it.',403);
 const original=await env.BUCKET.get(reservation.object_key);if(!original||original.customMetadata?.contentId!==contentId||original.customMetadata?.owner!==actor){await original?.body.cancel();throw new CreativeError('Image unavailable.',404);}
 const bytes=await readBoundedStream(original.body,original.size);
 const digest=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
 if(['video/mp4','video/webm'].includes(original.httpMetadata?.contentType||'')){
  if(!allowVideo)throw new CreativeError('Upload videos inside a destination.');
  return {id:uploadId,original:reservation.object_key,preview:reservation.object_key,thumbnail:reservation.object_key,
   mediaType:'video',name:reservation.name,width:0,height:0,size:original.size,by:actor,at:new Date().toISOString(),digest};
 }
 if(typeof WebSocketPair!=='undefined'||typeof navigator!=='undefined'&&navigator.userAgent==='Cloudflare-Workers'){
  const {imageSize}=await import('image-size');
  const info=imageSize(bytes);
  if(!['jpg','jpeg','webp','png'].includes(info.type||'')||!info.width||!info.height||info.width*info.height>32000000)throw new CreativeError('Choose a still image up to 32 megapixels.');
  return {id:uploadId,original:reservation.object_key,preview:reservation.object_key,thumbnail:reservation.object_key,name:reservation.name,width:info.width,height:info.height,size:original.size,by:actor,at:new Date().toISOString(),digest};
 }
 const image=(await loadSharp())(bytes,{limitInputPixels:32000000,animated:false,failOn:'warning'}),metadata=await image.metadata();
 if(!['jpeg','png','webp'].includes(metadata.format||'')||(metadata.pages||1)>1)throw new CreativeError('Upload a still JPEG, PNG or WebP image.');
 const preview=await image.clone().rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:84}).toBuffer({resolveWithObject:true});
 const thumbnail=await image.clone().rotate().resize({width:240,height:240,fit:'inside',withoutEnlargement:true}).webp({quality:76}).toBuffer();
 const keys={preview:reservation.object_key+'-preview.webp',thumbnail:reservation.object_key+'-thumb.webp'};
 for(const [kind,key] of Object.entries(keys)){
  const existing=await env.BUCKET.head(key);if(existing){if(existing.customMetadata?.contentId!==contentId||existing.customMetadata?.uploadId!==uploadId)throw new CreativeError('Preview could not be verified.');continue;}
  await env.BUCKET.put(key,kind==='preview'?preview.data:thumbnail,{httpMetadata:{contentType:'image/webp'},customMetadata:{contentId,uploadId,owner:actor}});
 }
 return {id:uploadId,original:reservation.object_key,...keys,name:reservation.name,width:preview.info.width,height:preview.info.height,size:original.size,by:actor,at:new Date().toISOString(),digest};
}
