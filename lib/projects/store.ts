import 'server-only';
import {createHash} from 'node:crypto';
import {marketingDatabase} from '@/lib/marketing/database';
import {fingerprint} from '@/lib/marketing/store.mjs';
import {changeCategoryCatalog,initialCategoryCatalog,resolveProjectCategory,type CategoryCatalog} from './category-catalog';
import {defaultProjectSettings,validateProjectSettings,type ProjectSettingsRecord} from './settings';
const KEY='LA_UNIFIED_PROJECT_SETTINGS_V1';
type State={catalog:CategoryCatalog;projects:Record<string,ProjectSettingsRecord>;catalogHistory:Array<{at:string;actor:string;requestId:string;action:string;before:CategoryCatalog['categories'];after:CategoryCatalog['categories']}>};
function decode(properties:Record<string,string>):State{if(!properties[KEY])return {catalog:initialCategoryCatalog(),projects:{},catalogHistory:[]};const state=JSON.parse(properties[KEY]) as State;if(!state.catalog||!state.projects||!Array.isArray(state.catalogHistory))throw Error('Project configuration needs review.');return state;}
export async function readProjectSettings(id:string,type:string){const sql=marketingDatabase();const [control]=await sql`select properties from marketing_runtime.datasets where id='live' and ready=true`;if(!control)throw Error('Project storage unavailable.');const state=decode(control.properties);const category=resolveProjectCategory(type,undefined,state.catalog).category?.id||'';return {catalog:state.catalog,record:state.projects[id]||{revision:0,settings:defaultProjectSettings(category),history:[]}};}
/** Existing dataset lock, receipts and audit journal; no parallel project table or source row rewrite. */
export async function writeProjectSettings(id:string,type:string,body:Record<string,unknown>,actor:string,admin:boolean){
 const adding=body.action==='catalog'&&(body.change as {action?:unknown}|undefined)?.action==='add';
 if(body.action==='catalog'&&!admin&&!adding)throw Error('Category administration requires an Owner or Admin.');
 const requestId=body.requestId;if(typeof requestId!=='string'||!/^[-a-zA-Z0-9._:]{8,100}$/.test(requestId))throw Error('A permanent request ID is required.');
 const sql=marketingDatabase(),hash=fingerprint({id,type,body,actor}),receiptId='project-settings:'+requestId;
 return sql.begin(async tx=>{
  await tx`set local lock_timeout='5s'`;await tx`set local statement_timeout='20s'`;
  const [control]=await tx`select properties,ready,writes_enabled from marketing_runtime.datasets where id='live' for update`;
  if(!control?.ready||!control.writes_enabled)throw Error('Project saves are temporarily unavailable. Keep this request.');
  const [receipt]=await tx`select actor,fingerprint,result from marketing_runtime.receipts where dataset_id='live' and request_id=${receiptId}`;
  if(receipt){if(receipt.actor!==actor||receipt.fingerprint!==hash)throw Error('Retry the original project save unchanged.');return receipt.result;}
  // Revalidate identity inside the same transaction; the HTTP check alone is insufficient.
  const matches=await tx`select record_id from marketing_runtime.records where dataset_id='live' and table_name='Project' and record_id=${id}`;
  if(matches.length!==1)throw Error('Project unavailable or duplicated.');
  const state=decode(control.properties),at=new Date().toISOString();let result;
  if(body.action==='catalog'){
   if(!admin&&!adding)throw Error('Category administration requires an Owner or Admin.');
   if(!body.change||typeof body.change!=='object'||(body.change as {requestId?:unknown}).requestId!==requestId)throw Error('Use the original category request ID.');
   const before=structuredClone(state.catalog);state.catalog=changeCategoryCatalog(state.catalog,body.change as Parameters<typeof changeCategoryCatalog>[1],{email:actor,role:admin?'Admin':'Editor'});
   state.catalogHistory.push({at,actor,requestId,action:String((body.change as {action?:unknown}).action),before:before.categories,after:structuredClone(state.catalog.categories)});result={catalog:state.catalog};
  }else if(body.action==='save'){
   const category=resolveProjectCategory(type,undefined,state.catalog).category?.id||'';
   const before=state.projects[id]||{revision:0,settings:defaultProjectSettings(category),history:[]};
   if(!Number.isInteger(body.revision)||body.revision!==before.revision)throw Error('Project details changed. Refresh before saving.');
   const settings=validateProjectSettings(body.settings,state.catalog,before.settings);
   const record:ProjectSettingsRecord={revision:before.revision+1,settings,history:[...before.history,{at,actor,requestId,before:before.settings,after:settings}]};
   state.projects[id]=record;result={record,catalog:state.catalog};
  }else throw Error('Unknown project action.');
  const encoded=JSON.stringify(state);if(encoded.length>4000000)throw Error('Project configuration history needs an archival review. Existing history is retained.');
  await tx`update marketing_runtime.datasets set properties=${tx.json({...control.properties,[KEY]:encoded})},updated_at=now() where id='live'`;
  await tx`insert into marketing_runtime.receipts(dataset_id,request_id,actor,fingerprint,result) values('live',${receiptId},${actor},${hash},${tx.json(result)})`;
  await tx`insert into marketing_runtime.audit(dataset_id,request_id,actor,action,changes) values('live',${receiptId},${actor},${'project.settings.'+body.action},${tx.json([{project:id,configurationDigest:createHash('sha256').update(encoded).digest('hex')}])})`;
  return result;
 });
}

export async function readCategoryCatalog(){const sql=marketingDatabase();const [control]=await sql`select properties from marketing_runtime.datasets where id='live' and ready=true`;if(!control)throw Error('Project storage unavailable.');return decode(control.properties).catalog;}
/** A category change made from a department's Projects page, outside any one project. Same lock, receipts and audit as project saves. */
export async function writeCategoryCatalog(change:Record<string,unknown>,actor:string,admin:boolean){
 const requestId=change.requestId;if(typeof requestId!=='string'||!/^[-a-zA-Z0-9._:]{8,100}$/.test(requestId))throw Error('A permanent request ID is required.');
 if(!admin&&change.action!=='add')throw Error('Category administration requires an Owner or Admin.');
 const sql=marketingDatabase(),hash=fingerprint({change,actor}),receiptId='project-categories:'+requestId;
 return sql.begin(async tx=>{
  await tx`set local lock_timeout='5s'`;await tx`set local statement_timeout='20s'`;
  const [control]=await tx`select properties,ready,writes_enabled from marketing_runtime.datasets where id='live' for update`;
  if(!control?.ready||!control.writes_enabled)throw Error('Project saves are temporarily unavailable. Keep this request.');
  const [receipt]=await tx`select actor,fingerprint,result from marketing_runtime.receipts where dataset_id='live' and request_id=${receiptId}`;
  if(receipt){if(receipt.actor!==actor||receipt.fingerprint!==hash)throw Error('Retry the original category change unchanged.');return receipt.result;}
  const state=decode(control.properties),at=new Date().toISOString(),before=structuredClone(state.catalog);
  state.catalog=changeCategoryCatalog(state.catalog,change as Parameters<typeof changeCategoryCatalog>[1],{email:actor,role:admin?'Admin':'Editor'});
  state.catalogHistory.push({at,actor,requestId,action:String(change.action),before:before.categories,after:structuredClone(state.catalog.categories)});
  const result={catalog:state.catalog},encoded=JSON.stringify(state);if(encoded.length>4000000)throw Error('Project configuration history needs an archival review. Existing history is retained.');
  await tx`update marketing_runtime.datasets set properties=${tx.json({...control.properties,[KEY]:encoded})},updated_at=now() where id='live'`;
  await tx`insert into marketing_runtime.receipts(dataset_id,request_id,actor,fingerprint,result) values('live',${receiptId},${actor},${hash},${tx.json(result)})`;
  await tx`insert into marketing_runtime.audit(dataset_id,request_id,actor,action,changes) values('live',${receiptId},${actor},${'project.categories.'+String(change.action)},${tx.json([{configurationDigest:createHash('sha256').update(encoded).digest('hex')}])})`;
  return result;
 });
}

export async function projectSettingsIndex(projects:Array<{id:string;type:string}>){
 const sql=marketingDatabase();const [control]=await sql`select properties from marketing_runtime.datasets where id='live' and ready=true`;if(!control)throw Error('Project storage unavailable.');
 const state=decode(control.properties);return {categories:state.catalog.categories,settings:Object.fromEntries(projects.map(project=>[project.id,state.projects[project.id]?.settings||defaultProjectSettings(resolveProjectCategory(project.type,undefined,state.catalog).category?.id||'')]))};
}
