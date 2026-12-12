import {runStudioPublishSchedule} from './studio-publish-scheduler';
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
 if(event.cron==='* * * * *')await runStudioPublishSchedule(env);
 else await runMetaSchedule(env,event.scheduledTime);
}};
