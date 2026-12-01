import {CreativeError} from '@/lib/studio/creative-access';
import {getPublishingJob} from '@/lib/studio/publishing/database';
import {publishingJpeg,verifyPublishingMedia} from '@/lib/studio/publishing/media';
import {publishingAccess} from '@/lib/studio/publishing/service';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'};
export async function GET(request:Request){try{
 const params=new URL(request.url).searchParams,id=params.get('job')||'',index=Number(params.get('index'));
 if(!Number.isInteger(index)||index<0||index>=20)return new Response('Not found',{status:404,headers});
 const signed=params.has('sig');if(signed&&!await verifyPublishingMedia(id,index,Number(params.get('expires')),params.get('sig')||''))return new Response('Not found',{status:404,headers});
 const job=await getPublishingJob(id);if(!job)return new Response('Not found',{status:404,headers});
 if(signed){if(!['preparing','processing','publishing','checking','uncertain'].includes(job.status))return new Response('Not found',{status:404,headers});}
 else await publishingAccess(job.contentId);
 const graphic=job.payload.graphics[index];if(!graphic)return new Response('Not found',{status:404,headers});
 const bytes=await publishingJpeg(job.contentId,graphic);return new Response(new Uint8Array(bytes),{headers:{...headers,'Content-Type':'image/jpeg','Content-Length':String(bytes.length)}});
 }catch(error){return new Response(error instanceof CreativeError?error.message:'Image unavailable',{status:error instanceof CreativeError?error.status:404,headers});}}
