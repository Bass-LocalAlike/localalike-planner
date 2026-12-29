import {metaBudget} from '@/lib/meta/connections';
import {cleanupPublishedMedia} from '@/lib/studio/publishing/retention';
import {env} from 'cloudflare:workers';
import {OWNER_EMAIL,getRole,canManageRoles} from '@/lib/access';
import {readMetaState} from '@/lib/kpi/meta-state';
import {refreshMetaProject} from '@/lib/kpi/meta-refresh';
import {verifyScheduler,metaSyncKey} from '@/lib/platform/scheduler-security';
import {schedulerGuard} from '@/lib/platform/scheduler-nonce';
export const maxDuration=60;
const headers={'Cache-Control':'no-store'};
export async function POST(request:Request){
 if(process.env.PLANNER_META_SCHEDULER_ENABLED!=='true'||!env.DB)return new Response('Unavailable',{status:503,headers});
 const body=await request.text();if(body.length>1024||!await verifyScheduler(request,body,await metaSyncKey({PLANNER_PUBLISH_SIGNING_KEY:process.env.PLANNER_PUBLISH_SIGNING_KEY,PLANNER_META_SCHEDULER_SECRET:process.env.PLANNER_META_SCHEDULER_SECRET}),schedulerGuard()))return new Response('Unauthorized',{status:401,headers});
 if(body==='health:'+'meta-sync'.padEnd(29,'.'))return new Response(null,{status:204,headers:{...headers,'X-Planner-Probe':'meta-sync'}});
 try{
  const input=JSON.parse(body) as {hour:number;project:number;batch:number};
  if(![input.hour,input.project,input.batch].every(Number.isSafeInteger)||Math.abs(input.hour-Math.floor(Date.now()/3600000))>1||input.project<0||input.project>9999||input.batch<0||input.batch>100)return new Response('Invalid request',{status:400,headers});
  const actor=process.env.PLANNER_META_SCHEDULER_ACTOR||OWNER_EMAIL;if(!canManageRoles(await getRole(actor)))return new Response('Scheduler actor no longer authorized',{status:403,headers});
  const id=[input.hour,input.project,input.batch].join(':'),existing=await env.DB.prepare('SELECT result_json FROM portable_scheduler_receipts WHERE id=? AND status=\'done\'').bind(id).first<{result_json:string}>();
  if(existing)return new Response(existing.result_json,{headers:{...headers,'Content-Type':'application/json'}});
  const now=Date.now(),lease=await env.DB.prepare("INSERT INTO portable_scheduler_receipts (id,status,lease_until,result_json) VALUES (?,'running',?,'') ON CONFLICT(id) DO UPDATE SET lease_until=excluded.lease_until WHERE status='running' AND lease_until < ? RETURNING id").bind(id,now+90000,now).first();
  if(!lease)return new Response('Previous run still active or awaiting reconciliation',{status:409,headers});
  if(input.project===0&&input.batch===0){try{await cleanupPublishedMedia();}catch{console.error('Studio media cleanup will retry on the next scheduled run.');}}
  if((await metaBudget()).paused){
   const skipped=JSON.stringify({next:null,deferred:'publishing reserve'});
   await env.DB.prepare("UPDATE portable_scheduler_receipts SET status='done',result_json=? WHERE id=?").bind(skipped,id).run();
   return new Response(skipped,{headers:{...headers,'Content-Type':'application/json'}});
  }
  const rows=await env.DB.prepare("SELECT key FROM meta_settings WHERE key LIKE 'meta_auto_project:%' ORDER BY key").all<{key:string}>(),projects:string[]=[];
  for(const row of rows.results||[]){const setting=await readMetaState(row.key);if(setting?.enabled&&typeof setting.projectId==='string')projects.push(setting.projectId);}
  const project=projects[input.project];let remaining=0;
  if(project){const result=await refreshMetaProject(actor,project,{approvedOnly:true});remaining=result.remaining;}
  const next=project&&remaining>0?{project:input.project,batch:input.batch+1}:input.project+1<projects.length?{project:input.project+1,batch:0}:null;
  const result=JSON.stringify({next,projectId:project||null,remaining});
  await env.DB.prepare("UPDATE portable_scheduler_receipts SET status='done',result_json=? WHERE id=?").bind(result,id).run();
  return new Response(result,{headers:{...headers,'Content-Type':'application/json'}});
 }catch{return Response.json({error:'Scheduled refresh not confirmed. Review the saved receipts before retrying.'},{status:502,headers});}
}
