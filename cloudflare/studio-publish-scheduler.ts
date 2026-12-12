import {signScheduler} from '../lib/platform/scheduler-security';
import type {SchedulerEnv} from './meta-scheduler';

export async function runStudioPublishSchedule(env:SchedulerEnv&{DB:D1Database;PLANNER_PUBLISH_SCHEDULER_ENABLED?:string},send:typeof fetch=fetch) {
 if(env.PLANNER_PUBLISH_SCHEDULER_ENABLED!=='true')return;
 const exists=await env.DB.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='studio_publishing'").first();
 if(!exists)return;
 const now=Date.now();
 const jobs=await env.DB.prepare(`SELECT id FROM studio_publishing
  WHERE json_extract(payload_json,'$.scheduledAt') BETWEEN ? AND ?
  AND status IN ('ready','preparing','processing','publishing','checking') AND lease_until<?
  ORDER BY json_extract(payload_json,'$.scheduledAt') LIMIT 5`)
  .bind(now-86400000,now,now).all<{id:string}>();
 await Promise.all(jobs.results.map(async ({id})=>{
  const signed=await signScheduler(id,env.PLANNER_META_SCHEDULER_SECRET||'');
  await send('https://planner.localalike.com/api/internal/studio-publish',{
   method:'POST',redirect:'error',body:id,signal:AbortSignal.timeout(55000),
   headers:{'X-Planner-Timestamp':signed.timestamp,'X-Planner-Signature':signed.signature,
    ...(env.VERCEL_AUTOMATION_BYPASS_SECRET?{'x-vercel-protection-bypass':env.VERCEL_AUTOMATION_BYPASS_SECRET}:{})},
  });
 }));
}
