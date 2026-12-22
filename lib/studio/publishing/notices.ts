import {env} from 'cloudflare:workers';
import {value,type Table} from '../model';
import type {TaskNotice} from '../../workforce/notices';

export async function publishingNotices(table:Table,email:string,now:number){
 const notices:TaskNotice[]=[];
 if(!env.DB)return notices;
 const hasChecks=await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='studio_schedule_checks'").first();
 const blocked=hasChecks?`OR (status='ready' AND EXISTS(SELECT 1 FROM studio_schedule_checks c WHERE c.job=studio_publishing.id AND c.phase='check' AND c.code NOT IN (200,202) AND c.due=json_extract(studio_publishing.payload_json,'$.scheduledAt')))`:'';
 const rows=await env.DB.prepare(`SELECT id,content_id,platform,status,json_extract(payload_json,'$.destinationId') AS destination,json_extract(payload_json,'$.scheduledAt') AS due
  FROM studio_publishing WHERE json_extract(payload_json,'$.scheduledAt') IS NOT NULL
  AND lower(json_extract(payload_json,'$.approvedBy'))=?
  AND (status IN ('failed','uncertain') ${blocked} OR (status IN ('ready','preparing','processing','publishing','checking')
    AND json_extract(payload_json,'$.scheduledAt')<?))
  ORDER BY due DESC LIMIT 50`).bind(email.toLowerCase(),now-300000).all<{id:string;content_id:string;platform:string;status:string;destination:string|null;due:number}>();
 for(const r of rows.results){
  const record=table.rows.find(row=>row.id===r.content_id);
  if(!record)continue;
  const title=value(table,record,'Content Title');
  if(!title)continue;
  const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(r.due);
  const problem=r.due>now?'Schedule check failed':r.status==='failed'?'Failed':r.status==='uncertain'?'Verify live post':'Publication unconfirmed';
  notices.push({taskId:record.id,threadId:'publish:'+r.id,id:r.id+':'+r.due+':'+problem,
   category:'needs',tone:'blocker',overdue:r.due<now,title:record.id+' — '+title,
   detail:(r.platform==='facebook'?'Facebook':'Instagram')+' · '+time+' ICT · '+problem+'. Check Creative before retrying.',
   href:'/studio?item='+encodeURIComponent('Planner:'+record.id)+'&tab=Creative'+(r.destination?'&dest='+encodeURIComponent(r.destination):'')});
 }
 return notices;
}
