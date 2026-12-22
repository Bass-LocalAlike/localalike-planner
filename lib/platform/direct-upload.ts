import 'server-only';
import {env} from 'cloudflare:workers';
import {get,head} from '@vercel/blob';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRole,pageAccess} from '@/lib/access';
import {callMaster} from '@/lib/sales-master/server';
import {reportFor,evidencePrefix} from '@/lib/ugc/evidence';
import {uploadInput,uploadSignature,readBoundedStream} from './upload-policy';
import {studioAssetAccess} from '@/lib/studio/creative-access';
import {publishingDb} from '@/lib/studio/publishing/database';
export type Reservation={id:string;object_key:string;kind:'ugc'|'itinerary'|'studio'|'task'|'kpi'|'request';scope:string;actor:string;record_id:string;size:number;content_type:string;name:string;expires_at:number;completed:number};
export function directUploadsEnabled(){return process.env.PLANNER_RUNTIME==='vercel'&&!!env.DB&&!!process.env.BLOB_READ_WRITE_TOKEN;}
function db(){if(!directUploadsEnabled()||!env.DB)throw Error('Private uploads are not configured.');return env.DB;}
export async function authorizeUpload(kind:string,id:string,token?:unknown){
 if(kind==='kpi')return (await import('@/lib/kpi/proof-access')).kpiProofAccess(id,true);
 if(kind==='request')return (await import('@/lib/assignments/request-files')).requestFileAccess(id,true);
 if(kind==='task'){const user=await getChatGPTUser();if(!user||!(await pageAccess(user.email,'workspace.tasks')).edit)throw Error('Task edit access required.');const context=await (await import('@/lib/assignments/request-context')).requestContext(user.email),task=await (await import('@/lib/assignments/task-store')).readTask(id,user.email,context);if(task.ownerEmail!==user.email.trim().toLowerCase()&&!context.incomingDepartments.includes(task.department))throw Error('Only the responsible person or receiving head can upload evidence.');return {scope:id,actor:user.email};}
 if(kind==='studio'){const access=await studioAssetAccess(id,true);if(!access.writable)throw Error('This content is read only.');if(await(await publishingDb()).prepare("SELECT 1 AS pending FROM studio_publishing WHERE content_id=? AND status NOT IN ('published','cancelled','failed') LIMIT 1").bind(id).first())throw Error('Cancel the active publishing draft before uploading a new graphic.');return {scope:id,actor:access.user.email};}
 if(kind==='ugc'){
  if(typeof token!=='string')throw Error('Open your reporting link to upload evidence.');
  const report=await reportFor(token),item=report.deliverables.find(d=>d['Deliverable ID']===id);
  if(!item||['Verified','Rejected'].includes(String(item['Verification Status']))||report.reportingStatus==='Verified')throw Error('This deliverable cannot receive uploads.');
  return {scope:report.collaborationId,actor:'creator:'+await evidencePrefix(token)};
 }
 const user=await getChatGPTUser();if(!user)throw Error('Sign in required.');
 const permission=await pageAccess(user.email,'project.operation');if(!permission.edit)throw Error('Only the assigned Operations owner may upload.');
 const result=await callMaster({action:'read',module:'operationsItinerary',sheets:['ITINERARY BOARD','SALES PIPELINE','STATUS EVENTS'],actor:user.email,role:await getRole(user.email)});
 if(!result.tables?.['ITINERARY BOARD']?.rows?.some(row=>row.id===id))throw Error('Itinerary access denied.');
 return {scope:id,actor:user.email};
}
export async function reserveUpload(input:Record<string,unknown>){
 const file=uploadInput(input),identity=await authorizeUpload(file.kind,file.recordId,input.token),database=db();
 const id=crypto.randomUUID(),prefix=file.kind==='ugc'?'ugc-evidence/'+await evidencePrefix(identity.scope):(file.kind==='kpi'?'kpi-proof/':file.kind==='request'?'work-request/':file.kind==='task'?'task-evidence/':file.kind==='studio'?'studio-assets/':'sales-itinerary/')+encodeURIComponent(file.recordId),key=prefix+'/'+id,now=Date.now();
 // Count unfinished reservations as well as saved files. Expired reservations stay
 // charged until reconciled: abandoned direct uploads must not bypass the quota.
 const quota=file.kind==='ugc'?`AND (SELECT COUNT(*) FROM portable_uploads WHERE completed=0 AND kind='ugc' AND scope=?) + (SELECT COUNT(*) FROM portable_files WHERE substr(key,1,?)=?) < 30 AND (SELECT COALESCE(SUM(size),0) FROM portable_uploads WHERE completed=0 AND kind='ugc' AND scope=?) + (SELECT COALESCE(SUM(size),0) FROM portable_files WHERE substr(key,1,?)=?) + ? <= ?`:'';
 const studioQuota=file.kind==='studio'?`AND (SELECT COUNT(*) FROM portable_uploads WHERE kind='studio' AND scope=?) < 200 AND (SELECT COALESCE(SUM(size),0) FROM portable_uploads WHERE completed=0 AND kind='studio' AND scope=?) + (SELECT COALESCE(SUM(size),0) FROM portable_files WHERE substr(key,1,?)=?) + ? <= ?`:'';
 const taskQuota=['task','kpi','request'].includes(file.kind)?`AND (SELECT COUNT(*) FROM portable_uploads WHERE completed=0 AND kind=? AND record_id=?) + (SELECT COUNT(*) FROM portable_files WHERE substr(key,1,?)=?) < 30 AND (SELECT COALESCE(SUM(size),0) FROM portable_uploads WHERE completed=0 AND kind=? AND record_id=?) + (SELECT COALESCE(SUM(size),0) FROM portable_files WHERE substr(key,1,?)=?) + ? <= ?`:'';
 const params=file.kind==='ugc'?[identity.scope,prefix.length+1,prefix+'/',identity.scope,prefix.length+1,prefix+'/',file.size,50*1024*1024]:['task','kpi','request'].includes(file.kind)?[file.kind,file.recordId,prefix.length+1,prefix+'/',file.kind,file.recordId,prefix.length+1,prefix+'/',file.size,50*1024*1024]:file.kind==='studio'?[identity.scope,identity.scope,prefix.length+1,prefix+'/',file.size,500*1024*1024]:[];
 const result=await database.prepare(`INSERT INTO portable_uploads (id,object_key,kind,scope,actor,record_id,size,content_type,name,expires_at,completed) SELECT ?,?,?,?,?,?,?,?,?,?,0 WHERE (SELECT COUNT(*) FROM portable_uploads WHERE completed=0 AND actor=?) < 100 ${quota} ${studioQuota} ${taskQuota}`).bind(id,key,file.kind,identity.scope,identity.actor,file.recordId,file.size,file.contentType,file.name,now+10*60*1000,identity.actor,...params).run();
 if(result.meta.changes!==1)throw Error('Upload limit reached. Contact Marketing to review unfinished uploads.');
 return {id,key};
}
export async function permittedReservation(id:unknown,token?:unknown){
 if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid upload reference.');
 const row=await db().prepare('SELECT * FROM portable_uploads WHERE id=?').bind(id).first<Reservation>();if(!row)throw Error('Upload not found.');
 const identity=await authorizeUpload(row.kind,row.record_id,token);
 if(identity.scope!==row.scope||identity.actor!==row.actor)throw Error('Upload access denied.');
 if(!row.completed&&row.expires_at<Date.now())throw Error('Upload expired. Contact Marketing to reconcile it.');
 return row;
}
export async function completeUpload(id:unknown,token?:unknown){
 const row=await permittedReservation(id,token),database=db();
 if(!row.completed){
  // Resolve only a server-generated path in our own store, never a client URL.
  // Studio can validate metadata and bytes with a single bounded private read.
  const studio=row.kind==='studio';
  const metadataHead=studio?null:await head(row.object_key);
  const result=await get(row.object_key,{access:'private',useCache:false,...(studio?{abortSignal:AbortSignal.timeout(30000)}:{})});
  if(!result||result.statusCode!==200)throw Error('Uploaded file unavailable.');
  const object=metadataHead??result.blob;
  const url=new URL(object.url);
  if(object.pathname!==row.object_key||object.size!==row.size||object.contentType!==row.content_type||!url.hostname.endsWith('.private.blob.vercel-storage.com'))throw Error('Uploaded file does not match the reservation.');
  const bytes=await readBoundedStream(result.stream,row.size);if(!uploadSignature(bytes,row.content_type))throw Error('File content does not match its type.');
 const metadata=row.kind==='ugc'?{collaborationId:row.scope,deliverableId:row.record_id}:row.kind==='kpi'?{kpiRecordId:row.record_id,projectId:row.scope,name:row.name,owner:row.actor}:row.kind==='request'?{requestId:row.record_id,name:row.name,owner:row.actor,at:new Date().toISOString()}:row.kind==='task'?{taskId:row.record_id,name:row.name,owner:row.actor}:row.kind==='studio'?{contentId:row.record_id,name:row.name,owner:row.actor}:{itineraryId:row.record_id,name:row.name,owner:row.actor};
  // Single native transaction: quota accounting transfers from pending to saved.
  // An uncertain response retains both references; a retry is idempotent.
  await database.batch([
   database.prepare('INSERT INTO portable_files (key,blob_url,size,content_type,metadata_json) VALUES (?,?,?,?,?) ON CONFLICT(key) DO NOTHING').bind(row.object_key,object.url,row.size,row.content_type,JSON.stringify(metadata)),
   database.prepare('UPDATE portable_uploads SET completed=1,size=0 WHERE id=?').bind(row.id),
  ]);
 }
 const path=row.kind==='ugc'?'/api/ugc/evidence/'+row.object_key.slice('ugc-evidence/'.length).replace('/','_'):row.kind==='kpi'?'/api/kpi/proofs?record='+encodeURIComponent(row.record_id)+'&key='+encodeURIComponent(row.object_key):row.kind==='request'?'/api/assignments/files?key='+encodeURIComponent(row.object_key):row.kind==='task'?'/api/tasks/files?key='+encodeURIComponent(row.object_key):row.kind==='studio'?'/api/studio/assets/file?content='+encodeURIComponent(row.record_id)+'&key='+encodeURIComponent(row.object_key):'/api/sales-master/files?key='+encodeURIComponent(row.object_key);
 return {url:path,...(row.kind==='studio'?{key:row.object_key,id:row.id}:{})};
}
