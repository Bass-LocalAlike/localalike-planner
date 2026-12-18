import {env} from 'cloudflare:workers';
import type {Dataset} from './model';
import {contentPlan} from './content-plan';
export async function applyPlans(data:Dataset){
 const rows=data.tables.Planner?.rows,db=env.DB;
 if(!rows?.length||!db)return;
 const index=new Map(rows.map(r=>[r.id,r]));
 const records=await db.prepare(`SELECT content_id,versions FROM studio_destinations WHERE json_valid(versions) AND content_id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify([...index.keys()])).all<{content_id:string;versions:string}>();
 const jobs=await db.prepare(`SELECT content_id,json_extract(payload_json,'$.destinationId') id,json_extract(payload_json,'$.scheduledAt') at,status FROM studio_publishing WHERE content_id IN (SELECT value FROM json_each(?)) AND status!='cancelled' AND json_extract(payload_json,'$.scheduledAt') IS NOT NULL ORDER BY created_at DESC`).bind(JSON.stringify([...index.keys()])).all<{content_id:string;id:string;at:number;status:string}>();
 for(const r of records.results){
  const row=index.get(r.content_id);if(!row)continue;
  const plan=contentPlan(JSON.parse(r.versions),jobs.results.filter(j=>j.content_id===row.id));
  if(plan.dates.length)row.plan=plan;
 }
}
