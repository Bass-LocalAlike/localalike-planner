import {CreativeError} from '@/lib/studio/creative-access';
import {getPublishingJob} from '@/lib/studio/publishing/database';
import {publishingJpeg,publishingVideo,verifyPublishingMedia,verifyPublishingVideo} from '@/lib/studio/publishing/media';
import {publishingAccess} from '@/lib/studio/publishing/service';
import {getChatGPTUser} from '@/app/chatgpt-auth';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'};
async function serve(request:Request){try{
 const params=new URL(request.url).searchParams,id=params.get('job')||'',index=Number(params.get('index'));
 if(!Number.isInteger(index)||index<0||index>=20)return new Response('Not found',{status:404,headers});
 const signed=params.has('sig');if(signed&&!await verifyPublishingMedia(id,index,Number(params.get('expires')),params.get('sig')||''))return new Response('Not found',{status:404,headers});
 // Without a signed link, ask who is calling before saying whether the job exists.
 if(!signed&&!await getChatGPTUser())return new Response('Sign in required.',{status:401,headers});
 const job=await getPublishingJob(id);if(!job)return new Response('Not found',{status:404,headers});
 if(signed){if(!['preparing','processing','publishing','checking','uncertain'].includes(job.status))return new Response('Not found',{status:404,headers});}
 else await publishingAccess(job.contentId);
 const graphic=job.payload.graphics[index];if(!graphic)return new Response('Not found',{status:404,headers});
 if(job.payload.video){
  const size=await verifyPublishingVideo(job.contentId,graphic);
  const mediaHeaders={...headers,'Content-Type':'video/mp4','Content-Length':String(size),'Accept-Ranges':'bytes'};
  if(request.method==='HEAD')return new Response(null,{headers:mediaHeaders});
  const requested=request.headers.get('Range');
  const range=requested&&/^bytes=(\d*)-(\d*)$/.exec(requested);
  const start=range?(range[1]?Number(range[1]):Math.max(0,size-Number(range[2]))):0;
  const end=range&&range[1]&&range[2]?Math.min(size-1,Number(range[2])):size-1;
  if(requested&&(!range||(!range[1]&&!range[2])||!Number.isSafeInteger(start)||start>=size||end<start))
   return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+size}});
  const bytes=new Uint8Array(await publishingVideo(job.contentId,graphic));
  return range?new Response(bytes.subarray(start,end+1),{status:206,headers:{...mediaHeaders,'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':String(end-start+1)}}):new Response(bytes,{headers:mediaHeaders});
 }
 const bytes=await publishingJpeg(job.contentId,graphic);return new Response(request.method==='HEAD'?null:new Uint8Array(bytes),{headers:{...headers,'Content-Type':'image/jpeg','Content-Length':String(bytes.length)}});
 }catch(error){return new Response(error instanceof CreativeError?error.message:'Media unavailable',{status:error instanceof CreativeError?error.status:404,headers});}}

export const GET=serve;
export const HEAD=serve;
