import 'server-only';
import {createHash} from 'node:crypto';
import {env} from 'cloudflare:workers';
import {canManageRoles,getRole,getProjectScope,pageAccess} from '@/lib/access';
import {PAGE_KEYS,type PageKey} from '@/lib/page-permissions';
import {marketingDatabase} from '@/lib/marketing/database';
import {sharingInventory} from './registry.mjs';
import {COMPANY_MODULES} from '@/lib/company/modules';
import {loadCreative} from '@/lib/studio/creative-store';
import {projectCategory} from '@/lib/studio/model';
import {readBoundedStream} from '@/lib/platform/upload-policy';

export type SharedFile={id:string;version:string;digest:string;key?:string};
export type SharedSource={id:string;version:string;values:Record<string,string>;shareable:boolean;interactive:boolean;files?:SharedFile[]};
type SourceTransaction=Pick<ReturnType<typeof marketingDatabase>,'unsafe'>;
export type SharingAdapter={fields:string[];publicFields:string[];capabilities:string[];authorize:(actor:string,id:string)=>Promise<boolean>;read:(actor:string,id:string,tx?:SourceTransaction)=>Promise<SharedSource|null>;openFile?:(actor:string,id:string,file:SharedFile)=>Promise<{bytes:Uint8Array;contentType:string}|null>};
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const terminal=(s:string)=>/^(cancelled|canceled|deleted|archived|rejected|retired|void)$/i.test(s.trim());
export const mayIssueSharing=async(actor:string)=>!!await getRole(actor)&&(await pageAccess(actor,'workspace.sharing')).edit;
export const mayManageCollaborators=async(actor:string)=>canManageRoles(await getRole(actor));
async function permitted(actor:string,key:PageKey){return await mayIssueSharing(actor)&&(await getProjectScope(actor))===null&&(await pageAccess(actor,key)).edit;}
/** Registration is explicit and field-allowlisted. Discovery alone never activates a type. */
export function sourceAdapters(){
 const adapters=new Map<string,SharingAdapter>();
 for(const policy of sharingInventory.records){
  if(policy.classification==='Internal only'||!policy.proposedFields.length)continue;
  const permission=policy.permission.match(/[a-z]+\.[a-z_]+/)?.[0];
  if(!permission||!PAGE_KEYS.includes(permission as PageKey))continue;
  if(policy.module==='marketing'||policy.module==='sales'){
   const table=policy.recordType.includes('(Project category)')?'Project':policy.recordType;
   const schema=policy.module==='marketing'?'marketing_runtime':'sales_runtime';
   // A fixed schema/table pair comes from the reviewed registry, never a request.
   adapters.set(policy.type,{fields:[...policy.proposedFields],publicFields:[],capabilities:['comment','review','contribute','assignment'],authorize:(actor)=>permitted(actor,permission as PageKey),async read(_actor,id,tx){
    const sql=tx||marketingDatabase();const rows=await sql.unsafe(`SELECT r.cell_values,r.revision,d.definition FROM ${schema}.records r JOIN ${schema}.table_definitions d ON d.dataset_id=r.dataset_id AND d.table_name=r.table_name WHERE r.dataset_id='live' AND r.table_name=$1 AND r.record_id=$2`,[table,id]);if(rows.length!==1)return null;
    const row=rows[0],headers=row.definition.headers as string[],cells=row.cell_values as unknown[];if(!Array.isArray(headers)||!Array.isArray(cells)||new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length)return null;
    const values:Record<string,string>={};for(const field of policy.proposedFields){const index=headers.indexOf(field);if(index<0)return null;values[field]=String(cells[index]??'');}
    const raw=(name:string)=>String(cells[headers.indexOf(name)]??'');
    const identifier=table==='Project'?'Project ID':policy.identifier;if(!headers.includes(identifier)||raw(identifier)!==id)return null;
    if(table==='Project'){const expected=policy.type.endsWith('.Exhibitions')?'Exhibitions':policy.type.endsWith('.Join-Tour')?'Join-Tour':'Projects';if(projectCategory(raw('Project Type'))!==expected)return null;}
    const status=raw('Status')||raw('Collaboration Status')||raw('Operation Stage')||raw('Current Stage')||raw('Prior/Status');
    return {id,version:String(row.revision)+':'+digest(JSON.stringify(cells)),values,shareable:!terminal(status),interactive:!terminal(status)&&!/^(done|completed|finalized|verified|paid|posted|published|closed)$/i.test(status)};
   }});
  }
 }
 for(const [module,config] of Object.entries(COMPANY_MODULES)){
  const policy=sharingInventory.records.find((p:{type:string;classification:string})=>p.type==='company.'+module);if(!policy||policy.classification==='Internal only')continue;
  adapters.set(policy.type,{fields:['title','status'],publicFields:[],capabilities:['comment','review','contribute','assignment'],authorize:actor=>permitted(actor,config.key),async read(_actor,id,tx){
   const row=await env.DB?.prepare('SELECT payload FROM company_records WHERE module=? AND id=?').bind(module,id).first<{payload:string}>();if(!row)return null;const record=JSON.parse(row.payload);if(record.id!==id||record.module!==module)return null;return {id,version:String(record.revision),values:{title:record.title,status:record.status},shareable:!terminal(record.status),interactive:!terminal(record.status)};
  }});
 }
 adapters.set('work.task',{fields:['title','scope','dueDate','status'],publicFields:[],capabilities:['comment','review','contribute','assignment'],authorize:actor=>permitted(actor,'workspace.tasks'),async read(_actor,id,tx){
  const rows=await (tx||marketingDatabase()).unsafe('SELECT payload,revision FROM work_runtime.tasks WHERE id=$1',[id]);if(rows.length!==1)return null;const task=JSON.parse(rows[0].payload);if(task.id!==id)return null;return {id,version:String(rows[0].revision),values:{title:task.title,scope:task.scope,dueDate:task.dueDate,status:task.status},shareable:!terminal(task.status),interactive:!terminal(task.status)&&task.status!=='Done'};
 }});
 // Content + selected asset + selected version. Only original bytes are grantable;
 // URLs/previews/internal annotations and approval manifests never leave this adapter.
 adapters.set('studio.creative',{fields:['name','width','height'],publicFields:[],capabilities:['comment','review'],authorize:actor=>permitted(actor,'marketing.content_studio'),async read(_actor,id,tx){
  const parts=id.split('/');if(parts.length!==3||parts.some(p=>!/^[-\w]+$/.test(p)))return null;const [content,asset,version]=parts;
  const rows=await (tx||marketingDatabase()).unsafe("SELECT r.cell_values,d.definition FROM marketing_runtime.records r JOIN marketing_runtime.table_definitions d ON d.dataset_id=r.dataset_id AND d.table_name=r.table_name WHERE r.dataset_id='live' AND r.table_name='Planner' AND r.record_id=$1",[content]);if(rows.length!==1)return null;
  const headers=rows[0].definition.headers as string[];if(!headers?.includes('Prior/Status')||terminal(String(rows[0].cell_values[headers.indexOf('Prior/Status')]||'')))return null;
  const state=await loadCreative(content),found=state.state.assets.find(a=>a.id===asset)?.versions.find(v=>v.id===version);if(!found)return null;
  return {id,version:state.revision+':'+found.digest,values:{name:found.name,width:String(found.width),height:String(found.height)},shareable:true,interactive:true,files:[{id:found.id,version:found.id,digest:found.digest,key:found.original}]};
 },async openFile(_actor,id,file){
  const content=id.split('/')[0];if(!file.key||!file.key.startsWith('studio-assets/'+encodeURIComponent(content)+'/')||!env.BUCKET)return null;
  const object=await env.BUCKET.get(file.key);if(!object)return null;if(object.customMetadata?.contentId!==content){await object.body.cancel();return null;}
  const bytes=await readBoundedStream(object.body,object.size);if(createHash('sha256').update(bytes).digest('hex')!==file.digest)return null;
  return {bytes,contentType:object.httpMetadata?.contentType||'application/octet-stream'};
 }});
 // Only the already-public redirect can be granted to anyone. Analytics, destination
 // metadata and associations are not part of this projection.
 adapters.set('tracking.link',{fields:['url'],publicFields:['url'],capabilities:[],authorize:actor=>permitted(actor,'marketing.link_tracker'),async read(_actor,id,tx){
  if(!/^\d+$/.test(id))return null;const row=await env.DB?.prepare('SELECT slug,active,updated_at FROM tracked_links WHERE id=?').bind(Number(id)).first<{slug:string;active:number;updated_at:string}>();if(!row?.active||!/^[-a-zA-Z0-9_]+$/.test(row.slug))return null;
  const base=process.env.TRACKING_BASE_URL;if(!base)return null;const url=new URL(base);if(url.protocol!=='https:'||url.username||url.password)return null;return {id,version:digest(row.updated_at),values:{url:new URL('/'+row.slug,url).href},shareable:true,interactive:false};
 }});
 return adapters;
}
