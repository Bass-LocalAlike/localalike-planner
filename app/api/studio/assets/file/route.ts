import {env} from 'cloudflare:workers';
import {studioAssetAccess,CreativeError} from '@/lib/studio/creative-access';
import {loadCreative} from '@/lib/studio/creative-store';

function byteRange(header:string,size:number){
 const match=/^bytes=(\d*)-(\d*)$/.exec(header);
 if(!match||(!match[1]&&!match[2]))return;
 const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
 const end=match[1]&&match[2]?Math.min(Number(match[2]),size-1):size-1;
 if(Number.isSafeInteger(start)&&start<size&&end>=start)return {start,end};
}

function rangeBody(body:ReadableStream<Uint8Array>,start:number,end:number){
 const reader=body.getReader();
 let offset=0;
 return new ReadableStream<Uint8Array>({
  async pull(controller){
   for(;;){
    const {value,done}=await reader.read();
    if(done){controller.error(new Error('Media stream ended early.'));return;}
    const next=offset+value.length;
    if(next>start)controller.enqueue(value.subarray(Math.max(0,start-offset),Math.min(value.length,end+1-offset)));
    offset=next;
    if(offset>end){controller.close();await reader.cancel();return;}
    if(next>start)return;
   }
  },
  cancel(reason){return reader.cancel(reason);},
 });
}

export async function GET(request:Request){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
 try{
  const params=new URL(request.url).searchParams,id=params.get('content')||'',key=params.get('key')||'';
  if(!key.startsWith('studio-assets/'+encodeURIComponent(id)+'/'))return new Response('Not found',{status:404,headers});
  await studioAssetAccess(id);
  const snapshot=await loadCreative(id);
  if(![...snapshot.state.assets,...(snapshot.state.archived||[])].some(asset=>asset.versions.some(v=>[v.original,v.preview,v.thumbnail].includes(key))))return new Response('Not found',{status:404,headers});
  if(!env.BUCKET)return new Response('Storage unavailable',{status:503,headers});
  const file=await env.BUCKET.get(key);if(!file)return new Response('Not found',{status:404,headers});
  if(file.customMetadata?.contentId!==id||!['image/jpeg','image/png','image/webp','video/mp4','video/webm'].includes(file.httpMetadata?.contentType||'')){await file.body.cancel();return new Response('Access denied',{status:403,headers});}
  const type=file.httpMetadata!.contentType!;
  const mediaHeaders={...headers,'Content-Type':type,'Content-Length':String(file.size),'Content-Disposition':'inline'};
  if(type.startsWith('video/')){
   const videoHeaders={...mediaHeaders,'Accept-Ranges':'bytes'};
   const requested=request.headers.get('Range');
   if(!requested)return new Response(file.body,{headers:videoHeaders});
   const range=byteRange(requested,file.size);
   if(!range){await file.body.cancel();return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+file.size}});}
   const {start,end}=range;
   return new Response(rangeBody(file.body,start,end),{status:206,headers:{...videoHeaders,'Content-Range':`bytes ${start}-${end}/${file.size}`,'Content-Length':String(end-start+1)}});
  }
  return new Response(file.body,{headers:mediaHeaders});
 }catch(error){return new Response(error instanceof CreativeError?error.message:'Media unavailable',{status:error instanceof CreativeError?error.status:502,headers});}
}
