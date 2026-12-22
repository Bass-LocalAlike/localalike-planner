import 'server-only';
import {env} from 'cloudflare:workers';
import {readBoundedStream,uploadSignature} from '@/lib/platform/upload-policy';
import {metaRedirectUri} from '@/lib/meta/redirect-uri';
import type {CreativeVersion} from '../creative-model';
import {CreativeError} from '../creative-access';
import {imageFormat,publishingJpegFrom,PublishingImageError} from './jpeg';
// Loaded on first use: the native image library is unavailable on Cloudflare Workers and must not break unrelated routes.
const loadSharp=async()=>(await import('sharp')).default;
const key=async()=>{const secret=process.env.AUTH_SECRET||'';if(secret.length<32)throw new CreativeError('Publishing media authorization is unavailable.',503);return crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);};
const message=(job:string,index:number,expires:number)=>new TextEncoder().encode('studio-publish-v1:'+job+':'+index+':'+expires);
export async function publishingMediaUrl(job:string,index:number){const expires=Math.floor(Date.now()/1000)+1800,sig=Buffer.from(await crypto.subtle.sign('HMAC',await key(),message(job,index,expires))).toString('hex');return new URL('/api/studio/publishing/media?job='+job+'&index='+index+'&expires='+expires+'&sig='+sig,new URL(metaRedirectUri()).origin).href;}
export async function verifyPublishingMedia(job:string,index:number,expires:number,sig:string){if(!/^\d+$/.test(String(expires))||expires<Math.floor(Date.now()/1000)||expires>Math.floor(Date.now()/1000)+1800||!/^[a-f0-9]{64}$/.test(sig))return false;return crypto.subtle.verify('HMAC',await key(),Uint8Array.from(sig.match(/../g)!,v=>parseInt(v,16)),message(job,index,expires));}
export async function verifyPublishingVideo(content:string,graphic:CreativeVersion){
 const file=await env.BUCKET?.head(graphic.original);
 if(!file||file.customMetadata?.contentId!==content||file.size!==graphic.size)
  throw new CreativeError('Approved video unavailable.',404);
 if(file.httpMetadata?.contentType!=='video/mp4')throw new CreativeError('Upload an MP4 for auto-publishing.');
 return file.size;
}

export async function publishingVideo(content:string,graphic:CreativeVersion){
 const file=await env.BUCKET?.get(graphic.original);
 if(!file||file.customMetadata?.contentId!==content||file.httpMetadata?.contentType!=='video/mp4'||file.size!==graphic.size){
  await file?.body.cancel();
  throw new CreativeError('Approved MP4 unavailable.',404);
 }
 const bytes=await readBoundedStream(file.body,file.size);
 const digest=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
 if(digest!==graphic.digest||!uploadSignature(bytes,'video/mp4'))throw new CreativeError('Approved video integrity check failed.',409);
 return bytes;
}
const onWorkers=()=>typeof navigator!=='undefined'&&navigator.userAgent==='Cloudflare-Workers';
/** Where the JPEG that Meta receives is kept, beside the approved original. Bound to the original's digest. */
export const publishingCopyKey=(graphic:CreativeVersion)=>graphic.original+'-publish-v1.jpg';
async function cachedCopy(content:string,graphic:CreativeVersion){
 const file=await env.BUCKET?.get(publishingCopyKey(graphic));
 if(!file)return null;
 if(file.customMetadata?.contentId!==content||file.customMetadata?.digest!==graphic.digest||file.httpMetadata?.contentType!=='image/jpeg'){await file.body.cancel();return null;}
 return readBoundedStream(file.body,file.size);
}
async function convert(bytes:Uint8Array){
 // Workers cannot load the native library. Everywhere else sharp is kept, so a Node build produces the same file as before.
 if(!onWorkers()){
  try{return new Uint8Array(await (await loadSharp())(bytes,{limitInputPixels:32000000,animated:false,failOn:'warning'}).rotate().resize({width:1080,height:1350,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).toColourspace('srgb').jpeg({quality:92}).toBuffer());}
  catch(error){if(!(error instanceof Error&&/Cannot find module|Could not load|sharp/i.test(error.message)))throw error;}
 }
 try{return publishingJpegFrom(bytes);}
 catch(error){throw new CreativeError(error instanceof PublishingImageError?error.message:'This approved image could not be converted for publishing.',422);}
}
/**
 * The approved image as Meta receives it: an oriented sRGB JPEG inside 1080×1350. Made once from the verified original
 * and kept, so Meta's download is served immediately and the conversion never runs while Meta is waiting.
 */
export async function publishingJpeg(content:string,graphic:CreativeVersion){
 const cached=await cachedCopy(content,graphic);if(cached)return cached;
 const file=await env.BUCKET?.get(graphic.original);if(!file||file.customMetadata?.contentId!==content){await file?.body.cancel();throw new CreativeError('Approved image unavailable.',404);}
 const bytes=await readBoundedStream(file.body,file.size),digest=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');if(digest!==graphic.digest)throw new CreativeError('Approved image integrity check failed.',409);
 const jpeg=await convert(bytes);
 if(imageFormat(jpeg)!=='jpeg'||jpeg.length>8_000_000)throw new CreativeError('The converted publishing image is not a valid JPEG under 8 MB.',422);
 try{if(env.BUCKET&&!await env.BUCKET.head(publishingCopyKey(graphic)))await env.BUCKET.put(publishingCopyKey(graphic),jpeg,{httpMetadata:{contentType:'image/jpeg'},customMetadata:{contentId:content,digest:graphic.digest,source:graphic.original}});}catch{}
 return jpeg;
}
/** Whether the JPEG Meta will receive is already made for this approved image. */
export async function publishingCopyReady(content:string,graphic:CreativeVersion){
 const head=await env.BUCKET?.head(publishingCopyKey(graphic));
 return !!head&&head.customMetadata?.contentId===content&&head.customMetadata?.digest===graphic.digest&&head.httpMetadata?.contentType==='image/jpeg'&&head.size>0;
}