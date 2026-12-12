import 'server-only';
import {env} from 'cloudflare:workers';
import {CreativeError} from '../creative-access';
import type {PublishingJob,PublishingCheckpoint,PublishingPayload,PublishingStatus} from './model';
export const publishingSchema=`CREATE TABLE IF NOT EXISTS studio_publishing (
 id TEXT PRIMARY KEY NOT NULL,content_id TEXT NOT NULL,page_id TEXT NOT NULL,platform TEXT NOT NULL,
 status TEXT NOT NULL,payload_json TEXT NOT NULL,checkpoint_json TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0,lease TEXT NOT NULL DEFAULT '',lease_until INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL,updated_at TEXT NOT NULL
)`;
export async function publishingDb(){if(!env.DB)throw new CreativeError('Publishing storage is unavailable.',503);await env.DB.prepare(publishingSchema).run();await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS studio_publishing_destination ON studio_publishing(content_id,page_id,platform) WHERE status <> 'cancelled'").run();await env.DB.prepare("CREATE INDEX IF NOT EXISTS studio_publishing_due ON studio_publishing(json_extract(payload_json,'$.scheduledAt')) WHERE json_extract(payload_json,'$.scheduledAt') IS NOT NULL").run();return env.DB;}
export type JobRow={id:string;content_id:string;status:PublishingStatus;payload_json:string;checkpoint_json:string;revision:number;lease:string;lease_until:number;created_at:string};
export const decodeJob=(r:JobRow):PublishingJob=>({id:r.id,contentId:r.content_id,status:r.status,payload:JSON.parse(r.payload_json) as PublishingPayload,checkpoint:JSON.parse(r.checkpoint_json) as PublishingCheckpoint,revision:r.revision,lease:r.lease,leaseUntil:r.lease_until,createdAt:r.created_at});
export async function getPublishingJob(id:string){if(!/^[a-f0-9-]{36}$/.test(id))throw new CreativeError('Publishing job not found.',404);const row=await(await publishingDb()).prepare('SELECT * FROM studio_publishing WHERE id=?').bind(id).first<JobRow>();if(!row)throw new CreativeError('Publishing job not found.',404);return decodeJob(row);}
export async function listPublishingJobs(content:string){return (await(await publishingDb()).prepare("SELECT * FROM studio_publishing WHERE content_id=? ORDER BY CASE WHEN status='cancelled' THEN 1 ELSE 0 END,created_at DESC LIMIT 100").bind(content).all<JobRow>()).results.map(decodeJob);}
export async function claimPublishingJob(id:string){
 const db=await publishingDb(),lease=crypto.randomUUID(),now=Date.now();
 const result=await db.prepare('UPDATE studio_publishing SET lease=?,lease_until=?,revision=revision+1 WHERE id=? AND lease_until<?').bind(lease,now+90000,id,now).run();
 if(result.meta.changes!==1)throw new CreativeError('This publishing attempt is already running. Refresh shortly.',409);
 return {job:await getPublishingJob(id),lease};
}
export async function updatePublishingJob(job:PublishingJob,lease:string,release=false){
 if(job.status==='published')job.checkpoint.publishedAt??=new Date().toISOString();
 const result=await(await publishingDb()).prepare('UPDATE studio_publishing SET status=?,checkpoint_json=?,revision=revision+1,updated_at=?,lease=?,lease_until=? WHERE id=? AND lease=? AND revision=?').bind(job.status,JSON.stringify(job.checkpoint),new Date().toISOString(),release?'':lease,release?0:Date.now()+90000,job.id,lease,job.revision).run();
 if(result.meta.changes!==1)throw new CreativeError('Publishing save was not confirmed. Refresh; do not repost.',409);job.revision++;if(release){job.lease='';job.leaseUntil=0;}
}
