import {cookies} from 'next/headers';
import {sharingEngine,boundedSharingBody,sharingFailure,sharingHeaders,guestSession,guestCookie,networkKey} from '@/lib/sharing/server';
import {SharingError} from '@/lib/sharing/engine.mjs';
// No employee account/navigation APIs are used by this endpoint. Tokens are kept
// out of URLs/referrers; identity is an opaque HttpOnly cookie, never request email.
// Every action below that reads `body.token` is named here. The token is checked for its shape before anything
// else is done: without one, a review action would otherwise be handled as if a member of staff had sent it.
const TOKEN_ACTIONS=new Set(['verify-request','read','reviews','review-decision','review-messages','review-message','review-file','interact','thread','file']);
const linkToken=(value:unknown)=>typeof value==='string'&&/^(?:[a-f0-9]{64}|id:[a-f0-9-]{36})$/.test(value);
export async function POST(request:Request){try{
 const body=await boundedSharingBody(request);
 if(TOKEN_ACTIONS.has(String(body.action))&&!linkToken(body.token))return Response.json({error:'This link is incomplete or not valid. Open it again from the message you were sent.'},{status:400,headers:sharingHeaders});
 const engine=await sharingEngine(),network=networkKey(request),session=await guestSession();
 let result:unknown;
 if(body.action==='google-session'){
  const {auth}=await import('@/lib/auth/google');const signed=await auth();const identity=signed?.user as {email?:string;verifiedForExternal?:boolean}|undefined;
  if(!identity?.email||identity.verifiedForExternal!==true)throw new SharingError(401);
  const verified=await engine.verifyIdentity(identity.email,network);(await cookies()).set(guestCookie,verified.session,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:8*3600});result={verified:true};
 }
 else if(body.action==='verify-request')result=await engine.requestVerification(body.token,body.email,network);
 else if(body.action==='verify'){const verified=await engine.verify(body.challenge,body.code,network);(await cookies()).set(guestCookie,verified.session,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:8*3600});result={verified:true,expiresAt:verified.expiresAt};}
 else if(body.action==='logout'){await engine.logout(session);(await cookies()).delete(guestCookie);result={signedOut:true};}
 else if(body.action==='list')result=await engine.list(session,network);
 else if(body.action==='read')result=await engine.read(body.token,session,network,body.page as {offset?:number;revision?:number}|undefined);
 else if(body.action==='open')result=await engine.openById(body.id,session,network);
 else if(body.action==='reviews')result=await engine.guestReviews(body.token,session,network,body.item);
 else if(body.action==='review-decision')result=await engine.reviewDecide(body.token,session,network,body);
 else if(body.action==='review-messages')result=await engine.reviewMessages(null,body,body.token,session,network);
 else if(body.action==='review-message')result=await engine.reviewMessage(null,body,body.token,session,network);
 else if(body.action==='review-file'){const file=await engine.reviewFile(null,body,body.token,session,network);return new Response(new Uint8Array(file.bytes),{headers:{...sharingHeaders,'Content-Type':file.contentType,'Content-Disposition':'attachment; filename="review-reference"'}});}
 else if(body.action==='interact')result=await engine.interact(body.token,session,network,body);
 else if(body.action==='thread')result=await engine.thread(body.token,session,network,body.item);
 else if(body.action==='file'){const file=await engine.file(body.token,session,network,body.item,body.file);return new Response(new Uint8Array(file.bytes),{headers:{...sharingHeaders,'Content-Type':file.contentType,'Content-Disposition':'attachment; filename="shared-file"'}});}
 else throw new SharingError(400);
 return Response.json(result,{headers:sharingHeaders});
 }catch(e){return sharingFailure(e);}}
