import {callUGC} from './server';
import {callStudio} from '@/lib/studio/server';
import type {IntegrationIndex} from './integration';
type Ticket={payload:{request:Record<string,unknown>;expires:number};signature:string};
const checked=new Map<string,number>();
/** A signed nonexistent-ID request fails before receipt creation or any sheet write. */
export async function verifyRelationshipBackend(email:string,index:IntegrationIndex){
 delete index.relationshipIssue;
 if(!index.capabilities.creatorLinks){index.relationshipIssue='UGC Marketing and content edit access, with an editable Creator IDs field, are required.';return false;}
 if((checked.get(email)||0)>Date.now())return true;
 const d=index.deliverables.find(d=>d.quantity===1&&d.creatorId&&d.collaborationId);if(!d){index.relationshipIssue='A single-quantity deliverable is needed to verify the connection.';return false;}
 const contentId='__ugc_probe_'+crypto.randomUUID();if(index.content.some(c=>c.id===contentId))return false;
 let stage='UGC';
 try{
  const ticket=await callUGC<Ticket>({action:'createRelationshipTicket',requestId:crypto.randomUUID(),intent:'link',contentId,deliverableId:d.id,expectedCreatorIds:'',expectedContentDeliverable:'',expectedDeliverableContent:d.contentId},email);
  if(ticket.payload?.request?.actor!==email)throw Error('Relationship actor mismatch.');
  stage='Planner';
  await callStudio({action:'v4.relationship',ticket},1);
  index.relationshipIssue='The Planner verification request returned an unexpected success. Linking remains disabled.';return false;
 }catch(e){
  if(e instanceof Error&&e.message==='Record ID missing or duplicated: '+contentId){checked.set(email,Date.now()+60000);return true;}
  const message=e instanceof Error?e.message:'';
  // Only fixed explanations reach the UI; never forward backend records or credentials.
  index.relationshipIssue=message==='Relationship signing is not configured.'?stage+' signing is missing or shorter than the required 32 characters.':message==='Relationship authorization expired or invalid.'?'Planner rejected the UGC signature. The two projects must use the exact same signing value.':message==='Relationship actor mismatch.'?'UGC returned a different staff identity for the signed request.':message==='laLock_ is not defined'?'Planner is missing its shared writer lock helper.':stage+' connection verification failed. Check its deployed handler and existing authorization.';
  return false;
 }
}
export function validateRelationshipRequest(index:IntegrationIndex,body:Record<string,unknown>){
 if(!index.capabilities.creatorLinks)throw Error('UGC Marketing and content edit permissions are required.');
 for(const k of ['requestId','intent','contentId','deliverableId','expectedCreatorIds','expectedContentDeliverable','expectedDeliverableContent'])if(typeof body[k]!=='string')throw Error('Complete relationship request and original values are required.');
 if(!/^[A-Za-z0-9_-]{16,100}$/.test(String(body.requestId))||!['link','unlink'].includes(String(body.intent)))throw Error('Invalid relationship request.');
 const content=index.content.find(c=>c.id===body.contentId),d=index.deliverables.find(d=>d.id===body.deliverableId);
 if(!content||!d||!index.collaborations.some(c=>c.id===d.collaborationId))throw Error('The content or deliverable is unavailable for your account.');
 if(d.quantity!==1)throw Error('Review the quantity split before linking.');
 if(!index.creators.some(c=>c.id===d.creatorId))throw Error('The deliverable creator is unavailable.');
 const collaboration=index.collaborations.find(c=>c.id===d.collaborationId)!;
 if(collaboration.projectId&&content.projectId!==collaboration.projectId)throw Error('Content and collaboration must belong to the same project.');
 if(content.projectId&&!index.projects.some(p=>p.id===content.projectId))throw Error('Project access is required.');
 // Current values can be half-written after a timeout; the coordinator owns original-value checks.
 return Object.fromEntries(['requestId','intent','contentId','deliverableId','expectedCreatorIds','expectedContentDeliverable','expectedDeliverableContent'].map(k=>[k,body[k]]));
}
export async function writeRelationship(email:string,index:IntegrationIndex,body:Record<string,unknown>){
 const request=validateRelationshipRequest(index,body);
 if(!await verifyRelationshipBackend(email,index))throw Error('The deployed relationship backends could not be verified. No relationship was sent.');
 const ticket=await callUGC<Ticket>({action:'createRelationshipTicket',...request},email);
 const result=await callStudio({action:'v4.relationship',ticket},1) as {ok:boolean;state?:string;requestId?:string};
 if(result.state!=='complete'||result.requestId!==body.requestId)throw Error('Relationship not confirmed. Retry this same request from Notifications.');
 return {ok:true,id:body.contentId,requestId:body.requestId,state:'complete'};
}
