import {signScheduler,metaSyncKey} from '../lib/platform/scheduler-security';
export type SchedulerEnv={PLANNER_PUBLISH_SIGNING_KEY?:string;PLANNER_META_SCHEDULER_ENABLED?:string;PLANNER_META_SCHEDULER_URL?:string;PLANNER_META_SCHEDULER_SECRET?:string;VERCEL_AUTOMATION_BYPASS_SECRET?:string};
/** Candidate schedule for the existing Free Worker; disabled until cutover. */
export async function runMetaSchedule(env:SchedulerEnv,scheduledTime:number,send:typeof fetch=fetch){
 if(env.PLANNER_META_SCHEDULER_ENABLED!=='true')return {enabled:false};
 const endpoint=new URL(env.PLANNER_META_SCHEDULER_URL||'');
 if(endpoint.protocol!=='https:'||!['localalike-planner-bass19.vercel.app','planner.localalike.com','planner-origin.localalike.com'].includes(endpoint.hostname)||endpoint.pathname!=='/api/internal/meta-sync'||endpoint.search||endpoint.hash||endpoint.username||endpoint.password)throw Error('Invalid scheduler destination.');
 const secret=await metaSyncKey(env),hour=Math.floor(scheduledTime/3600000);
 let cursor:{project:number;batch:number}={project:0,batch:0};
 // Free Worker subrequest budget remains bounded. Continuation is deterministic;
 // the receiver persists receipts so uncertain requests cannot run twice blindly.
 for(let n=0;n<40;n++){
  const body=JSON.stringify({hour,...cursor}),signed=await signScheduler(body,secret);
  const response=await send(endpoint,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json','X-Planner-Timestamp':signed.timestamp,'X-Planner-Signature':signed.signature,...(env.VERCEL_AUTOMATION_BYPASS_SECRET?{'x-vercel-protection-bypass':env.VERCEL_AUTOMATION_BYPASS_SECRET}:{})},body,signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error('Scheduled sync stopped: '+response.status);
  const result=await response.json() as {next?:{project:number;batch:number}|null};
  if(!result.next)return {enabled:true,complete:true};cursor=result.next;
 }
 return {enabled:true,complete:false,next:cursor};
}
