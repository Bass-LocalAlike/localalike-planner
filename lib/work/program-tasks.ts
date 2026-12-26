import {env} from "cloudflare:workers";
import {taskSchema} from "@/lib/programs/direct-tasks";
import {oncePerDatabase} from "@/lib/once-per-database";
import type {WorkItem} from "./model";

// Each revision is a complete ordered snapshot. Only the latest revision belongs in work feeds.
export async function programWork(email:string,team:boolean):Promise<WorkItem[]>{
 const db=env.DB!;
 await oncePerDatabase(db,"program_task_history",()=>db.prepare(taskSchema).run());
 const sql=`WITH programs AS (
   SELECT slug, 'at' AS route, json_extract(record,'$.title') AS title FROM tour_programs
   UNION ALL SELECT substr(id,6), 'trip', json_extract(data_json,'$.title') FROM website_content WHERE kind='trip' AND id LIKE 'trip:%'
 ), latest AS (
   SELECT p.slug,p.route,p.title,h.steps FROM programs p JOIN program_task_history h
   ON h.slug=p.slug AND h.revision=(SELECT max(revision) FROM program_task_history WHERE slug=p.slug)
 )
 SELECT p.slug,p.route,p.title AS program,json_extract(t.value,'$.id') AS id,
 json_extract(t.value,'$.values."Task Description"') AS title,
 json_extract(t.value,'$.values."Assigned Email"') AS assignee,
 json_extract(t.value,'$.values.Status') AS status,
 json_extract(t.value,'$.values.Deadline') AS due,
 json_extract(t.value,'$.values.Priority') AS priority
 FROM latest p, json_each(p.steps) t
 WHERE ?=1 OR lower(trim(json_extract(t.value,'$.values."Assigned Email"')))=?`;
 const rows=await db.prepare(sql).bind(team?1:0,email.trim().toLowerCase()).all<{route:string;slug:string;program:string;id:string;title:string;assignee:string|null;status:string;due:string|null;priority:string}>();
 return rows.results.map(r=>({
  key:"program-task:"+r.slug+":"+r.id,kind:"program.task",department:"sales",label:r.program||r.slug,
  title:r.title,status:r.status,priority:r.priority,owner:r.assignee||"",ownerEmail:r.assignee||"",
  start:r.due||"",end:r.due||"",parent:{table:"Program",id:r.slug},
  source:{system:"Sales",table:"Program tasks",id:r.id,href:"/programs?"+new URLSearchParams({[r.route]:r.slug,panel:"Tasks"})}
 }));
}
