import {randomUUID} from 'node:crypto';
import {marketingDatabase} from './database';
import {fingerprint,marketingCall} from './store.mjs';
import {calculateWorkspace} from '../kpi/calculate';
class RolledBack extends Error{constructor(readonly report:Record<string,boolean>){super('Expected verification rollback');}}
/** Exercise the actual application login/transaction path. No business write commits. */
export async function verifyMarketingDatabase(actor:string){
 const sql=marketingDatabase();let selected:{position:number;values:unknown[]}|undefined;let ugcSelected:{position:number;values:unknown[]}|undefined;
 const request='migration_probe_'+randomUUID();
 let report:Record<string,boolean>;
 try{await sql.begin(async tx=>{
  const defs=await tx`select table_name,definition from marketing_runtime.table_definitions where dataset_id='live' and table_name in ('Tracker','Planner')`,headers=defs.find(d=>d.table_name==='Tracker')?.definition.headers as string[]|undefined;
  if(!headers)throw Error('Task definition unavailable');const fields=['Task ID','Task Description','Related Record Type','Content Reference / Planner Row','Status'];if(fields.some(f=>!headers.includes(f)))throw Error('Task definition changed');
  const rows=await tx`select source_position,cell_values from marketing_runtime.records where dataset_id='live' and table_name='Tracker' order by source_position`,parents=await tx`select record_id from marketing_runtime.records where dataset_id='live' and table_name='Planner'`,ids=new Set(parents.map(p=>p.record_id));
  const found=rows.find(r=>r.cell_values[headers.indexOf('Related Record Type')]==='Content'&&ids.has(r.cell_values[headers.indexOf('Content Reference / Planner Row')])&&r.cell_values[headers.indexOf('Task ID')]);if(!found)throw Error('No existing linked task is available to verify');
  selected={position:found.source_position,values:found.cell_values};
  const body={action:'v4.writeRecord',sheet:'Tracker',id:String(found.cell_values[headers.indexOf('Task ID')]),changes:{'Task Description':String(found.cell_values[headers.indexOf('Task Description')])},expectedValues:{Status:String(found.cell_values[headers.indexOf('Status')])},actorEmail:actor,requestId:request};
  const adapter={begin:async(_isolation:string,fn:(tx:unknown)=>Promise<unknown>)=>fn(tx)};
  const first=await marketingCall(adapter,body,{calculateKpis:calculateWorkspace}),second=await marketingCall(adapter,body,{calculateKpis:calculateWorkspace});if(fingerprint(first)!==fingerprint(second))throw Error('Retry result differed');
  let changedPayloadRejected=false,staleRejected=false;
  try{await marketingCall(adapter,{...body,changes:{'Task Description':'Different verification payload'}},{calculateKpis:calculateWorkspace});}catch(e){changedPayloadRejected=e instanceof Error&&/different data/.test(e.message);}
  try{await marketingCall(adapter,{...body,requestId:request+'_stale',expectedValues:{Status:'__verification_stale__'}},{calculateKpis:calculateWorkspace});}catch(e){staleRejected=e instanceof Error&&/Concurrent/.test(e.message);}
  if(!changedPayloadRejected||!staleRejected)throw Error('Save conflict boundary failed');
  const [ugcDef]=await tx`select definition from marketing_runtime.table_definitions where dataset_id='live' and table_name='UGC:Creators'`,ugcRows=await tx`select source_position,cell_values from marketing_runtime.records where dataset_id='live' and table_name='UGC:Creators' order by source_position`;
  const ugcHeaders=ugcDef?.definition.headers as string[]|undefined;if(!ugcHeaders)throw Error('UGC migration is incomplete');const ugc=ugcRows.find(r=>r.cell_values[ugcHeaders.indexOf('Creator ID')]&&r.cell_values[ugcHeaders.indexOf('Updated At')]);if(!ugc)throw Error('Existing UGC record unavailable');ugcSelected={position:ugc.source_position,values:ugc.cell_values};
  const ugcBody={action:'ugc.updateCreator',userEmail:actor,creatorId:String(ugc.cell_values[ugcHeaders.indexOf('Creator ID')]),data:{name:String(ugc.cell_values[ugcHeaders.indexOf('Creator Name')])},expectedUpdatedAt:ugc.cell_values[ugcHeaders.indexOf('Updated At')]?.$date||String(ugc.cell_values[ugcHeaders.indexOf('Updated At')]),requestId:request+'_ugc'};
  const ugcFirst=await marketingCall(adapter,ugcBody),ugcReplay=await marketingCall(adapter,ugcBody);if(fingerprint(ugcFirst)!==fingerprint(ugcReplay))throw Error('UGC retry result differed');
  throw new RolledBack({read:true,writeRolledBack:true,exactReplay:true,changedPayloadRejected,staleRejected,ugcWriteRolledBack:true,ugcExactReplay:true});
 });throw Error('Verification transaction unexpectedly committed');}catch(e){if(!(e instanceof RolledBack))throw e;report=e.report;}
 const [after]=await sql`select cell_values from marketing_runtime.records where dataset_id='live' and table_name='Tracker' and source_position=${selected!.position}`,receipts=await sql`select request_id from marketing_runtime.receipts where dataset_id='live' and request_id in (${request},${request+'_stale'})`;
 if(JSON.stringify(after?.cell_values)!==JSON.stringify(selected!.values)||receipts.length)throw Error('Rollback did not preserve the original record');
 const [ugcAfter]=await sql`select cell_values from marketing_runtime.records where dataset_id='live' and table_name='UGC:Creators' and source_position=${ugcSelected!.position}`,ugcReceipts=await sql`select request_id from marketing_runtime.receipts where dataset_id='live' and request_id=${'ugc:'+request+'_ugc'}`;if(JSON.stringify(ugcAfter?.cell_values)!==JSON.stringify(ugcSelected!.values)||ugcReceipts.length)throw Error('UGC rollback did not preserve original record');
 const concurrent=await Promise.all(Array.from({length:6},()=>sql.unsafe('select 1 as verified')));if(concurrent.some(r=>r[0]?.verified!==1))throw Error('Concurrent database reads did not finish correctly');
 return {ok:true,...report,concurrentReadsCompleted:true,originalRecordPreserved:true,verificationReceiptsRetained:false};
}
