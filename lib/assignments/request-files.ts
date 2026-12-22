import 'server-only';
import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {requestContext,requestAuthority} from './request-context';
import {readRequest,RequestError} from './request-store';
import {teamDepartmentsFor} from '@/lib/work/team';
/** Attachments follow the request: whoever can open the request can read them. */
export async function requestFileAccess(id:string,write=false){
 const user=await getChatGPTUser();if(!user)throw new RequestError('Sign in required.',401);const email=user.email.trim().toLowerCase();
 if(!(await pageAccess(email,'overview')).view)throw new RequestError('Request access is unavailable for your account.',403);
 if(!/^REQ-[A-Za-z0-9-]{8,80}$/.test(id))throw new RequestError('Request unavailable.',404);
 const context=await requestContext(email),team=await teamDepartmentsFor(email).catch(()=>[]);
 const request=await readRequest(id,{...requestAuthority(context),visibleDepartments:[...new Set([...context.incomingDepartments,...team])]});
 if(write){
  if(['declined','withdrawn'].includes(request.state)||['Done','Cancelled'].includes(request.currentTask?.status||''))throw new RequestError('This request is closed. Start a new request to add files.',409);
  const sender=request.origin.submittedBy===email,receiving=context.incomingDepartments.includes(request.origin.receivingDepartment)||request.brief.work?.recipientEmail===email||request.currentTask?.ownerEmail===email||request.acceptance?.ownerEmail===email;
  if(!sender&&!(receiving&&request.state!=='draft'))throw new RequestError('Only the requester or the receiving team can add files.',403);
 }
 return {scope:id,actor:email,request};
}
export type RequestFile={key:string;name:string;size:number;type:string;owner:string;at:string;url:string};
export async function listRequestFiles(id:string):Promise<RequestFile[]>{
 await requestFileAccess(id);if(!env.DB)return [];const prefix='work-request/'+encodeURIComponent(id)+'/';
 const rows=await env.DB.prepare('SELECT key,size,content_type,metadata_json FROM portable_files WHERE substr(key,1,?)=? ORDER BY key LIMIT 60').bind(prefix.length,prefix).all<{key:string;size:number;content_type:string;metadata_json:string}>();
 return (rows.results||[]).map(r=>{const m=JSON.parse(r.metadata_json||'{}') as {requestId?:string;name?:string;owner?:string;at?:string};return m.requestId===id?{key:r.key,name:m.name||'File',size:r.size,type:r.content_type,owner:m.owner||'',at:m.at||'',url:'/api/assignments/files?key='+encodeURIComponent(r.key)}:null;}).filter((f):f is RequestFile=>!!f).sort((a,b)=>a.at.localeCompare(b.at));
}
/** Attachment counts for rows the caller may already read. Missing storage simply shows no counts. */
export async function requestFileCounts(ids:string[]){const counts=new Map<string,number>();if(!env.DB||!ids.length)return counts;for(let i=0;i<ids.length;i+=90){const part=ids.slice(i,i+90),rows=await env.DB.prepare("SELECT record_id,COUNT(*) AS n FROM portable_uploads WHERE kind='request' AND completed=1 AND record_id IN ("+part.map(()=>'?').join(',')+') GROUP BY record_id').bind(...part).all<{record_id:string;n:number}>().catch(()=>({results:[]}));for(const r of rows.results||[])counts.set(r.record_id,Number(r.n));}return counts;}