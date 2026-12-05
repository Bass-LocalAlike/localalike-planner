import 'server-only';
import {createHmac} from 'node:crypto';
import {cookies} from 'next/headers';
import {marketingDatabase} from '@/lib/marketing/database';
import {encryptValue,decryptValue} from '@/lib/secure-value';
import {sourceAdapters,mayIssueSharing,mayManageCollaborators} from './adapters';
import {createSharingEngine,SharingError} from './engine.mjs';
export const sharingHeaders={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; sandbox"};
export const guestCookie=process.env.NODE_ENV==='production'?'__Host-la-collaborator':'la-collaborator';
export async function sharingEngine(){
 if(process.env.EXTERNAL_COLLABORATION_ENABLED!=='true')throw new SharingError(503);
 const db=marketingDatabase(),rows=await db.unsafe("SELECT enabled FROM collaboration_runtime.control WHERE id='live'");if(rows[0]?.enabled!==true)throw new SharingError(503);
 return createSharingEngine({db,adapters:sourceAdapters(),canIssue:mayIssueSharing,canManageIdentities:mayManageCollaborators,encrypt:encryptValue,decrypt:decryptValue});
}
export async function guestSession(){return (await cookies()).get(guestCookie)?.value;}
export function networkKey(request:Request){
 const secret=process.env.AUTH_SECRET;if(!secret||secret.length<32)throw new SharingError(503);
 // On Vercel the platform replaces x-vercel-forwarded-for. Never trust client
 // supplied arbitrary x-forwarded-for lists; other runtimes share a global bucket.
 const ip=process.env.VERCEL==='1'?request.headers.get('x-vercel-forwarded-for')||'unknown':'global';
 return createHmac('sha256',secret).update('external-rate:'+ip).digest('hex');
}
export async function boundedSharingBody(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new SharingError(403);
 const reader=request.body?.getReader();if(!reader)throw new SharingError(400);let size=0;const chunks:Uint8Array[]=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>64000){await reader.cancel();throw new SharingError(413);}chunks.push(value);}const bytes=Buffer.concat(chunks);try{return JSON.parse(bytes.toString('utf8')) as Record<string,unknown>;}catch{throw new SharingError(400);}
}
export function sharingFailure(error:unknown){return Response.json({error:error instanceof SharingError?error.message:'Collaboration is temporarily unavailable.'},{status:error instanceof SharingError?error.status:503,headers:sharingHeaders});}
