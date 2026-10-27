import {env} from 'cloudflare:workers';
import {callPublic,validToken,type UGCRow} from './server';
export type CreatorReport={collaborationId:string;experience:string;reportingStatus:string;expiresAt:string;deliverables:UGCRow[]};
export async function reportFor(token:string){if(!validToken(token))throw Error('This reporting link is invalid.');return callPublic<CreatorReport>({action:'getCreatorReport',reportingToken:token});}
export function bucket(){if(!env.BUCKET)throw Error('Evidence storage is unavailable.');return env.BUCKET;}
export function detectFile(bytes:Uint8Array){if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'image/jpeg';if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return 'image/png';const text=new TextDecoder().decode(bytes.slice(0,12));if(text.startsWith('RIFF')&&text.slice(8)==='WEBP')return 'image/webp';if(text.startsWith('%PDF-'))return 'application/pdf';return '';}
export async function evidenceObject(key:string){if(!/^[a-f0-9]{64}_[a-f0-9-]{36}$/.test(key))throw Error('Evidence not found.');const object=await bucket().get('ugc-evidence/'+key.replace('_','/'));if(!object)throw Error('Evidence not found.');return object;}

export async function evidencePrefix(id:string){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id));return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');}
export async function boundedForm(request:Request){const reader=request.body?.getReader();if(!reader)throw Error('Choose an evidence file.');let size=0;const parts:Uint8Array[]=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>6*1024*1024){await reader.cancel();throw Error('Maximum file size is 5 MB.');}parts.push(value);}const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}return new Response(bytes,{headers:{'Content-Type':request.headers.get('content-type')||''}}).formData();}
