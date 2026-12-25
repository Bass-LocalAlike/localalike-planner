import {ownerOf} from '@/lib/links/store';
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
import {loadMarketingState} from '@/lib/marketing/read-scope.mjs';
import {executeMarketingAction} from '@/lib/marketing/engine.mjs';
import {acceptanceDepartmentsFor} from '@/lib/assignments/head-store';
import {calculateWorkspace} from '@/lib/kpi/calculate';
import type {Kpi,KpiRecord} from '@/lib/kpi/model';

export type SharedFile={id:string;version:string;digest:string;key?:string;name?:string;contentType?:string};
export type SharedSource={id:string;version:string;values:Record<string,string>;shareable:boolean;interactive:boolean;internalWatchers?:string[];files?:SharedFile[];related?:Array<{type:string;id:string}>};
type SourceTransaction=Pick<ReturnType<typeof marketingDatabase>,'unsafe'>;
export type SharingAdapter={route?:string;fields:string[];publicFields:string[];capabilities:string[];authorize:(actor:string,id:string,tx?:SourceTransaction)=>Promise<boolean>;read:(actor:string,id:string,tx?:SourceTransaction)=>Promise<SharedSource|null>;canRead?:(actor:string,id:string,tx?:SourceTransaction)=>Promise<boolean>;openFile?:(actor:string,id:string,file:SharedFile)=>Promise<{bytes:Uint8Array;contentType:string}|null>};
const kpiOptions=(properties:Record<string,unknown>)=>({properties,calculateKpis:calculateWorkspace});
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const terminal=(s:string)=>/^(cancelled|canceled|deleted|archived|rejected|retired|void)$/i.test(s.trim());
export const mayIssueSharing=async(actor:string)=>!!await getRole(actor)&&(await pageAccess(actor,'workspace.sharing')).edit;
export const mayManageCollaborators=async(actor:string)=>canManageRoles(await getRole(actor));
async function permitted(actor:string,key:PageKey){return await mayIssueSharing(actor)&&(await getProjectScope(actor))===null&&(await pageAccess(actor,key)).edit;}
/** Registration is explicit and field-allowlisted. Discovery alone never activates a type. */
export function sourceAdapters(){
 const adapters=new Map<string,SharingAdapter>();
 const kpiCache=new WeakMap<object,Promise<{state:Record<string,any>;properties:Record<string,unknown>}>>();
 async function kpiSource(tx?:SourceTransaction){const sql=tx||marketingDatabase();if(!kpiCache.has(sql))kpiCache.set(sql,(async()=>{const [dataset]=await sql.unsafe("SELECT properties,ready FROM marketing_runtime.datasets WHERE id='live'");if(!dataset?.ready)throw Error('KPI source is unavailable');const state=await loadMarketingState(sql,{action:'kpi.getProject'},true);return {state,properties:dataset.properties};})());return kpiCache.get(sql)!;}
 async function kpiRow(actor:string,id:string,table:string,tx?:SourceTransaction,readOnly=false){const {state,properties}=await kpiSource(tx),source=state[table];if(!source)return null;const identifier=table==='KPI Track'?'KPI ID':table==='KPI Updates'?'Update ID':'Record ID',index=source.headers.indexOf(identifier),matches=source.rows.filter((r:unknown[])=>String(r[index])===id);if(matches.length!==1)return null;const cells=matches[0],project=String(cells[source.headers.indexOf('Project ID')]||'');if(!project)return null;const result=executeMarketingAction(state,{action:'kpi.permissions',actorEmail:actor,projectId:project},kpiOptions(properties)).result as {permissions?:{edit?:boolean;view?:boolean}};if(!(readOnly?result.permissions?.view:result.permissions?.edit))return null;return {state,properties,source,cells,project};}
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
    const related:Array<{type:string;id:string}>=[];
    if(table==='Project')for(const [child,field,type] of [['Planner','Preference ID','marketing.Planner'],['Tracker','Content Reference / Planner Row','marketing.Tracker'],['KPI Track','Project ID','marketing.KPI Track'],['KPI Records','Project ID','marketing.KPI Records']]){const rows=await sql.unsafe("SELECT r.record_id FROM marketing_runtime.records r JOIN marketing_runtime.table_definitions d ON d.dataset_id=r.dataset_id AND d.table_name=r.table_name WHERE r.dataset_id='live' AND r.table_name=$1 AND r.cell_values ->> (SELECT (ordinality-1)::int FROM jsonb_array_elements_text(d.definition->'headers') WITH ORDINALITY h(name,ordinality) WHERE name=$2)=$3 LIMIT 30",[child,field,id]);for(const childRow of rows)related.push({type,id:childRow.record_id});}
    if(table==='Planner'&&raw('Preference ID'))related.push({type:'marketing.Project',id:raw('Preference ID')});
    if(table==='Tracker'&&raw('Content Reference / Planner Row'))related.push({type:raw('Related Record Type')==='Content'?'marketing.Planner':'marketing.Project',id:raw('Content Reference / Planner Row')});
    for(const [field,type] of [['Booking ID','sales.SALES PIPELINE'],['Itinerary ID','sales.ITINERARY BOARD'],['Operation ID','sales.TOUR OPERATIONS'],['Customer ID','sales.CUSTOMERS'],['Creator ID','marketing.UGC:Creators'],['Collaboration ID','marketing.UGC:Collaborations']])if(raw(field)&&!(field===identifier))related.push({type,id:raw(field)});
    return {id,version:String(row.revision)+':'+digest(JSON.stringify(cells)),values,shareable:!terminal(status),interactive:!terminal(status)&&!/^(done|completed|finalized|verified|paid|posted|published|closed)$/i.test(status),related};
   }});
  }
 }
 for(const table of ['KPI Track','KPI Records','KPI Updates']){
  const policy=sharingInventory.records.find((p:{type:string})=>p.type==='marketing.'+table);if(!policy)continue;
  adapters.set(policy.type,{fields:[...policy.proposedFields],publicFields:[],capabilities:['comment','review'],async authorize(actor,id,tx){if(!await mayIssueSharing(actor)||(await getProjectScope(actor))!==null)return false;try{return !!await kpiRow(actor,id,table,tx);}catch{return false;}},async read(actor,id,tx){const row=await kpiRow(actor,id,table,tx);if(!row)return null;const values:Record<string,string>={};for(const field of policy.proposedFields){const index=row.source.headers.indexOf(field);if(index<0)return null;values[field]=String(row.cells[index]??'');}const projects=row.state.Project,project=projects?.rows.find((r:unknown[])=>String(r[projects.headers.indexOf('Project ID')])===row.project);if(!project||terminal(String(project[projects.headers.indexOf('Status')]||'')))return null;
   if(table==='KPI Track'){const result=executeMarketingAction(row.state,{action:'kpi.getProject',actorEmail:actor,projectId:row.project,includeInactive:true},kpiOptions(row.properties)).result as {kpis:Kpi[]};const rows=executeMarketingAction(row.state,{action:'kpi.records.list',actorEmail:actor,projectId:row.project},kpiOptions(row.properties)).result as {records:KpiRecord[]};const k=calculateWorkspace(result.kpis,rows.records).find(k=>k.id===id);if(!k)return null;values['Calculated Current Value']=k.status!=='Inactive'?String(k.currentValue??''):'';values['Calculated Progress (%)']=k.status!=='Inactive'?String(k.progressPercent??''):'';}
   return {id,version:digest(JSON.stringify([row.cells,values])),values,shareable:true,interactive:true,related:[{type:'marketing.Project',id:row.project},...(table==='KPI Records'?String(row.cells[row.source.headers.indexOf('Related KPI IDs')]||'').split(/[,;\n]+/).map(id=>id.trim()).filter(Boolean).map(id=>({type:'marketing.KPI Track',id})):[])]};
  }});
 }
 // Itinerary requests (D1). Only the allowlisted fields leave; issuing a share needs edit access to Sales Itinerary.
 adapters.set('sales.ITINERARY BOARD',{fields:['Itinerary Title','Destination','Trip Start','Trip End','Pax','Version'],publicFields:[],capabilities:['comment','review'],
  async authorize(actor,id){if(!await permitted(actor,'sales.itinerary'))return false;const {itineraryExists}=await import('@/lib/website/itineraries');return itineraryExists(id);},
  async read(_actor,id){const {itineraryForSharing}=await import('@/lib/website/itineraries');const row=await itineraryForSharing(id);if(!row)return null;
   return {id,version:String(row.revision),values:{'Itinerary Title':row.title,Destination:row.destination,'Trip Start':row.trip_start,'Trip End':row.trip_end,Pax:row.pax,Version:String(row.version)},shareable:true,interactive:row.stage!=='Finalized'};}});
 adapters.set('ideas.board',{fields:['title','description'],publicFields:[],capabilities:['comment','review'],authorize:async(actor,id)=>await mayIssueSharing(actor)&&!!await env.DB?.prepare('SELECT 1 AS own FROM idea_boards WHERE id=? AND lower(trim(owner))=?').bind(id,actor.trim().toLowerCase()).first(),async read(actor,id,tx){const row=await env.DB?.prepare('SELECT name,description,version FROM idea_boards WHERE id=? AND lower(trim(owner))=?').bind(id,actor.trim().toLowerCase()).first<{name:string;description:string;version:number}>();if(!row)return null;const sql=tx||marketingDatabase(),ideas=await sql.unsafe("SELECT r.record_id FROM marketing_runtime.records r JOIN marketing_runtime.table_definitions d ON d.dataset_id=r.dataset_id AND d.table_name=r.table_name WHERE r.dataset_id='live' AND r.table_name='Ideas' AND r.cell_values ->> (SELECT (ordinality-1)::int FROM jsonb_array_elements_text(d.definition->'headers') WITH ORDINALITY h(name,ordinality) WHERE name='Board ID')=$1 LIMIT 30",[id]);return {id,version:String(row.version),values:{title:row.name,description:row.description},shareable:true,interactive:true,related:ideas.map(r=>({type:'marketing.Ideas',id:r.record_id}))};}});
 for(const [module,config] of Object.entries(COMPANY_MODULES)){
  const policy=sharingInventory.records.find((p:{type:string;classification:string})=>p.type==='company.'+module);if(!policy||policy.classification==='Internal only')continue;
  adapters.set(policy.type,{fields:['title','status'],publicFields:[],capabilities:['comment','review','contribute','assignment'],authorize:actor=>permitted(actor,config.key),async read(_actor,id,tx){
   const row=await env.DB?.prepare('SELECT payload FROM company_records WHERE module=? AND id=?').bind(module,id).first<{payload:string}>();if(!row)return null;const record=JSON.parse(row.payload);if(record.id!==id||record.module!==module)return null;return {id,version:String(record.revision),values:{title:record.title,status:record.status},shareable:!terminal(record.status),interactive:!terminal(record.status)};
  }});
 }
 adapters.set('work.task',{fields:['title','scope','dueDate','status'],publicFields:[],capabilities:['comment','review','contribute','assignment'],async authorize(actor,id,tx){if(!await permitted(actor,'workspace.tasks'))return false;const rows=await (tx||marketingDatabase()).unsafe('SELECT payload FROM work_runtime.tasks WHERE id=$1',[id]);if(rows.length!==1)return false;const task=JSON.parse(rows[0].payload);if(task.ownerEmail===actor||task.origin?.submittedBy===actor)return true;try{const departments=await acceptanceDepartmentsFor({kind:'human',email:actor},async()=>{const {state,properties}=await kpiSource(tx);return executeMarketingAction(state,{action:'v4.teamDirectory'},kpiOptions(properties)).result as {people:import('@/lib/team-directory').TeamIdentity[]};});return departments.includes(task.department);}catch{return false;}},async read(_actor,id,tx){
  const rows=await (tx||marketingDatabase()).unsafe('SELECT payload,revision FROM work_runtime.tasks WHERE id=$1',[id]);if(rows.length!==1)return null;const task=JSON.parse(rows[0].payload);if(task.id!==id)return null;return {id,version:String(rows[0].revision),internalWatchers:[task.origin?.submittedBy,task.origin?.originalRequester].filter((e):e is string=>typeof e==='string'&&e.includes('@')),values:{title:task.title,scope:task.scope,dueDate:task.dueDate,status:task.status},shareable:!terminal(task.status),interactive:!terminal(task.status)&&task.status!=='Done'};
 }});
 // Content + selected asset + selected version. Only original bytes are grantable;
 // URLs/previews/internal annotations and approval manifests never leave this adapter.
 adapters.set('studio.creative',{fields:['name','width','height'],publicFields:[],capabilities:['comment','review'],authorize:actor=>permitted(actor,'marketing.content_studio'),async read(_actor,id,tx){
  const parts=id.split('/');if(parts.length!==3||parts.some(p=>!/^[-\w]+$/.test(p)))return null;const [content,asset,version]=parts;
  const rows=await (tx||marketingDatabase()).unsafe("SELECT r.cell_values,d.definition FROM marketing_runtime.records r JOIN marketing_runtime.table_definitions d ON d.dataset_id=r.dataset_id AND d.table_name=r.table_name WHERE r.dataset_id='live' AND r.table_name='Planner' AND r.record_id=$1",[content]);if(rows.length!==1)return null;
  const headers=rows[0].definition.headers as string[];if(!headers?.includes('Prior/Status')||terminal(String(rows[0].cell_values[headers.indexOf('Prior/Status')]||'')))return null;
  const state=await loadCreative(content),found=state.state.assets.find(a=>a.id===asset)?.versions.find(v=>v.id===version);if(!found)return null;
  return {id,version:state.revision+':'+found.digest,values:{name:found.name,width:String(found.width),height:String(found.height)},shareable:true,interactive:true,files:[{id:found.id,version:found.id,digest:found.digest,key:found.original,name:found.name,contentType:'image/'+(found.name.toLowerCase().endsWith('.png')?'png':found.name.toLowerCase().endsWith('.webp')?'webp':'jpeg')}]};
 },async openFile(_actor,id,file){
  const content=id.split('/')[0];if(!file.key||!file.key.startsWith('studio-assets/'+encodeURIComponent(content)+'/')||!env.BUCKET)return null;
  const object=await env.BUCKET.get(file.key);if(!object)return null;if(object.customMetadata?.contentId!==content){await object.body.cancel();return null;}
  const bytes=await readBoundedStream(object.body,object.size);if(createHash('sha256').update(bytes).digest('hex')!==file.digest)return null;
  return {bytes,contentType:object.httpMetadata?.contentType||'application/octet-stream'};
 }});
 // Only the already-public redirect can be granted to anyone. Analytics, destination
 // metadata and associations are not part of this projection.
 adapters.set('tracking.link',{fields:['url'],publicFields:['url'],capabilities:[],authorize:async(actor,id)=>await mayIssueSharing(actor)&&/^\d+$/.test(id)&&await ownerOf(Number(id))===actor.trim().toLowerCase(),async read(actor,id){
  // A link is managed only by the person who made it, so only they can attach it to a share. The address itself is public.
  if(!/^\d+$/.test(id)||await ownerOf(Number(id))!==actor.trim().toLowerCase())return null;const row=await env.DB?.prepare('SELECT slug,active,updated_at FROM tracked_links WHERE id=?').bind(Number(id)).first<{slug:string;active:number;updated_at:string}>();if(!row?.active||!/^[-a-zA-Z0-9_]+$/.test(row.slug))return null;
  const base=process.env.TRACKING_BASE_URL;if(!base)return null;const url=new URL(base);if(url.protocol!=='https:'||url.username||url.password)return null;return {id,version:digest(row.updated_at),values:{url:new URL('/'+row.slug,url).href},shareable:true,interactive:false};
 }});
 for(const [type,adapter] of adapters){const policy=sharingInventory.records.find((r:{type:string})=>r.type===type),key=(type==='work.task'?'workspace.tasks':type==='studio.creative'?'marketing.content_studio':policy?.permission.match(/[a-z]+\.[a-z_]+/)?.[0]) as PageKey|undefined;
 adapter.route=policy?.route;adapter.canRead=async(actor,id,tx)=>{if(!await getRole(actor)||(await getProjectScope(actor))!==null)return false;if(type.startsWith('marketing.KPI ')){try{return !!await kpiRow(actor,id,type.slice(10),tx,true);}catch{return false;}}if(!key||!(await pageAccess(actor,key)).view)return false;if(type==='work.task'){const rows=await(tx||marketingDatabase()).unsafe('SELECT payload FROM work_runtime.tasks WHERE id=$1',[id]);if(rows.length!==1)return false;const task=JSON.parse(rows[0].payload);if(task.ownerEmail===actor||task.origin?.submittedBy===actor||task.approval?.reviewer===actor)return true;try{const departments=await acceptanceDepartmentsFor({kind:'human',email:actor},async()=>{const {state,properties}=await kpiSource(tx);return executeMarketingAction(state,{action:'v4.teamDirectory'},kpiOptions(properties)).result as {people:import('@/lib/team-directory').TeamIdentity[]};});return departments.includes(task.department);}catch{return false;}}return true;};
 }
 return adapters;
}
