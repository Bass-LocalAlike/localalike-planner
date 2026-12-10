import {getChatGPTUser} from '@/app/chatgpt-auth';
import {mayIssueSharing} from '@/lib/sharing/adapters';
import {sharingEngine,boundedSharingBody,sharingFailure,sharingHeaders} from '@/lib/sharing/server';
import {SharingError} from '@/lib/sharing/engine.mjs';
import {legacyLinks,manageLegacy} from '@/lib/sharing/legacy';
import type {ShareReference} from '@/lib/sharing/presentation';
export async function POST(request:Request){try{
 const user=await getChatGPTUser();if(!user||!await mayIssueSharing(user.email))throw new SharingError(403);
 const body=await boundedSharingBody(request),engine=await sharingEngine();
 if(body.action==='create-begin')return Response.json(await engine.beginCreate(user.email,body),{headers:sharingHeaders});
 if(body.action==='create-batch')return Response.json(await engine.appendCreate(user.email,body),{headers:sharingHeaders});
 if(body.action==='create-finish')return Response.json(await engine.finishCreate(user.email,body.id),{headers:sharingHeaders});
 if(body.action==='describe'){const context=await engine.describe(user.email,body.records);let legacy:Awaited<ReturnType<typeof legacyLinks>>=[];let legacyWarning=false;try{legacy=await legacyLinks(user.email,body.records as ShareReference[]);}catch{legacyWarning=true;}return Response.json({...context,legacy,legacyWarning},{headers:sharingHeaders});}
 if(body.action==='legacy-copy'||body.action==='legacy-revoke'){await engine.describe(user.email,[body.record]);const action=body.action==='legacy-copy'?'copy':'revoke';const result=await manageLegacy(user.email,body.record as ShareReference,String(body.id),action);await engine.recordLegacyAction(user.email,body.record,action);return Response.json(result,{headers:sharingHeaders});}
 if(body.action==='preview')return Response.json(await engine.preview(user.email,body),{headers:sharingHeaders});
 if(body.action==='preview-file'){const file=await engine.previewFile(user.email,body,body.record,body.file);return new Response(new Uint8Array(file.bytes),{headers:{...sharingHeaders,'Content-Type':file.contentType,'Content-Disposition':'attachment; filename="shared-file"'}});}
 if(body.action==='amend'&&typeof body.id==='string')return Response.json(await engine.amend(user.email,body.id,body),{headers:sharingHeaders});
 if(body.action==='copy-link'&&typeof body.id==='string')return Response.json(await engine.copyLink(user.email,body.id),{headers:sharingHeaders});
 if(body.action==='revoke-record')return Response.json(await engine.revokeRecord(user.email,body.record),{headers:sharingHeaders});
 if(body.action==='create')return Response.json(await engine.create(user.email,body),{headers:sharingHeaders});
 if(body.action==='revoke'&&typeof body.id==='string')return Response.json(await engine.revoke(user.email,body.id),{headers:sharingHeaders});
 if(body.action==='inspect'&&typeof body.id==='string')return Response.json(await engine.inspect(user.email,body.id),{headers:sharingHeaders});
 if(body.action==='disable-collaborator'&&typeof body.email==='string')return Response.json(await engine.disableCollaborator(user.email,body.email),{headers:sharingHeaders});
 throw new SharingError(400);
 }catch(e){return sharingFailure(e);}}
