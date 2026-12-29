import {studioAssetAccess,CreativeError} from '@/lib/studio/creative-access';
import {loadCreative,saveCreative} from '@/lib/studio/creative-store';
import {prepareCreativeMedia} from '@/lib/studio/creative-images';
import {directUploadsEnabled} from '@/lib/platform/direct-upload';
import type {CreativeCommand} from '@/lib/studio/creative-model';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
function failure(error:unknown){return Response.json({error:error instanceof CreativeError?error.message:'Could not save this review. Refresh to check whether your change was saved.'},{status:error instanceof CreativeError?error.status:502,headers});}
// A final approval (Approve & schedule) of the current exact media counts as media approval too; read-only.
const finalApproval=async(id:string,creative:Awaited<ReturnType<typeof loadCreative>>)=>{const {finalApprovalState}=await import('@/lib/studio/publishing/plan-service');return (await finalApprovalState(id,undefined,creative).catch(()=>null))?.media??null;};
export async function GET(request:Request){try{const id=new URL(request.url).searchParams.get('content')||'',access=await studioAssetAccess(id),creative=await loadCreative(id);return Response.json({...creative,finalApproval:await finalApproval(id,creative),writable:access.writable&&(access.rights?.media??true),canApprove:access.writable&&(access.rights?.creative??access.canApprove),uploadsEnabled:directUploadsEnabled()},{headers});}catch(error){return failure(error);}}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Open this review from Planner.'},{status:403,headers});
 try{
  if(Number(request.headers.get('content-length')||0)>12000)throw new CreativeError('Request too large.',413);
  const reader=request.body?.getReader();if(!reader)throw new CreativeError('Choose a review action.');
  const chunks:Uint8Array[]=[];let length=0;for(;;){const chunk=await reader.read();if(chunk.done)break;length+=chunk.value.length;if(length>12000){await reader.cancel();throw new CreativeError('Request too large.',413);}chunks.push(chunk.value);}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}const text=new TextDecoder().decode(bytes);
  const body=JSON.parse(text) as CreativeCommand&{content:string};
  const access=await studioAssetAccess(body.content,true);
  if(access.rights&&!access.rights.media&&['attach','remove','restore','reorder'].includes(body.action))throw new CreativeError('Media editing is not assigned.',403);
  if(body.action==='approve'&&!(access.rights?.creative??access.canApprove))throw new CreativeError('Artwork approval is not assigned.',403);
  // Reject a stale editor before doing expensive image processing.
  const before=await loadCreative(body.content);if(before.revision!==body.revision)throw new CreativeError('Someone updated this review. Refresh before saving.',409);
  if(body.action==='attach'&&body.destinationId){
   const {readPublishingDestination}=await import('@/lib/studio/destination-store');
   if(!await readPublishingDestination(body.content,body.destinationId))throw new CreativeError('Save the destination before uploading images.');
  }
  const version=body.action==='attach'?await prepareCreativeMedia(body.content,body.upload||'',access.user.email,!!body.destinationId):undefined;
  const saved=await saveCreative(body.content,body,access.user.email,access.rights?.creative??access.canApprove,version);
  // New artwork or a new media order invalidates a plan approval for the affected destination at once.
  const {evaluateContentPlans,hasPlans}=await import('@/lib/studio/publishing/plan-service');
  if(await hasPlans(body.content).catch(()=>false))await evaluateContentPlans(body.content,access.user.email).catch(()=>null);
  return Response.json({...saved,finalApproval:await finalApproval(body.content,saved),writable:access.writable&&(access.rights?.media??true),canApprove:access.writable&&(access.rights?.creative??access.canApprove),uploadsEnabled:directUploadsEnabled()},{headers});
 }catch(error){return failure(error);}
}
