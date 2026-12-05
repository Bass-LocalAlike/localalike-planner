import {getChatGPTUser} from '@/app/chatgpt-auth';
import {mayIssueSharing} from '@/lib/sharing/adapters';
import {sharingEngine,boundedSharingBody,sharingFailure,sharingHeaders} from '@/lib/sharing/server';
import {SharingError} from '@/lib/sharing/engine.mjs';
export async function POST(request:Request){try{
 const user=await getChatGPTUser();if(!user||!await mayIssueSharing(user.email))throw new SharingError(403);
 const body=await boundedSharingBody(request),engine=await sharingEngine();
 if(body.action==='create')return Response.json(await engine.create(user.email,body),{headers:sharingHeaders});
 if(body.action==='revoke'&&typeof body.id==='string')return Response.json(await engine.revoke(user.email,body.id),{headers:sharingHeaders});
 if(body.action==='inspect'&&typeof body.id==='string')return Response.json(await engine.inspect(user.email,body.id),{headers:sharingHeaders});
 if(body.action==='disable-collaborator'&&typeof body.email==='string')return Response.json(await engine.disableCollaborator(user.email,body.email),{headers:sharingHeaders});
 throw new SharingError(400);
 }catch(e){return sharingFailure(e);}}
