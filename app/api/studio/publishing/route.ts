import {CreativeError} from '@/lib/studio/creative-access';
import {advancePublishingJob,preparePublishing,publishingOverview} from '@/lib/studio/publishing/service';
import type {PublishingDraft,PublishingJob} from '@/lib/studio/publishing/model';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const publicJob=(job:PublishingJob)=>{const {lease,leaseUntil,...safe}=job;void lease;void leaseUntil;return safe;};
const failure=(error:unknown)=>Response.json({error:error instanceof CreativeError?error.message:'Publishing could not continue. Refresh to check the saved receipt before retrying.'},{status:error instanceof CreativeError?error.status:502,headers});
export async function GET(request:Request){try{
 const params=new URL(request.url).searchParams;
 if(params.has('auditPage'))return Response.json({rows:await (await import('@/lib/studio/publishing/audit')).publishingAudit(params.get('content')||'',params.get('auditPage')||'')},{headers});
 const overview=await publishingOverview(new URL(request.url).searchParams.get('content')||'');return Response.json({...overview,jobs:overview.jobs.map(publicJob)},{headers});}catch(error){return failure(error);}}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Open publishing from Planner.'},{status:403,headers});
 try{
  if(Number(request.headers.get('content-length')||0)>60000)throw new CreativeError('Request too large.',413);
  const reader=request.body?.getReader();if(!reader)throw new CreativeError('Choose a publishing action.');const chunks:Uint8Array[]=[];let size=0;
  for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;if(size>60000){await reader.cancel();throw new CreativeError('Request too large.',413);}chunks.push(chunk.value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  const body=JSON.parse(new TextDecoder().decode(bytes)) as {content:string;action:string;revision:number;drafts:PublishingDraft[];id:string;url?:string;versionId?:string;replace?:{id:string;revision:number};scheduledAt?:number};
  let video=false;
  if(body.action==='prepare'){
   if(body.scheduledAt!==undefined&&!body.versionId)throw new CreativeError('Approve a destination before scheduling.');
   if(body.versionId){
    const {destinationOverview}=await import('@/lib/studio/destination-store');
    const {directDestination,videoFormat}=await import('@/lib/studio/destinations');
    const overview=await destinationOverview(body.content);
    const version=overview.versions.find(item=>item.id===body.versionId);
    if(!version||!directDestination(version)||body.revision!==overview.creative.revision||version.approvedRevision!==overview.creative.revision)
     throw new CreativeError('Approve the current destination version before publishing.',409);
    if(version.liveUrl)throw new CreativeError('This destination already has a live post link.',409);
    video=videoFormat(version.format);
    body.drafts=[{pageId:version.pageId,platform:version.channel==='Facebook'?'facebook':'instagram',caption:version.caption,assets:version.assets}];
   }
   let jobs;try{jobs=await preparePublishing(body.content,body.revision,body.drafts,body.versionId?{destinationId:body.versionId,scheduledAt:body.scheduledAt,replace:body.replace,video}:undefined);}catch(error){if(error instanceof Error&&error.name==='Error'&&/caption|image|video|ratio|connected|export|carousel/i.test(error.message))throw new CreativeError(error.message);throw error;}const approver=jobs[0]?.payload?.approvedBy;if(approver)await (await import('@/lib/approvals/engine')).satisfyPublishingApprovals(body.content,approver,body.versionId).catch(()=>null);return Response.json({jobs:jobs.map(publicJob)},{headers});}
  if(!['advance','retry','cancel','reconcile','saveLink'].includes(body.action))throw new CreativeError('Unknown publishing action.');
  return Response.json({job:publicJob(await advancePublishingJob(body.content,body.id,body.action as 'advance'|'retry'|'cancel'|'reconcile'|'saveLink',body.url))},{headers});
 }catch(error){return failure(error);}
}
