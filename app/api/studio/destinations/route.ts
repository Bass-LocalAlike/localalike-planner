import {destinationOverview,saveDestinations} from '@/lib/studio/destination-store';
import {CreativeError} from '@/lib/studio/creative-access';

const headers = {'Cache-Control':'private, no-store'};
const failure = (error:unknown) => Response.json({error:error instanceof CreativeError ? error.message : 'Destinations are unavailable.'},{status:error instanceof CreativeError ? error.status : 502,headers});

export async function GET(request:Request) {
 try {
  const params=new URL(request.url).searchParams,content=params.get('content')||'';
  const overview=await destinationOverview(content);
  if(params.get('schedule')!=='1')return Response.json(overview,{headers});
  const {listPublishingJobs}=await import('@/lib/studio/publishing/database');
  const jobs=(await listPublishingJobs(content)).filter(j=>j.status!=='cancelled').map(j=>({
   platform:j.payload.platform,pageId:j.payload.pageId,status:j.status,scheduledAt:j.payload.scheduledAt,publishedAt:j.checkpoint.publishedAt
  }));
  return Response.json({versions:overview.versions,jobs},{headers});
 }
 catch(error) { return failure(error); }
}

export async function POST(request:Request) {
 if (request.headers.get('origin') !== new URL(request.url).origin) return Response.json({error:'Open destinations from Planner.'},{status:403,headers});
 try {
  const reader = request.body?.getReader();
  if (!reader) throw new CreativeError('Request missing.');
  const decoder = new TextDecoder();
  let size = 0, body = '';
  for (;;) {
   const {done,value} = await reader.read();
   if (done) break;
   size += value.byteLength;
   if (size > 2 * 1024 * 1024) { await reader.cancel(); throw new CreativeError('Request too large.',413); }
   body += decoder.decode(value,{stream:true});
  }
  const {content,revision,versions,approve,markPosted,expectedCreativeRevision} = JSON.parse(body + decoder.decode());
  const saved=await saveDestinations(content,revision,versions,approve,markPosted,expectedCreativeRevision);
  // Same evaluation as the publishing schedule: a content edit here can invalidate a plan approval or unqueue a post.
  const {evaluateContentPlans,hasPlans}=await import('@/lib/studio/publishing/plan-service');
  if(await hasPlans(content).catch(()=>false))await evaluateContentPlans(content,'destination edit').catch(()=>null);
  return Response.json(saved,{headers});
 } catch(error) { return failure(error); }
}
