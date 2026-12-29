import 'server-only';
import {createHmac,createHash} from 'node:crypto';
import {env} from 'cloudflare:workers';
import {directProjects,getRole,pageAccess} from '@/lib/access';
import {readBoundedStream} from '@/lib/platform/upload-policy';
import {cookies} from 'next/headers';
import {marketingDatabase} from '@/lib/marketing/database';
import {encryptValue,decryptValue} from '@/lib/secure-value';
import {sourceAdapters,mayIssueSharing,mayManageCollaborators} from './adapters';
import {createSharingEngine,SharingError} from './engine.mjs';
import {visitorNetwork} from '@/lib/network-address';
import {noteGuest} from '@/lib/audit/note';
export const sharingHeaders={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; sandbox"};
export const guestCookie=process.env.NODE_ENV==='production'?'__Host-la-collaborator':'la-collaborator';
export async function sharingEngine(){
 if(process.env.EXTERNAL_COLLABORATION_ENABLED!=='true'){console.error('sharing-service-disabled',{gate:'environment'});throw new SharingError(503);}
 const db=marketingDatabase(),rows=await db.unsafe("SELECT enabled FROM collaboration_runtime.control WHERE id='live'");if(rows[0]?.enabled!==true){console.error('sharing-service-disabled',{gate:'database'});throw new SharingError(503);}
 const adapters=sourceAdapters();
 return createSharingEngine({identified:noteGuest,restrictedProjects:directProjects,db,adapters,canIssue:mayIssueSharing,canManageIdentities:mayManageCollaborators,encrypt:encryptValue,decrypt:decryptValue,canReceive:async(actor:string,item:{record_type:string;record_id:string},tx:unknown)=>!!await getRole(actor)&&(await pageAccess(actor,'workspace.tasks')).view&&!!await adapters.get(item.record_type)?.canRead?.(actor,item.record_id,tx as never),storeFile:async(key:string,bytes:Uint8Array,contentType:string)=>{if(!env.BUCKET)throw new SharingError(503);const digest=createHash('sha256').update(bytes).digest('hex'),prior=await env.BUCKET.head(key);if(prior){if(prior.size===bytes.length&&prior.customMetadata?.externalReviewDigest===digest)return;throw new SharingError(409);}await env.BUCKET.put(key,bytes,{httpMetadata:{contentType},customMetadata:{externalReviewDigest:digest}});},readFile:async(key:string)=>{if(!key.startsWith('external-review/')||!env.BUCKET)return null;const object=await env.BUCKET.get(key);return object?readBoundedStream(object.body,object.size):null;}});
}
export async function guestSession(){return (await cookies()).get(guestCookie)?.value;}
export function networkKey(request:Request){
 const secret=process.env.AUTH_SECRET;if(!secret||secret.length<32)throw new SharingError(503);
 // On Vercel the platform replaces x-vercel-forwarded-for. Never trust client
 // supplied arbitrary x-forwarded-for lists; other runtimes share a global bucket.
 const ip=process.env.VERCEL==='1'?request.headers.get('x-vercel-forwarded-for')||'unknown':request.headers.get('cf-connecting-ip')||'global'; // Cloudflare sets cf-connecting-ip itself
 return createHmac('sha256',secret).update('external-rate:'+visitorNetwork(ip)).digest('hex');
}
export async function boundedSharingBody(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new SharingError(403);
 const reader=request.body?.getReader();if(!reader)throw new SharingError(400);let size=0;const chunks:Uint8Array[]=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>64000){await reader.cancel();throw new SharingError(413);}chunks.push(value);}const bytes=Buffer.concat(chunks);try{const value:unknown=JSON.parse(bytes.toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw new SharingError(400);return value as Record<string,unknown>;}catch{throw new SharingError(400);}
}
export function sharingFailure(error:unknown){if(!(error instanceof SharingError)){const failure=error as {code?:unknown;name?:unknown};console.error('sharing-service-failure',{code:typeof failure?.code==='string'?failure.code:'unknown',name:typeof failure?.name==='string'?failure.name:'unknown'});}return Response.json({error:error instanceof SharingError?error.message:'Collaboration is temporarily unavailable.'},{status:error instanceof SharingError?error.status:503,headers:sharingHeaders});}
