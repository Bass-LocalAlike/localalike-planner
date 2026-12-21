import {shown} from '@/lib/shown-error';
import {directUploadsEnabled,reserveUpload,completeUpload} from '@/lib/platform/direct-upload';
const headers={'Cache-Control':'private, no-store'};
export async function GET(){return Response.json({enabled:directUploadsEnabled()},{headers});}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Open from Planner.'},{status:403,headers});
 if(Number(request.headers.get('content-length')||0)>8192)return new Response('Too large',{status:413});
 try{const text=await request.text();if(text.length>8192)throw Error('Request too large.');const body=JSON.parse(text) as Record<string,unknown>;const result=body.action==='complete'?await completeUpload(body.id,body.token):await reserveUpload(body);if('url' in result)result.url=new URL(String(result.url),request.url).href;return Response.json(result,{headers});}
 catch(e){return Response.json({error:e instanceof Error?shown(e):'Upload failed.'},{status:400,headers});}
}
