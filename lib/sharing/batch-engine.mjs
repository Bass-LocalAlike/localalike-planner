import {normalizeSharedView} from './view-settings.mjs';
import {createHash,randomUUID,randomBytes} from 'node:crypto';
export const SHARE_BATCH_SIZE=30;
const hash=s=>createHash('sha256').update(s).digest('hex');
const stable=x=>JSON.stringify((function sort(v){return Array.isArray(v)?v.map(sort):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])])):v;})(x));
/** The private draft is not a grant until finish; retries never add another item or token. */
export function batchCreation({transaction,q,rate,canIssue,prepare,audit,encrypt,decrypt,now,safeView,Error:Failure}){
 const draft=async(tx,issuer,id)=>{if(!await canIssue(issuer))throw new Failure(403);const [g]=await q(tx,'SELECT * FROM collaboration_runtime.grants WHERE id=$1 AND issuer=$2 FOR UPDATE',[id,issuer]);if(!g||g.revoked_at||Date.parse(g.expires_at)<=now()||!g.expected_items)throw new Failure(404);return g;};
 return {
 async beginCreate(issuer,input){return transaction('create-begin',issuer,async tx=>{
  await rate(tx,'issue:'+issuer,20);
  if(!await canIssue(issuer))throw new Failure(403);
  if(typeof input?.requestId!=='string'||!input.requestId||input.requestId.length>160||!Number.isSafeInteger(input.total)||input.total<1||!/^[a-f0-9]{64}$/.test(input.selectionHash||''))throw new Failure(400);
  const recipients=[...new Set((Array.isArray(input.recipients)?input.recipients:[]).map(v=>typeof v==='string'?v.trim().toLowerCase():''))];
  const fingerprint=hash(stable({audience:input.audience,recipients,capabilities:input.capabilities,expiresAt:input.expiresAt,viewSettings:normalizeSharedView(input.viewSettings),total:input.total,selectionHash:input.selectionHash}));
  await q(tx,'SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['issue:'+issuer+':'+input.requestId]);
  const [prior]=await q(tx,'SELECT * FROM collaboration_runtime.grants WHERE issuer=$1 AND request_id=$2 FOR UPDATE',[issuer,input.requestId]);
  if(prior){if(prior.fingerprint!==fingerprint||prior.revoked_at||Date.parse(prior.expires_at)<=now())throw new Failure(409);return {id:prior.id,received:Number(prior.staged_items),published:prior.published};}
  const {g}=await prepare(issuer,input,tx);if(input.items.length>input.total)throw new Failure(400);
  const token=randomBytes(32).toString('hex');
  await q(tx,'INSERT INTO collaboration_runtime.grants(id,token_hash,issuer,audience,recipients,capabilities,expires_at,request_id,fingerprint,encrypted_token,view_settings,published,expected_items,selection_hash) VALUES($1,$2,$3,$4,$5::text::jsonb,$6::text::jsonb,$7,$8,$9,$10,$11::text::jsonb,false,$12,$13)',[g.id,hash(token),issuer,g.audience,JSON.stringify(recipients),JSON.stringify(g.capabilities),input.expiresAt,input.requestId,fingerprint,await encrypt(token),JSON.stringify(normalizeSharedView(input.viewSettings)),input.total,input.selectionHash]);
  await audit(tx,g.id,issuer,'creation-started');return {id:g.id,received:0,published:false};
 });},
 async appendCreate(issuer,input){return transaction('create-batch',issuer,async tx=>{
  await rate(tx,'creation-batch:'+issuer,120);
  const g=await draft(tx,issuer,input?.id),offset=input.offset;
  if(!Number.isSafeInteger(offset)||offset<0||!Array.isArray(input.items)||!input.items.length||input.items.length>SHARE_BATCH_SIZE)throw new Failure(400);
  const fingerprint=hash(stable(input.items)),[prior]=await q(tx,'SELECT fingerprint FROM collaboration_runtime.creation_batches WHERE grant_id=$1 AND batch_offset=$2',[g.id,offset]);
  if(prior){if(prior.fingerprint!==fingerprint)throw new Failure(409);return {received:Number(g.staged_items),replayed:true};}
  if(g.published||offset!==Number(g.staged_items)||offset+input.items.length>Number(g.expected_items))throw new Failure(409);
  const {items}=await prepare(issuer,{audience:g.audience,recipients:g.recipients,confirmPublic:g.audience==='link',capabilities:g.capabilities,expiresAt:g.expires_at,items:input.items},tx);
  const duplicate=await q(tx,'SELECT id FROM collaboration_runtime.items WHERE grant_id=$1 AND (record_type,record_id) IN (SELECT x.type,x.id FROM jsonb_to_recordset($2::text::jsonb) AS x(type text,id text)) LIMIT 1',[g.id,JSON.stringify(input.items.map(({type,id})=>({type,id})))]);if(duplicate.length)throw new Failure(400);
  for(const i of items)await q(tx,'INSERT INTO collaboration_runtime.items(id,grant_id,record_type,record_id,fields,mode,version,snapshot,files) VALUES($1,$2,$3,$4,$5::text::jsonb,$6,$7,$8::text::jsonb,$9::text::jsonb)',[i.id,g.id,i.record_type,i.record_id,JSON.stringify(i.fields),i.mode,i.version,i.snapshot===null?null:JSON.stringify(i.snapshot),JSON.stringify(i.files)]);
  await q(tx,'INSERT INTO collaboration_runtime.creation_batches(grant_id,batch_offset,fingerprint,request_items) VALUES($1,$2,$3,$4::text::jsonb)',[g.id,offset,fingerprint,JSON.stringify(input.items)]);
  const received=offset+items.length;await q(tx,'UPDATE collaboration_runtime.grants SET staged_items=$2 WHERE id=$1',[g.id,received]);await audit(tx,g.id,issuer,'creation-batch');return {received};
 });},
 async finishCreate(issuer,id){return transaction('create-finish',issuer,async tx=>{
  const g=await draft(tx,issuer,id);
  if(Number(g.staged_items)!==Number(g.expected_items))throw new Failure(409);
  const chunks=await q(tx,'SELECT request_items FROM collaboration_runtime.creation_batches WHERE grant_id=$1 ORDER BY batch_offset',[id]),manifest=chunks.flatMap(c=>c.request_items);
  if(manifest.length!==Number(g.expected_items)||hash(stable(manifest))!==g.selection_hash)throw new Failure(409);
  const [{total}]=await q(tx,'SELECT count(*)::int AS total FROM collaboration_runtime.items WHERE grant_id=$1',[id]);if(total!==Number(g.expected_items))throw new Failure(409);
  if(!g.published){const fields=await q(tx,'SELECT fields,record_type,record_id FROM collaboration_runtime.items WHERE grant_id=$1',[id]);await q(tx,'UPDATE collaboration_runtime.grants SET published=true,view_settings=$2::text::jsonb WHERE id=$1',[id,JSON.stringify(safeView(g.view_settings,fields))]);await audit(tx,id,issuer,'created');}
  return {id,token:await decrypt(g.encrypted_token),expiresAt:g.expires_at};
 });}
 };
}
