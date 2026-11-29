import {handleUpload,type HandleUploadBody} from '@vercel/blob/client';
import {permittedReservation,directUploadsEnabled} from '@/lib/platform/direct-upload';
export async function POST(request:Request){
 if(!directUploadsEnabled())return new Response('Unavailable',{status:503});
 if(request.headers.get('origin')!==new URL(request.url).origin)return new Response('Forbidden',{status:403});
 try{
  const body=await request.json() as HandleUploadBody;
  // Completion is authenticated separately by the client; no unsigned webhook.
  if(body.type!=='blob.generate-client-token')return new Response('Unsupported',{status:400});
  const result=await handleUpload({request,body,onBeforeGenerateToken:async(path,payload)=>{
   const input=JSON.parse(payload||'{}'),row=await permittedReservation(input.id,input.token);
   if(row.completed||path!==row.object_key)throw Error('Invalid upload destination.');
   return {allowedContentTypes:[row.content_type],maximumSizeInBytes:row.size,validUntil:row.expires_at,addRandomSuffix:false,allowOverwrite:false};
  }});
  return Response.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'Upload authorization denied.'},{status:403});}
}
