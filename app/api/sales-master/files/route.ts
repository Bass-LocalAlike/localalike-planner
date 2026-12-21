import {shown} from '@/lib/shown-error';
import {env} from 'cloudflare:workers';import {getChatGPTUser} from '@/app/chatgpt-auth';import {getRole,pageAccess} from '@/lib/access';import {callMaster} from '@/lib/sales-master/server';import {NextResponse} from 'next/server';
import {legacyFileRedirect} from '@/lib/platform/legacy-files';
async function allowed(module:string,itineraryId:string,write=false){const user=await getChatGPTUser();if(!user)return null;const key=module==='operationsItinerary'?'project.operation':'sales.itinerary',p=await pageAccess(user.email,key);if(write?!p.edit:!p.view)return null;const r=await callMaster({action:'read',module,sheets:['ITINERARY BOARD','SALES PIPELINE','STATUS EVENTS'],actor:user.email,role:await getRole(user.email)});return r.tables?.['ITINERARY BOARD']?.rows?.some(r=>r.id===itineraryId)?user:null;}
export async function POST(request:Request){try{if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Open from Planner'},{status:403});const form=await request.formData(),id=String(form.get('itineraryId')||''),module=String(form.get('module')||'');if(module!=='operationsItinerary'||!await allowed(module,id,true))return NextResponse.json({error:'Upload is limited to the assigned Operations owner'},{status:403});const file=form.get('file');if(!(file instanceof File)||file.size>20*1024*1024||!file.size||!/^application\/(pdf|vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation))$|^image\/(jpeg|png)$/.test(file.type))return NextResponse.json({error:'Upload a PDF, Office document, PNG or JPEG up to 20 MB'},{status:400});if(!env.BUCKET)throw new Error('Document storage unavailable');const key='sales-itinerary/'+encodeURIComponent(id)+'/'+crypto.randomUUID();await env.BUCKET.put(key,await file.arrayBuffer(),{httpMetadata:{contentType:file.type},customMetadata:{itineraryId:id,name:file.name,owner:(await getChatGPTUser())!.email}});return NextResponse.json({url:new URL('/api/sales-master/files?key='+encodeURIComponent(key),request.url).toString()});}catch(e){return NextResponse.json({error:e instanceof Error?shown(e):'Upload failed'},{status:502})}}
export async function GET(request:Request){
 let phase='authorization';
 try{
  const key=new URL(request.url).searchParams.get('key')||'';
  if(!/^sales-itinerary\/[A-Za-z0-9%_-]+\/[a-f0-9-]+$/.test(key))return new Response('Not found',{status:404});
  const id=decodeURIComponent(key.split('/')[1]);
  // Finish asynchronous identity and record checks before opening the Blob stream.
  // Holding that stream across the spreadsheet request can disturb its body.
  if(!await allowed('operationsItinerary',id)&&!await allowed('salesItinerary',id))return new Response('Access denied',{status:403});
  phase='storage';
  if(!env.BUCKET)return new Response('Not found',{status:404});
  const file=await env.BUCKET.get(key);
  if(!file)return legacyFileRedirect(request)||new Response('Not found',{status:404});
  if(file.customMetadata?.itineraryId!==id){await file.body.cancel();return new Response('Access denied',{status:403});}
  return new Response(file.body,{headers:{'Content-Type':file.httpMetadata?.contentType||'application/octet-stream','Content-Disposition':'inline','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){console.error('Private itinerary read failed at '+phase+' ('+(e instanceof Error?e.name:'Unknown')+')');return new Response('Document unavailable',{status:502});}
}
