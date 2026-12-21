import 'server-only';
import {env} from 'cloudflare:workers';
import {CreativeError,studioAssetAccess} from './creative-access';
import type {DeadlineRule} from './publishing-schedule';

// A row here makes a production task's deadline relative to a publishing time. No row means a fixed date,
// which is how every task saved before this table existed is read.
const table='CREATE TABLE IF NOT EXISTS studio_task_deadline_rules (task_id TEXT PRIMARY KEY, content_id TEXT NOT NULL, days INTEGER NOT NULL, destination_id TEXT NOT NULL DEFAULT \'\', updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL)';
const index='CREATE INDEX IF NOT EXISTS studio_task_deadline_rules_content ON studio_task_deadline_rules(content_id)';

async function open(content:string,write:boolean){
 const access=await studioAssetAccess(content,write);
 const db=env.DB;
 if(!db)throw new CreativeError('Deadline storage unavailable.',503);
 await db.batch([db.prepare(table),db.prepare(index)]);
 return {access,db};
}

export async function listDeadlineRules(content:string):Promise<{rules:DeadlineRule[];writable:boolean}>{
 const {access,db}=await open(content,false);
 const rows=await db.prepare('SELECT task_id task,days,destination_id destination FROM studio_task_deadline_rules WHERE content_id=? ORDER BY task_id').bind(content).all<DeadlineRule>();
 return {rules:rows.results,writable:access.writable&&!access.projectOnly};
}

/** `days` of null returns the task to a fixed deadline. The task's saved date is never changed here. */
export async function saveDeadlineRule(content:string,task:unknown,days:unknown,destination:unknown){
 const {access,db}=await open(content,true);
 if(access.projectOnly)throw new CreativeError('Content access is not assigned.',403);
 if(typeof task!=='string'||!/^[\w-]{1,100}$/.test(task))throw new CreativeError('Choose a saved task.');
 if(days===null){
  await db.prepare('DELETE FROM studio_task_deadline_rules WHERE task_id=? AND content_id=?').bind(task,content).run();
 }else{
  if(typeof days!=='number'||!Number.isInteger(days)||days<0||days>365)throw new CreativeError('Choose 0 to 365 days before publishing.');
  if(typeof destination!=='string'||!/^[\w-]{0,80}$/.test(destination))throw new CreativeError('Choose a destination.');
  await db.prepare('INSERT INTO studio_task_deadline_rules (task_id,content_id,days,destination_id,updated_by,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(task_id) DO UPDATE SET days=excluded.days,destination_id=excluded.destination_id,updated_by=excluded.updated_by,updated_at=excluded.updated_at WHERE content_id=excluded.content_id')
   .bind(task,content,days,destination,access.user.email,Date.now()).run();
 }
 return listDeadlineRules(content);
}