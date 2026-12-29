import {runPlanSweep,runStudioPublishSchedule} from './studio-publish-scheduler';
import {runMetaSchedule,type SchedulerEnv} from './meta-scheduler';
/** Candidate for the EXISTING Worker. Inactive until explicitly configured.
 * No CORS, arbitrary outbound destination, public sign-in or paid binding. */
type Env={DB:D1Database;PLANNER_DATABASE_BRIDGE_SECRET?:string;PLANNER_DATABASE_BRIDGE_ENABLED?:string};
export async function bridgeFetch(request:Request,env:Env){
 const noStore={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 if(env.PLANNER_DATABASE_BRIDGE_ENABLED!=='true'||!env.PLANNER_DATABASE_BRIDGE_SECRET||env.PLANNER_DATABASE_BRIDGE_SECRET.length<32)return new Response('Unavailable',{status:503,headers:noStore});
 if(request.method!=='POST'||new URL(request.url).pathname!=='/_internal/d1'||request.headers.has('origin'))return new Response('Not found',{status:404,headers:noStore});
 const time=request.headers.get('X-Planner-Timestamp')||'',signature=request.headers.get('X-Planner-Signature')||'';
 if(!/^\d{13}$/.test(time)||Math.abs(Date.now()-Number(time))>30000||!/^[a-f0-9]{64}$/.test(signature))return new Response('Unauthorized',{status:401,headers:noStore});
 const reader=request.body?.getReader();if(!reader)return new Response('Invalid request',{status:400});
 const chunks:Uint8Array[]=[];let size=0;for(;;){const p=await reader.read();if(p.done)break;size+=p.value.length;if(size>2*1024*1024){await reader.cancel();return new Response('Request too large',{status:413,headers:noStore});}chunks.push(p.value);}
 const bytes=new Uint8Array(size);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}const body=new TextDecoder().decode(bytes);
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.PLANNER_DATABASE_BRIDGE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const sig=Uint8Array.from(signature.match(/../g)!,v=>parseInt(v,16));if(!await crypto.subtle.verify('HMAC',key,sig,new TextEncoder().encode(time+'.'+body)))return new Response('Unauthorized',{status:401,headers:noStore});
 try{
  const input=JSON.parse(body) as {queries:Array<{sql:string;params:Array<string|number|null>}>};
  if(!Array.isArray(input.queries)||!input.queries.length||input.queries.length>100||input.queries.some(q=>typeof q.sql!=='string'||!q.sql.trim()||!Array.isArray(q.params)||q.params.some(v=>v!==null&&typeof v!=='string'&&!(typeof v==='number'&&Number.isFinite(v)))))return new Response('Invalid request',{status:400,headers:noStore});
  // Native D1 batch preserves transaction boundaries for multi-statement operations.
  const statements=input.queries.map(q=>env.DB.prepare(q.sql).bind(...q.params));
  const results=statements.length===1?[await statements[0].all()]:await env.DB.batch(statements);
  return Response.json({results},{headers:noStore});
 }catch{return Response.json({error:'Database operation failed; no automatic retry is safe.'},{status:502,headers:noStore});}
}
export default {fetch:bridgeFetch,async scheduled(event:{scheduledTime:number;cron?:string},env:Env&SchedulerEnv&{PLANNER_PUBLISH_SCHEDULER_ENABLED?:string}){
 if(event.cron==='* * * * *'){
  // Website bookings not paid within 10 minutes: the Planner closes their payment page and cancels them.
  await closeUnpaidBookings(env).catch(()=>null);
  await runStudioPublishSchedule(env);
  if(Math.floor(event.scheduledTime/60000)%15===2)await checkAutomation(env,event.scheduledTime);
  if(Math.floor(event.scheduledTime/60000)%15===7)await runPlanSweep(env,event.scheduledTime).catch(()=>null);
 }
 else await runMetaSchedule(env,event.scheduledTime);
}};

import {PAYMENT_EXPIRY_BODY,paymentExpiryKey} from '../lib/platform/scheduler-security';
/** Asks the Planner to close unpaid website bookings past their 10 minutes. Off until the publishing secret is set. */
export async function closeUnpaidBookings(env:{PLANNER_PUBLISH_SIGNING_KEY?:string},send:typeof fetch=fetch){
 const key=await paymentExpiryKey(env);
 if(!key)return 0;
 const signed=await signScheduler(PAYMENT_EXPIRY_BODY,key);
 const response=await send('https://planner.localalike.com/api/internal/payment-expiry',{method:'POST',body:PAYMENT_EXPIRY_BODY,redirect:'manual',signal:AbortSignal.timeout(45000),headers:{'Content-Type':'text/plain','X-Planner-Timestamp':signed.timestamp,'X-Planner-Signature':signed.signature,...signed.once}});
 return response.status;
}

// Never use a real job ID. Health messages have a separate signed payload and no write action.
import {signScheduler,metaSyncKey} from '../lib/platform/scheduler-security';
export async function checkAutomation(env:SchedulerEnv&{DB:D1Database;PLANNER_PUBLISH_SIGNING_KEY?:string;PLANNER_PUBLISH_SCHEDULER_ENABLED?:string},time:number,send:typeof fetch=fetch){
 for(const path of ['studio-publish','meta-sync']){
  const publishing=path==='studio-publish';
  if((publishing?env.PLANNER_PUBLISH_SCHEDULER_ENABLED:env.PLANNER_META_SCHEDULER_ENABLED)!=='true')continue;
  const secret=publishing?(env.PLANNER_PUBLISH_SIGNING_KEY||env.PLANNER_META_SCHEDULER_SECRET||''):await metaSyncKey(env);
  const body='health:'+path.padEnd(29,'.');
  let status=0;
  try{
   const signed=await signScheduler(body,secret);
   const response=await send('https://planner.localalike.com/api/internal/'+path,{method:'POST',body,redirect:'manual',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'text/plain','X-Planner-Timestamp':signed.timestamp,'X-Planner-Signature':signed.signature,...signed.once}});
   status=response.status===204&&response.headers.get('X-Planner-Probe')!==path?502:response.status;
  }catch{}
  await env.DB.prepare("INSERT INTO meta_settings(key,encrypted_value,updated_by,updated_at) VALUES (?,?,'scheduler-monitor',?) ON CONFLICT(key) DO UPDATE SET encrypted_value=excluded.encrypted_value,updated_at=excluded.updated_at").bind('scheduler:health:'+path,JSON.stringify({time,status}),new Date().toISOString()).run();
 }
}
