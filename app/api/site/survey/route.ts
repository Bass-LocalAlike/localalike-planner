import {env} from 'cloudflare:workers';
import {allowed} from '@/lib/website/rate';
import {SurveyError,MEDIA_TYPES} from '@/lib/surveys/model';
import {instanceByToken,inviteOf,readInstance,submitResponse,addMedia,removeMedia,submitReview,withdrawReview,publicMedia} from '@/lib/surveys/store';

export const dynamic='force-dynamic';
const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Robots-Tag':'noindex'};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const fail=(e:unknown)=>{if(e instanceof SurveyError)return reply({error:e.message},e.status);console.error('survey api failed',e instanceof Error?e.message:'unknown');return reply({error:'Something went wrong. Your answers are kept on this device; please try again.'},500);};
function sameSite(request:Request){const o=request.headers.get('origin');if(!o)return true;try{return new URL(o).host===new URL(request.url).host;}catch{return false;}}
/** Magic-byte check: the browser's declared type is never trusted on its own. */
function sniff(b:Uint8Array){if(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)return 'image/jpeg';if([137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return 'image/png';const t=new TextDecoder('latin1').decode(b.slice(0,12));if(t.startsWith('RIFF')&&t.slice(8)==='WEBP')return 'image/webp';if(t.slice(4,8)==='ftyp')return 'video/mp4';if(b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3)return 'video/webm';return '';}
async function readBounded(request:Request,max:number){const reader=request.body?.getReader();if(!reader)throw new SurveyError('Choose a file.');let size=0;const parts:Uint8Array[]=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new SurveyError('This file is too large.',413);}parts.push(value);}const all=new Uint8Array(size);let o=0;for(const p of parts){all.set(p,o);o+=p.length;}return all;}

/** Published review media only: checked against the owner's approval and live consent on every request. */
export async function GET(request:Request){
 const id=new URL(request.url).searchParams.get('media')||'';if(!/^MED-[A-Z0-9]{16}$/.test(id))return new Response('Not found',{status:404});
 try{const rec=await publicMedia(id);if(!rec||!env.BUCKET)return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});const obj=await env.BUCKET.get(rec.key);if(!obj)return new Response('Not found',{status:404});
  // A short cache, so a withdrawn or unpublished file stops being delivered within minutes.
  return new Response(obj.body,{headers:{'Content-Type':rec.type,'Cache-Control':'public, max-age=60, s-maxage=60','X-Content-Type-Options':'nosniff','Content-Disposition':'inline'}});}catch(e){return fail(e);}
}

export async function POST(request:Request){
 if(!sameSite(request))return reply({error:'Not allowed.'},403);
 const url=new URL(request.url);
 try{
  if(url.searchParams.get('upload')==='1'){
   if(!await allowed(request,'survey-upload',30,3600_000))throw new SurveyError('Too many uploads. Please wait a little and try again.',429);
   const raw=await readBounded(request,21*1024*1024);const form=await new Response(raw,{headers:{'Content-Type':request.headers.get('content-type')||''}}).formData();
   const file=form.get('file');if(!(file instanceof File))throw new SurveyError('Choose a file.');
   const bytes=new Uint8Array(await file.arrayBuffer()),type=sniff(bytes);if(!type||!MEDIA_TYPES[type])throw new SurveyError('Use a JPEG, PNG or WebP photo, or an MP4 or WebM video.');
   if(!env.BUCKET)throw new SurveyError('Uploads are unavailable right now. Your survey is saved; you can send your review without media.',503);
   const bucket=env.BUCKET;
   const out=await addMedia({responseId:String(form.get('id')||''),secret:String(form.get('secret')||''),bytes,type,clientKey:String(form.get('clientKey')||'')},async(key,b,t)=>{await bucket.put(key,b,{httpMetadata:{contentType:t}});});
   return reply(out);
  }
  const len=Number(request.headers.get('content-length')||0);if(len>64*1024)throw new SurveyError('This request is too large.',413);
  const body=await request.json().catch(()=>null) as Record<string,unknown>|null;if(!body)throw new SurveyError('Refresh the page and try again.');
  if(body.action==='submit'){
   if(!await allowed(request,'survey-submit',20,3600_000))throw new SurveyError('Too many responses from this connection. Please try again later.',429);
   const tok=String(body.token||'').toLowerCase();let instance=null,participant:string|undefined;
   if(body.mode==='personal'){const inv=await inviteOf(tok);if(inv){instance=await readInstance(inv.instanceId);participant=inv.participant;}}
   else instance=await instanceByToken(tok);
   if(!instance)throw new SurveyError('This survey link is not valid.',404);
   const out=await submitResponse({instance,participant,answers:body.answers,contact:body.contact,language:String(body.language||'en'),source:participant?'personal':'group',clientKey:String(body.clientKey||'')});
   return reply({id:out.id,secret:out.secret,repeated:out.repeated});
  }
  const id=String(body.id||''),secret=String(body.secret||'');
  if(body.action==='review'){if(!await allowed(request,'survey-review',10,3600_000))throw new SurveyError('Please try again later.',429);return reply(await submitReview({responseId:id,secret,review:body.review}));}
  if(body.action==='remove-media'){await removeMedia(id,secret,String(body.mediaId||''));return reply({ok:true});}
  if(body.action==='withdraw'){return reply(await withdrawReview(id,secret));}
  throw new SurveyError('Unknown action.');
 }catch(e){return fail(e);}
}
