import {verifyScheduler} from '@/lib/platform/scheduler-security';
import {schedulerGuard} from '@/lib/platform/scheduler-nonce';
import {advancePublishingJob,schedulingAvailable,checkSchedule} from '@/lib/studio/publishing/service';
import {getPublishingJob} from '@/lib/studio/publishing/database';
import {CreativeError} from '@/lib/studio/creative-access';
import {PLAN_SWEEP} from '@/lib/studio/publishing/plan-sweep';

export const maxDuration=60;
const headers={'Cache-Control':'no-store'};


export async function POST(request:Request) {
 if(!schedulingAvailable())return new Response('Unavailable',{status:503,headers});
 // The dispatcher aborts after 55s. Reserve 20s for Graph and 10s for DB saves and transit.
 const sendBefore=Date.now()+25000;
 const reader=request.body?.getReader();
 if(!reader)return new Response('Invalid job',{status:400,headers});
 const bytes=new Uint8Array(42);
 let size=0;
 for(;;){
  const part=await reader.read();
  if(part.done)break;
  if(size+part.value.length>bytes.length){await reader.cancel();return new Response('Invalid job',{status:400,headers});}
  bytes.set(part.value,size);
  size+=part.value.length;
 }
 if(size!==36&&size!==42)return new Response('Invalid job',{status:400,headers});
 const body=new TextDecoder().decode(bytes.subarray(0,size));
 if(!await verifyScheduler(request,body,process.env.PLANNER_PUBLISH_SIGNING_KEY||process.env.PLANNER_META_SCHEDULER_SECRET||'',schedulerGuard()))return new Response('Unauthorized',{status:401,headers});
 if(body==='health:'+'studio-publish'.padEnd(29,'.'))return new Response(null,{status:204,headers:{...headers,'X-Planner-Probe':'studio-publish'}});
 try {
  // Publishing schedules: deadline checks, missed times and (from 20:00 Bangkok, once a day) the Meta history check.
  if(body===PLAN_SWEEP){
   const plans=await import('@/lib/studio/publishing/plan-service');
   const swept=await plans.sweepPlans();
   const hour=Number(new Date(Date.now()+25200000).toISOString().slice(11,13));
   const reconciled=hour>=20&&!await plans.reconciledToday()?(await plans.reconcileDay()).report.length:null;
   return Response.json({checked:swept.checked,reconciled},{headers});
  }
  if(body.startsWith('check:')){
   return Response.json({status:await checkSchedule(await getPublishingJob(body.slice(6)))},{headers});
  }
  const id=body;
  let job=await getPublishingJob(id);
  const start=Date.now();
  for(let step=0;step<12&&Date.now()-start<35000;step++){
   if(!['ready','preparing','processing','publishing','checking'].includes(job.status))break;
   const before=JSON.stringify([job.status,job.checkpoint]);
   job=await advancePublishingJob(job.contentId,id,'advance',undefined,true,sendBefore);
   if(JSON.stringify([job.status,job.checkpoint])===before)break;
  }
  return Response.json({status:job.status},{headers});
 } catch(error) {
  // The reason is kept for the scheduler receipt; it never contains a credential or a signed address.
  const reason=error instanceof CreativeError?error.message.slice(0,300):'Publishing step needs review';
  return new Response(reason,{status:error instanceof CreativeError?error.status:502,headers});
 }
}
