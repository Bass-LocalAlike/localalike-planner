import 'server-only';
import {env} from 'cloudflare:workers';
import {readBoundedStream,uploadSignature} from '@/lib/platform/upload-policy';
import {metaRedirectUri} from '@/lib/meta/redirect-uri';
import type {CreativeVersion} from '../creative-model';
import {CreativeError} from '../creative-access';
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
export async function publishingJpeg(content:string,graphic:CreativeVersion){
 const file=await env.BUCKET?.get(graphic.original);if(!file||file.customMetadata?.contentId!==content){await file?.body.cancel();throw new CreativeError('Approved image unavailable.',404);}
 const bytes=await readBoundedStream(file.body,file.size),digest=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');if(digest!==graphic.digest)throw new CreativeError('Approved image integrity check failed.',409);
 return (await loadSharp())(bytes,{limitInputPixels:32000000,animated:false,failOn:'warning'}).rotate().resize({width:1080,height:1350,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).toColourspace('srgb').jpeg({quality:92}).toBuffer();
}
