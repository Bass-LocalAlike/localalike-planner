import 'server-only';
import {env} from 'cloudflare:workers';
import {creativeDb} from '../creative-store';
import {emptyCreative,type CreativeState} from '../creative-model';
import type {Destination} from '../destinations';
import {publishingDb} from './database';
import type {PublishingCheckpoint,PublishingPayload} from './model';

/** Deletes only after all saved destinations have publication evidence and a full retention day. */
export async function cleanupPublishedMedia(now=Date.now()){
 if(!env.BUCKET)return;
 const db=await creativeDb();await publishingDb();
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_media_cleanup (content_id TEXT PRIMARY KEY, keys_json TEXT NOT NULL, queued_at TEXT NOT NULL, deleted_at TEXT)').run();
 const exists=await db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='studio_destinations'").first();
 if(!exists)return;
 const rows=await db.prepare(`SELECT c.content_id,c.revision,c.state_json,d.revision AS destination_revision,d.versions
 FROM studio_creative c JOIN studio_destinations d ON d.content_id=c.content_id
 WHERE NOT EXISTS(SELECT 1 FROM studio_media_cleanup q WHERE q.content_id=c.content_id AND q.deleted_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM studio_publishing p WHERE p.content_id=c.content_id AND p.status NOT IN ('published','cancelled'))
 AND NOT EXISTS(SELECT 1 FROM json_each(d.versions) v WHERE COALESCE((SELECT json_extract(p.checkpoint_json,'$.publishedAt') FROM studio_publishing p WHERE p.content_id=c.content_id AND p.status='published' AND json_extract(p.payload_json,'$.destinationId')=json_extract(v.value,'$.id') AND json_extract(p.checkpoint_json,'$.permalink') IS NOT NULL LIMIT 1),CASE WHEN json_extract(v.value,'$.manualPosted')=1 AND json_extract(v.value,'$.liveUrl')<>'' THEN json_extract(v.value,'$.publishedAt') END,'9999-12-31T00:00:00.000Z')>?)
 AND (json_array_length(json_extract(c.state_json,'$.assets'))+COALESCE(json_array_length(json_extract(c.state_json,'$.archived')),0))>0 ORDER BY c.updated_at LIMIT 20`).bind(new Date(now-86400000).toISOString()).all<{content_id:string;revision:number;state_json:string;destination_revision:number;versions:string}>();
 for(const row of rows.results){
  const destinations=JSON.parse(row.versions) as Destination[];
  if(!destinations.length)continue;
  const jobs=(await db.prepare('SELECT status,payload_json,checkpoint_json FROM studio_publishing WHERE content_id=?').bind(row.content_id).all<{status:string;payload_json:string;checkpoint_json:string}>()).results;
  if(jobs.some(job=>!['published','cancelled'].includes(job.status)))continue;
  const due=destinations.every(destination=>{
   const receipt=jobs.find(job=>job.status==='published'&&(JSON.parse(job.payload_json) as PublishingPayload).destinationId===destination.id);
   const checkpoint=receipt?JSON.parse(receipt.checkpoint_json) as PublishingCheckpoint:undefined;
   const at=checkpoint?.permalink?checkpoint.publishedAt:destination.manualPosted&&destination.liveUrl?destination.publishedAt:undefined;
   return !!at&&Number.isFinite(Date.parse(at))&&Date.parse(at)<=now-86400000;
  });
  if(!due)continue;
  const state=JSON.parse(row.state_json) as CreativeState;
  const keys=[...new Set([...state.assets,...state.archived||[]].flatMap(asset=>asset.versions.flatMap(version=>[version.original,version.preview,version.thumbnail])))];
  if(keys.some(key=>!key.startsWith('studio-assets/'+encodeURIComponent(row.content_id)+'/')))continue;
  const stamp=new Date(now).toISOString();
  // Atomically detach the exact revisions before deleting objects. Concurrent uploads/approvals then fail CAS.
  await db.batch([
   db.prepare(`INSERT INTO studio_media_cleanup(content_id,keys_json,queued_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM studio_creative c JOIN studio_destinations d ON d.content_id=c.content_id WHERE c.content_id=? AND c.revision=? AND d.revision=?) AND NOT EXISTS(SELECT 1 FROM studio_publishing WHERE content_id=? AND status NOT IN ('published','cancelled')) ON CONFLICT(content_id) DO UPDATE SET keys_json=excluded.keys_json,queued_at=excluded.queued_at,deleted_at=NULL WHERE studio_media_cleanup.deleted_at IS NOT NULL`).bind(row.content_id,JSON.stringify(keys),stamp,row.content_id,row.revision,row.destination_revision,row.content_id),
   db.prepare(`UPDATE studio_creative SET state_json=?,revision=revision+1,updated_at=?,updated_by='media-retention' WHERE content_id=? AND revision=? AND EXISTS(SELECT 1 FROM studio_media_cleanup WHERE content_id=? AND queued_at=? AND deleted_at IS NULL)`).bind(JSON.stringify({...emptyCreative(),mediaDeletedAt:stamp,comments:state.comments,approvals:state.approvals}),stamp,row.content_id,row.revision,row.content_id,stamp),
  ]);
 }
 const pending=await db.prepare('SELECT content_id,keys_json FROM studio_media_cleanup WHERE deleted_at IS NULL LIMIT 5').all<{content_id:string;keys_json:string}>();
 for(const row of pending.results){
  for(const key of JSON.parse(row.keys_json) as string[])await env.BUCKET.delete(key);
  await db.prepare('UPDATE studio_media_cleanup SET deleted_at=? WHERE content_id=? AND deleted_at IS NULL').bind(new Date(now).toISOString(),row.content_id).run();
 }
}
