import {env} from 'cloudflare:workers';
import type {Dataset} from './model';
import {contentPlan,type PlanState} from './content-plan';
export async function applyPlans(data:Dataset){
 const rows=data.tables.Planner?.rows,db=env.DB;
 if(!rows?.length||!db)return;
 const index=new Map(rows.map(r=>[r.id,r]));
 const records=await db.prepare(`SELECT d.content_id,d.versions,c.revision FROM studio_destinations d LEFT JOIN studio_creative c ON c.content_id=d.content_id WHERE json_valid(versions) AND d.content_id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify([...index.keys()])).all<{content_id:string;versions:string;revision:number}>();
 const checks=await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='studio_schedule_checks'").first();
 const state=checks?`CASE WHEN status='ready' AND EXISTS(SELECT 1 FROM studio_schedule_checks c WHERE c.job=studio_publishing.id AND c.phase='check' AND c.code<>200 AND c.due=json_extract(studio_publishing.payload_json,'$.scheduledAt')) THEN 'blocked' ELSE status END`:'status';
 const jobs=await db.prepare(`SELECT content_id,json_extract(payload_json,'$.destinationId') id,json_extract(payload_json,'$.scheduledAt') at, length(json_extract(payload_json,'$.approvedBy')) approved, ${state} AS status FROM studio_publishing WHERE content_id IN (SELECT value FROM json_each(?)) AND status!='cancelled' AND json_extract(payload_json,'$.scheduledAt') IS NOT NULL ORDER BY created_at DESC`).bind(JSON.stringify([...index.keys()])).all<{content_id:string;id:string;at:number;status:string;approved:number}>();
 const hasState=await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='studio_plan_state'").first();
 const saved=hasState?(await db.prepare('SELECT content_id,destination_id,status,done,total,blockers FROM studio_plan_state WHERE content_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify([...index.keys()])).all<{content_id:string;destination_id:string;status:string;done:number;total:number;blockers:string}>()).results:[];
 const states=new Map<string,Map<string,PlanState>>();
 for(const s of saved){const first=(JSON.parse(s.blockers) as {label:string;owner?:string}[]).find(b=>b.label);(states.get(s.content_id)||states.set(s.content_id,new Map()).get(s.content_id)!).set(s.destination_id,{status:s.status,done:s.done,total:s.total,...(first?{blocker:first.label+(first.owner?' ('+first.owner+')':'')}:{})});}
 for(const r of records.results){
  const row=index.get(r.content_id);if(!row)continue;
  const plan=contentPlan(JSON.parse(r.versions),jobs.results.filter(j=>j.content_id===row.id),r.revision||0,states.get(row.id));
  if(plan.dates.length)row.plan=plan;
  else row.unscheduledPosts=plan.posts;
 }
}
