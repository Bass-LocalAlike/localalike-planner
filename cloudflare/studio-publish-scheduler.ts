import {signScheduler} from '../lib/platform/scheduler-security';
import type {SchedulerEnv} from './meta-scheduler';

type ScheduledRow={id:string;due:number};
export async function runStudioPublishSchedule(env:SchedulerEnv&{DB:D1Database;PLANNER_PUBLISH_SIGNING_KEY?:string;PLANNER_PUBLISH_SCHEDULER_ENABLED?:string},send:typeof fetch=fetch) {
 if(env.PLANNER_PUBLISH_SCHEDULER_ENABLED!=='true')return;
 const exists=await env.DB.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='studio_publishing'").first();
 if(!exists)return;
 const now=Date.now();
 const jobs=await env.DB.prepare(`SELECT id,json_extract(payload_json,'$.scheduledAt') AS due FROM studio_publishing
  WHERE json_extract(payload_json,'$.scheduledAt') BETWEEN ? AND ?
  AND status IN ('ready','preparing','processing','publishing','checking') AND lease_until<?
  ORDER BY json_extract(payload_json,'$.scheduledAt') LIMIT 5`)
  .bind(now-86400000,now,now).all<ScheduledRow>();
 async function dispatch({id,due}:ScheduledRow,check:boolean){
  const body=check?'check:'+id:id;
  let code=0;
  try{
   const signed=await signScheduler(body,env.PLANNER_PUBLISH_SIGNING_KEY||env.PLANNER_META_SCHEDULER_SECRET||'');
   const response=await send('https://planner.localalike.com/api/internal/studio-publish',{
    method:'POST',redirect:'manual',body,signal:AbortSignal.timeout(55000),
    headers:{'Content-Type':'text/plain','X-Planner-Timestamp':signed.timestamp,'X-Planner-Signature':signed.signature,
     ...(env.VERCEL_AUTOMATION_BYPASS_SECRET?{'x-vercel-protection-bypass':env.VERCEL_AUTOMATION_BYPASS_SECRET}:{})},
   });
   code=response.status;
   if(response.ok){
    const data=await response.json() as {status?:string};
    // 'warming': the preflight made one of the JPEGs Meta will download and has more to make. Checked again next minute.
    if(check&&data.status==='warming')code=202;
    else if(!data.status||(check&&data.status!=='validated'))code=502;
   }
  }catch{code=0;}
  await env.DB.prepare('INSERT OR REPLACE INTO studio_schedule_checks (job,phase,due,checked,code) VALUES (?,?,?,?,?)')
   .bind(id,check?'check':'run',due,Date.now(),code).run();
  if(code!==200&&code!==202)throw Error('Publishing scheduler response '+code);
 }
 // Real jobs always take priority. Probes carry a different signed body and cannot publish.
 if(jobs.results.length){
  const results=await Promise.allSettled(jobs.results.map(job=>dispatch(job,false)));
  if(results.some(r=>r.status==='rejected'))throw Error('Check publishing scheduler receipts');
  return;
 }
 const pending=await env.DB.prepare(`SELECT id,json_extract(payload_json,'$.scheduledAt') AS due FROM studio_publishing p
  WHERE status='ready' AND json_extract(payload_json,'$.scheduledAt') BETWEEN ? AND ?
  AND NOT EXISTS(SELECT 1 FROM studio_schedule_checks c WHERE c.job=p.id AND c.phase='check'
   AND c.due=json_extract(p.payload_json,'$.scheduledAt') AND c.checked>CASE WHEN c.code=200 THEN ? WHEN c.code=202 THEN ? WHEN c.code=0 THEN ? ELSE ? END)
  ORDER BY due LIMIT 2`).bind(now+60000,now+86400000,now-21600000,now-50000,now-120000,now-900000).all<ScheduledRow>();
 await Promise.all(pending.results.map(job=>dispatch(job,true)));
}
