import {signScheduler,metaSyncKey} from '../lib/platform/scheduler-security';
export type SchedulerEnv={DB?:D1Database;PLANNER_PUBLISH_SIGNING_KEY?:string;PLANNER_META_SCHEDULER_ENABLED?:string;PLANNER_META_SCHEDULER_URL?:string;PLANNER_META_SCHEDULER_SECRET?:string;VERCEL_AUTOMATION_BYPASS_SECRET?:string};
type Cursor={project:number;batch:number};
function cursorFrom(result:unknown,current:Cursor):Cursor|null{
 if(!result||typeof result!=='object'||!('next' in result))throw Error('No sync acknowledgement');
 if(result.next===null)return null;
 const next=result.next as Cursor;
 if(!next||!((next.project===current.project&&next.batch===current.batch+1)||(next.project===current.project+1&&next.batch===0)))throw Error('Invalid sync continuation');
 return next;
}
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
  let next:Cursor|null;
  try{
  const response=await send(endpoint,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json','X-Planner-Timestamp':signed.timestamp,'X-Planner-Signature':signed.signature,...signed.once,...(env.VERCEL_AUTOMATION_BYPASS_SECRET?{'x-vercel-protection-bypass':env.VERCEL_AUTOMATION_BYPASS_SECRET}:{})},body,signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error('Scheduled sync stopped: '+response.status);
  next=cursorFrom(await response.json(),cursor);
  }catch(error){
   // The signed handler may have committed before the response was lost.
   // Consult only this exact batch. Never send a second request for it.
   if(!env.DB||endpoint.hostname!=='planner.localalike.com')throw error;
   const id=[hour,cursor.project,cursor.batch].join(':');
   const receipt=await env.DB.prepare("SELECT result_json AS result FROM portable_scheduler_receipts WHERE id=? AND status='done'").bind(id).first<{result:string}>();
   if(!receipt)throw error;
   next=cursorFrom(JSON.parse(receipt.result),cursor);
  }
  if(!next)return {enabled:true,complete:true};cursor=next;
 }
 return {enabled:true,complete:false,next:cursor};
}
