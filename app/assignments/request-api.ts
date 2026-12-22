'use client';
import type {RequestContext} from '@/lib/assignments/request-context';
import type {ViewRequest} from '@/lib/assignments/request-views';
/** Reads a response defensively: an empty or non-JSON body becomes an actionable message, never "Unexpected end of JSON input". */
export async function readJson<T>(response:Response):Promise<T&{error?:string}>{
 const text=await response.text().catch(()=>'');
 if(!text.trim()){if(response.ok)return {} as T&{error?:string};throw Error(response.status===401?'Your sign-in expired. Sign in again; your entries are kept.':response.status===403?'This action is unavailable for your account.':response.status>=500?'The server did not answer. Your entries are kept; try again.':'Unexpected empty reply. Try again.');}
 try{return JSON.parse(text) as T&{error?:string};}catch{throw Error(response.status>=500?'The server reply was incomplete. Your entries are kept; try again.':'Unexpected reply. Refresh and try again.');}
}
export const TIMEOUT=45000;
export type Workspace={requests:ViewRequest[];truncated:boolean;context:RequestContext};
export async function loadWorkspace(signal?:AbortSignal){const r=await fetch('/api/assignments?mode=workspace',{cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(TIMEOUT)]):AbortSignal.timeout(TIMEOUT)}),b=await readJson<Workspace>(r);if(!r.ok)throw Error(b.error||'Requests could not be loaded.');return b;}
export async function loadOne(id:string){const r=await fetch('/api/assignments?id='+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(TIMEOUT)}),b=await readJson<{request:ViewRequest&{events:ViewRequest['events'];historyHasMore?:boolean}}>(r);if(!r.ok)throw Error(b.error||'This request is unavailable.');return b.request;}
export async function loadCompleted(cursor?:{at:string;id:string}){const q=new URLSearchParams({view:'completed'});if(cursor){q.set('beforeAt',cursor.at);q.set('beforeId',cursor.id);}const r=await fetch('/api/assignments?'+q,{cache:'no-store',signal:AbortSignal.timeout(TIMEOUT)}),b=await readJson<{requests:ViewRequest[];nextCursor:{at:string;id:string}|null}>(r);if(!r.ok)throw Error(b.error||'Completed requests could not be loaded.');return b;}
export type SaveBody=Record<string,unknown>&{id:string;action:string;mutationId:string;expectedRevision:number};
const pendingKey=(actor:string)=>'la-request-pending:'+actor;
/** A save whose answer was lost. Retrying sends the identical body, so the server's receipt makes it count once. */
export function pendingSave(actor:string):SaveBody|null{try{return JSON.parse(sessionStorage.getItem(pendingKey(actor))||'null');}catch{return null;}}
export function clearPending(actor:string){try{sessionStorage.removeItem(pendingKey(actor));}catch{}}
export class SaveError extends Error{constructor(message:string,public status:number,public uncertain:boolean){super(message);}}
export async function saveRequest(actor:string,body:SaveBody){
 try{sessionStorage.setItem(pendingKey(actor),JSON.stringify(body));}catch{}
 let r:Response;
 try{r=await fetch('/api/assignments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(TIMEOUT)});}
 catch{throw new SaveError('Connection lost before the save was confirmed. Try again: it will not be sent twice.',0,true);}
 let b:{error?:string;id?:string;revision?:number;taskId?:string};
 try{b=await readJson(r);}catch(e){throw new SaveError(e instanceof Error?e.message:'Save not confirmed.',r.status,r.status>=500||r.ok);}
 if(!r.ok){const uncertain=r.status>=500;if(!uncertain)clearPending(actor);throw new SaveError(b.error||'Save not confirmed.',r.status,uncertain);}
 clearPending(actor);return b as {id:string;revision:number;taskId?:string};
}
export const newId=()=>'REQ-'+crypto.randomUUID();
export const mutation=()=>crypto.randomUUID();
/** Direct upload through the existing private file pipeline (reserve → upload → confirm). */
export async function uploadRequestFile(requestId:string,file:File){
 const reserve=await fetch('/api/private-uploads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'request',recordId:requestId,name:file.name.slice(0,200)||'file',size:file.size,contentType:file.type}),signal:AbortSignal.timeout(TIMEOUT)}),r=await readJson<{id:string;key:string}>(reserve);if(!reserve.ok)throw Error(r.error||'Upload could not start.');
 const {upload}=await import('@vercel/blob/client');await upload(r.key,file,{access:'private',handleUploadUrl:'/api/private-uploads/token',clientPayload:JSON.stringify({id:r.id})});
 const done=await fetch('/api/private-uploads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'complete',id:r.id}),signal:AbortSignal.timeout(TIMEOUT)}),d=await readJson<{url:string}>(done);if(!done.ok)throw Error(d.error||'Upload was not confirmed.');return d.url;
}
export const FILE_TYPES='application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation';
export const MAX_FILE=20*1024*1024;
export async function uploadsEnabled(){try{const r=await fetch('/api/private-uploads',{cache:'no-store'});return r.ok&&(await readJson<{enabled:boolean}>(r)).enabled===true;}catch{return false;}}
