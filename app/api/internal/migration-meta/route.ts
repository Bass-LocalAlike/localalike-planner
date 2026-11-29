import {getChatGPTUser} from '@/app/chatgpt-auth';
import {OWNER_EMAIL} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {metaBinding} from '@/lib/kpi/meta-refresh';
import {writeMetaState,recordMetaKey} from '@/lib/kpi/meta-state';
import type {KpiRecord} from '@/lib/kpi/model';
export async function POST(request:Request){
 const headers={'Cache-Control':'private, no-store'};
 if(process.env.MIGRATION_TOOLS_ENABLED!=='true')return new Response('Unavailable',{status:404,headers});
 const user=await getChatGPTUser();if(user?.email.toLowerCase()!==OWNER_EMAIL)return new Response('Forbidden',{status:403,headers});
 if(request.headers.get('origin')!==new URL(request.url).origin)return new Response('Forbidden',{status:403,headers});
 try{
  const text=await request.text();if(text.length>1024*1024)throw Error('Snapshot too large');
  const body=JSON.parse(text) as {projectId:string;records:Array<KpiRecord&{metaSync?:Record<string,unknown>}>};
  if(body.projectId!=='PRJ009'||!Array.isArray(body.records)||body.records.length>500)throw Error('Only the verified original project opt-in can be restored.');
  const current=(await callStudio({action:'kpi.records.list',projectId:body.projectId,actorEmail:user.email},1) as {records:KpiRecord[]}).records;
  const accepted:Array<{record:KpiRecord;state:Record<string,unknown>}>=[];
  for(const source of body.records){
   if(!source.metaSync?.approved||source.metaSync.pending||!source.verified)continue;
   const record=current.find(r=>r.id===source.id);
   if(!record?.verified||record.projectId!==body.projectId||metaBinding(record)!==metaBinding(source))throw Error('A previously approved record changed; restore stopped before writes.');
   const fields=['pageId','pageName','postId','platform','url','publishedAt','metric','metricName','actual','syncedAt','kind','lastSavedAt','error','discrepancy','resolution','resolvedValue'];
   const state=Object.fromEntries(fields.filter(k=>source.metaSync?.[k]!==undefined).map(k=>[k,source.metaSync![k]]));
   accepted.push({record,state:{...state,evidenceUrl:record.values['Evidence URL'],binding:metaBinding(record),approvalBinding:metaBinding(record)}});
  }
  for(const {record,state} of accepted)await writeMetaState(recordMetaKey(body.projectId,record.id),state,user.email);
  if(accepted.length)await writeMetaState('meta_auto_project:'+body.projectId,{projectId:body.projectId,enabled:true},user.email);
  return Response.json({restored:accepted.length,excludedPendingOrUnapproved:body.records.length-accepted.length,projectId:body.projectId,sheetValuesChanged:false},{headers});
 }catch(error){return Response.json({error:error instanceof Error?error.message:'Restore failed'},{status:400,headers});}
}
