import {recordSourceOwnership} from '../ownership/policy.mjs';
import {createHmac,timingSafeEqual,createHash} from 'node:crypto';
import {loadMarketingState,marketingReadScope} from './read-scope.mjs';
import {executeMarketingAction} from './engine.mjs';
import {oneRead,versionedCache} from '../shared-cache.mjs';
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const fingerprint=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const readActions=new Set(['read','readAsset','getSheetSchema','readCalendar','apiDiagnostics','readTable','dropdownDiagnostics','v4.studio','v4.teamDirectory','v4.validateRecord','v3.capabilities','v3.schema','v3.readRecords','v3.overview','ideas.read','ideas.capabilities','kpi.permissions','kpi.getAccess','kpi.getProject','kpi.listProjects','kpi.getHistory','kpi.records.list','kpi.records.history','kpi.capabilities','kpi.getSchema','kpi.getDashboard']);
const ugcReads=new Set(['getCapabilities','getOverview','getCreators','getCreator','getCollaborations','getCollaboration','getDeliverables','getAssessments','getHistory','getGuidelines','getSettings','calculateEligibility','createRelationshipTicket','getCreatorReport']);
export const isReadAction=action=>readActions.has(action)||(String(action).startsWith('ugc.')&&ugcReads.has(action.slice(4)));
export class MarketingDatabaseError extends Error{constructor(message,status=503){super(message);this.status=status;}}
// One page request often asks for the same tables several times (a dashboard asks once per project). Within a
// single request those reads share one load. Each read works on its own copy, and any save in the request throws
// the shared load away. Between requests the tables are kept in memory with the time of the last save: every
// request asks the database for that time first (one short row) and reads the tables again only when it moved,
// so nobody is shown older data than before. Requests that find it moved together share one read.
const requestLoads=new WeakMap(),keptLoads=versionedCache({entries:4,age:300000});
const lastSave=async sql=>{const [row]=await sql`select updated_at::text as version from marketing_runtime.datasets where id='live' and ready=true`;return row?.version||'';};
async function sharedState(sql,key,read){
 const version=await lastSave(sql);if(!version)return read();
 const kept=keptLoads.get('*',version)||keptLoads.get(key,version);if(kept)return kept;
 return oneRead('marketing:'+key+'@'+version,async()=>{const loaded=await read();if(loaded.version)keptLoads.set(key,loaded.version,loaded);return loaded;});
}
function sharedLoads(){const ctx=Reflect.get(globalThis,Symbol.for('__cloudflare-context__'))?.ctx;if(!ctx||typeof ctx!=='object')return;let loads=requestLoads.get(ctx);if(!loads)requestLoads.set(ctx,loads=new Map());return loads;}
export async function marketingCall(sql,body,{calculateKpis,relationshipSecret,createdProjectSettings,applyProjectPolicy,ownerKpi,siteAdmin}={}){
 if(body.action==='v4.writeRecord'&&!body.id&&body.expectedValues&&Object.keys(body.expectedValues).length)throw new MarketingDatabaseError('This existing record has no permanent ID. Restore its proven identity before editing.',409);
 const read=isReadAction(body.action),publicWrite=body.action==='ugc.submitCreatorReport';
 if(publicWrite&&!/^[a-f0-9]{64}$/i.test(String(body.reportingToken||'')))throw new MarketingDatabaseError('Invalid reporting credential.',403);
 const relation=body.action==='v4.relationship'?body.ticket?.payload?.request:null;
 if(body.action==='v4.relationship'){
  const ticket=body.ticket,p=ticket?.payload;if(!p||!relationshipSecret||!Number.isFinite(p.expires)||p.expires<Date.now())throw new MarketingDatabaseError('Relationship authorization expired or invalid.',403);
  const expected=createHmac('sha256',relationshipSecret).update(JSON.stringify(canonical(p))).digest('base64url'),signature=String(ticket.signature||'');if(!/^[A-Za-z0-9_-]{43}$/.test(signature)||signature.length!==expected.length||!timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))throw new MarketingDatabaseError('Relationship authorization expired or invalid.',403);
 }
 const actor=publicWrite?'Creator:'+fingerprint(String(body.reportingToken)):String(relation?.actor||body.userEmail||body.actorEmail||body.actor||body.currentUserEmail||''),request=(String(body.action).startsWith('ugc.')?'ugc:':'')+String(relation?.requestId||body.requestId||'');
 if(!read&&!publicWrite&&!/^\S+@\S+\.\S+$/.test(actor))throw new MarketingDatabaseError('Authenticated actor required',403);
 if(!read&&(!String(relation?.requestId||body.requestId||'')||request.length>200))throw new MarketingDatabaseError('A permanent request ID is required',400);
 const loads=sharedLoads();
 if(read&&loads&&!publicWrite){
  const scope=marketingReadScope(body),key=scope?[...scope].sort().join('|'):'*';
  let load=loads.get('*')||loads.get(key);
  if(!load){load=sharedState(sql,key,()=>sql.begin('isolation level repeatable read',async tx=>{await tx`set local statement_timeout='20s'`;await tx`set local lock_timeout='5s'`;const [control]=await tx`select *,updated_at::text as version from marketing_runtime.datasets where id='live'`;if(!control?.ready)throw new MarketingDatabaseError('Marketing migration is being verified. Your records are retained.');return {version:control.version,properties:control.properties,state:await loadMarketingState(tx,body,true)};}));loads.set(key,load);load.catch(()=>{if(loads.get(key)===load)loads.delete(key);});}
  const loaded=await load,properties=structuredClone(loaded.properties);let state=structuredClone(loaded.state);
  if(applyProjectPolicy)state=applyProjectPolicy(state,properties,body,true);
  try{return executeMarketingAction(state,body,{ownerKpi,siteAdmin,properties,calculateKpis,relationshipSecret}).result;}catch(e){throw new MarketingDatabaseError(e.message,/Concurrent|changed|already used|reused/i.test(e.message)?409:400);}
 }
 if(!read)loads?.clear();
 return sql.begin(read?'isolation level repeatable read':'isolation level read committed',async tx=>{
  await tx`set local statement_timeout='20s'`;await tx`set local lock_timeout='5s'`;
  const [control]=read?await tx`select * from marketing_runtime.datasets where id='live'`:await tx`select * from marketing_runtime.datasets where id='live' for update`;
  if(!control?.ready)throw new MarketingDatabaseError('Marketing migration is being verified. Your records are retained.');
  if(!read&&!control.writes_enabled)throw new MarketingDatabaseError('Marketing saves are paused for the migration. Keep the original request.');
  const hash=fingerprint(relation?{action:body.action,request:relation}:body);
  let state=await loadMarketingState(tx,body,read);
  if(applyProjectPolicy)state=applyProjectPolicy(state,control.properties,body,read);
  if(publicWrite)executeMarketingAction(state,{action:'ugc.getCreatorReport',reportingToken:body.reportingToken},{properties:control.properties,calculateKpis,relationshipSecret});
  if(!read&&String(body.action).startsWith('ugc.')&&!publicWrite)executeMarketingAction(state,{action:'ugc.getCapabilities',userEmail:body.userEmail},{siteAdmin,properties:control.properties,relationshipSecret});
  if(!read){const [prior]=await tx`select actor,fingerprint,result from marketing_runtime.receipts where dataset_id='live' and request_id=${request}`;if(prior){if(prior.actor!==actor||prior.fingerprint!==hash)throw new MarketingDatabaseError('Request ID reused with different data',409);return prior.result;}}
  let operation;try{operation=executeMarketingAction(state,body,{ownerKpi,siteAdmin,properties:control.properties,calculateKpis,relationshipSecret});}catch(e){throw new MarketingDatabaseError(e.message,/Concurrent|changed|already used|reused/i.test(e.message)?409:400);}
  if(read)return operation.result;
  if(createdProjectSettings)createdProjectSettings(operation,body);
  const changes=[];
  for(const [name,t]of Object.entries(operation.state)){const {rows,...definition}=t,{rows:oldRows=[],...oldDef}=state[name]||{};
   if(JSON.stringify(definition)!==JSON.stringify(oldDef))await tx`insert into marketing_runtime.table_definitions(dataset_id,table_name,definition) values('live',${name},${tx.json(definition)}) on conflict(dataset_id,table_name) do update set definition=excluded.definition`;
   for(let i=0;i<rows.length;i++)if(JSON.stringify(rows[i])!==JSON.stringify(oldRows[i]))changes.push({dataset_id:'live',table_name:name,source_position:i,record_id:String(rows[i][(t.schema?.fields.find(f=>f.id)?.column||1)-1]??''),cell_values:rows[i]});
  }
  for(let start=0;start<changes.length;start+=50){const batch=changes.slice(start,start+50).map(c=>({...c,cell_values:tx.json(c.cell_values)}));await tx`insert into marketing_runtime.records ${tx(batch,'dataset_id','table_name','source_position','record_id','cell_values')} on conflict(dataset_id,table_name,source_position) do update set record_id=excluded.record_id,cell_values=excluded.cell_values,revision=marketing_runtime.records.revision+1`;}
  await recordSourceOwnership(tx,{system:'Marketing',before:state,after:operation.state,actor,requestId:request,requester:body.ownershipRequester});
  await tx`update marketing_runtime.datasets set properties=${tx.json(operation.properties)},updated_at=now() where id='live'`;
  await tx`insert into marketing_runtime.receipts(dataset_id,request_id,actor,fingerprint,result) values('live',${request},${actor},${hash},${tx.json(operation.result)})`;
  await tx`insert into marketing_runtime.audit(dataset_id,request_id,actor,action,changes) values('live',${request},${actor},${String(body.action)},${tx.json(changes.map(c=>({table:c.table_name,position:c.source_position,record:c.record_id})))})`;
  return operation.result;
 }).finally(()=>{if(!read)loads?.clear();});
}
