import {recordSourceOwnership} from '../ownership/policy.mjs';
import {createHash} from 'node:crypto';
import {canonicalRow} from './database-versions.mjs';
import {executeDatabaseAction} from './database-engine.mjs';
export class SalesDatabaseError extends Error {constructor(message,status=503){super(message);this.status=status;}}
const readAction=action=>['read','ai.source'].includes(action);
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
export function requestFingerprint(body){return createHash('sha256').update(JSON.stringify(canonical(body))).digest('hex');}
// Short shared copy of the loaded dataset for reads. Only the stored rows are shared: every read still
// runs the contract for its own actor and role, so what each person may see is decided per request.
// Writes never use it; a write clears it here, and a caller that has just saved passes {fresh:true}
// because another server instance may still hold the older copy until it expires.
const readCache=new Map();
// Two more savings on top of that copy, both only for as long as it lives:
// - people opening pages at the same moment wait for one load of the dataset instead of each starting their own;
// - an answer already worked out from this copy for the same person, role and request is handed out again
//   instead of recalculating the whole dataset. It is kept as text, so no two requests share an object.
const loading=new Map(),MAX_ANSWERS=60;
function answer(hit,body){const key=requestFingerprint(body),kept=hit.answers.get(key);if(kept!==undefined)return JSON.parse(kept);const result=executeDatabaseAction(hit.state,body,{properties:hit.properties}).result;if(hit.answers.size<MAX_ANSWERS)hit.answers.set(key,JSON.stringify(result));return result;}
export const readCacheMs=()=>{const n=Number(process.env.SALES_READ_CACHE_MS??5000);return Number.isFinite(n)?Math.min(Math.max(n,0),30000):5000;};
export function clearReadCache(datasetId){if(datasetId){readCache.delete(datasetId);loading.delete(datasetId);}else{readCache.clear();loading.clear();}}
const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);for(const v of Object.values(value))freeze(v);}return value;};
export async function databaseCall(sql,datasetId,body,{fresh=false,now=Date.now}={}){
 if(!/^[a-zA-Z0-9_-]{1,80}$/.test(datasetId))throw new SalesDatabaseError('Sales dataset is not configured');
 const read=readAction(body.action),ttl=readCacheMs();
 if(!read)readCache.delete(datasetId);
 else if(ttl&&!fresh){
  const kept=()=>{const hit=readCache.get(datasetId);if(!hit||now()-hit.at>=ttl)return undefined;try{return {result:answer(hit,body)};}catch(e){if(e instanceof TypeError){readCache.delete(datasetId);return undefined;}throw new SalesDatabaseError(e.message,e.status||400);}};
  let found=kept();if(found)return found.result;
  const other=loading.get(datasetId);if(other){await other.catch(()=>{});found=kept();if(found)return found.result;}
 }
 const load=databaseTransaction(sql,datasetId,body,read,(state,properties)=>{if(ttl)readCache.set(datasetId,{at:now(),state:freeze(state),properties:freeze(structuredClone(properties)),answers:new Map()});});
 if(!read){try{return await load;}finally{readCache.delete(datasetId);}}
 const mine=load.finally(()=>{if(loading.get(datasetId)===mine)loading.delete(datasetId);});
 if(ttl)loading.set(datasetId,mine);
 return mine;
}
async function databaseTransaction(sql,datasetId,body,read,loaded){
 return sql.begin(read?'isolation level repeatable read':'isolation level read committed',async tx=>{
  await tx`set local statement_timeout='20s'`;await tx`set local lock_timeout='5s'`;
  const datasets=read?await tx`select * from sales_runtime.datasets where id=${datasetId}`:await tx`select * from sales_runtime.datasets where id=${datasetId} for update`;
  const dataset=datasets[0];if(!dataset?.ready)throw new SalesDatabaseError('Sales database is awaiting validation');
  if(!read&&!dataset.writes_enabled)throw new SalesDatabaseError('Sales database writes are paused for migration');
  const fingerprint=requestFingerprint(body);
  if(!read&&body.requestId){const prior=(await tx`select actor,fingerprint,result from sales_runtime.write_receipts where dataset_id=${datasetId} and request_id=${body.requestId}`)[0];if(prior){if(prior.actor!==body.actor||prior.fingerprint!==fingerprint)throw new SalesDatabaseError('Request ID reused with different data',409);return prior.result;}}
  const definitions=await tx`select table_name,definition from sales_runtime.table_definitions where dataset_id=${datasetId}`;
  const stored=await tx`select table_name,source_position,cell_values,revision from sales_runtime.records where dataset_id=${datasetId} order by table_name,source_position`;
  const state=Object.fromEntries(definitions.map(t=>[t.table_name,{...t.definition,rows:[],rowRevisions:[]}]));
  for(const r of stored){const table=state[r.table_name];if(!table)throw new SalesDatabaseError('Incomplete sales dataset');table.rows[r.source_position]=r.cell_values;table.rowRevisions[r.source_position]=r.revision;}
  for(const t of Object.values(state))for(let i=0;i<t.rows.length;i++)t.rows[i]??=Array(t.headers.length).fill('');
  if(read)loaded(state,dataset.properties??{});
  let operation;try{operation=executeDatabaseAction(state,body,{properties:dataset.properties});}catch(e){throw new SalesDatabaseError(e.message,e.status||400);}
  if(read)return operation.result;
  // No network or external side effects occur inside this transaction.
  const changes=[];
  for(const [name,table] of Object.entries(operation.state))for(let i=0;i<table.rows.length;i++){const row=canonicalRow(table.rows[i]);if(JSON.stringify(row)!==JSON.stringify(state[name].rows[i]&&canonicalRow(state[name].rows[i])))changes.push({dataset_id:datasetId,table_name:name,source_position:i,record_id:String(row[0]??''),cell_values:tx.json(row),revision:Number(state[name].rowRevisions?.[i]||0)+1});}
  if(changes.length)await tx`insert into sales_runtime.records ${tx(changes,'dataset_id','table_name','source_position','record_id','cell_values','revision')} on conflict(dataset_id,table_name,source_position) do update set record_id=excluded.record_id,cell_values=excluded.cell_values,revision=excluded.revision`;
  await recordSourceOwnership(tx,{system:'Sales & Operations',datasetId,before:state,after:operation.state,actor:body.actor,requestId:body.requestId,requester:body.ownershipRequester});
  if(JSON.stringify(operation.properties)!==JSON.stringify(dataset.properties))await tx`update sales_runtime.datasets set properties=${tx.json(operation.properties)} where id=${datasetId}`;
  if(body.requestId)await tx`insert into sales_runtime.write_receipts(dataset_id,request_id,actor,fingerprint,result) values(${datasetId},${body.requestId},${body.actor},${fingerprint},${tx.json(operation.result)})`;
  return operation.result;
 });
}
