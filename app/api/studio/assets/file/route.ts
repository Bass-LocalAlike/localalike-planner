import {env} from 'cloudflare:workers';
import {studioAssetAccess,CreativeError} from '@/lib/studio/creative-access';
import {loadCreative} from '@/lib/studio/creative-store';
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
  if(file.customMetadata?.contentId!==id||!['image/jpeg','image/png','image/webp'].includes(file.httpMetadata?.contentType||'')){await file.body.cancel();return new Response('Access denied',{status:403,headers});}
  return new Response(file.body,{headers:{...headers,'Content-Type':file.httpMetadata!.contentType!,'Content-Length':String(file.size),'Content-Disposition':'inline'}});
 }catch(error){return new Response(error instanceof CreativeError?error.message:'Image unavailable',{status:error instanceof CreativeError?error.status:502,headers});}
}
