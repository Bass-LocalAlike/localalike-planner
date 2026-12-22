import {env} from 'cloudflare:workers';
import {RequestError} from '@/lib/assignments/request-store';
import {listRequestFiles,requestFileAccess} from '@/lib/assignments/request-files';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
/** GET ?request=REQ-… lists attachments; GET ?key=work-request/… streams one. Both re-check request access. */
export async function GET(request:Request){
 const p=new URL(request.url).searchParams;
 try{
  if(p.has('request'))return Response.json({files:await listRequestFiles(p.get('request')||'')},{headers});
  const key=p.get('key')||'',parts=/^work-request\/(REQ-[A-Za-z0-9-]{8,80})\/([a-f0-9-]{36})$/.exec(key);if(!parts)throw new RequestError('Not found',404);
  await requestFileAccess(parts[1]);
  const saved=await env.DB?.prepare('SELECT 1 ok FROM portable_uploads WHERE object_key=? AND kind=? AND record_id=? AND completed=1').bind(key,'request',parts[1]).first();if(!saved||!env.BUCKET)throw new RequestError('Not found',404);
  const file=await env.BUCKET.get(key);if(!file)throw new RequestError('Not found',404);
  if(file.customMetadata?.requestId!==parts[1]){await file.body.cancel();throw new RequestError('Access denied',403);}
  const name=(file.customMetadata?.name||'file').replace(/[^\w .-]/g,'_').slice(0,120);
  return new Response(file.body,{headers:{...headers,'Content-Type':file.httpMetadata?.contentType||'application/octet-stream','Content-Disposition':(String(file.httpMetadata?.contentType).startsWith('image/')||file.httpMetadata?.contentType==='application/pdf'?'inline':'attachment')+'; filename="'+name+'"'}});
 }catch(e){return Response.json({error:e instanceof RequestError?e.message:'File unavailable.'},{status:e instanceof RequestError?e.status:404,headers});}
}
