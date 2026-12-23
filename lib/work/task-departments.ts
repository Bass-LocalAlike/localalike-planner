// The department a task belongs to. Chosen when the task is assigned (Department › person) and saved with the
// task's permanent ID, so the task stays on that department's Work hub when the person later moves department.
// Additive D1 table, created on first use. A task without a saved department keeps its existing hub.
import {env} from 'cloudflare:workers';
import {ACCEPTANCE_DEPARTMENTS} from '../assignments/head-policy';
import type {WorkDepartment} from './model';

export const isDepartment=(value:unknown):value is WorkDepartment=>typeof value==='string'&&ACCEPTANCE_DEPARTMENTS.some(d=>d.id===value);
const validTask=(id:unknown):id is string=>typeof id==='string'&&/^[-A-Za-z0-9_:.]{1,120}$/.test(id);

let ready:Promise<unknown>|null=null;
async function db(){
 if(!env.DB)throw Error('Task storage is unavailable.');
 const d=env.DB;
 ready??=d.batch([
  d.prepare('CREATE TABLE IF NOT EXISTS task_departments (task_id TEXT PRIMARY KEY,department TEXT NOT NULL,set_by TEXT NOT NULL,set_at TEXT NOT NULL)'),
  d.prepare('CREATE TABLE IF NOT EXISTS task_department_events (id INTEGER PRIMARY KEY AUTOINCREMENT,task_id TEXT NOT NULL,before TEXT,after TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL)'),
 ]).catch(error=>{ready=null;throw error;});
 await ready;return d;
}

/** Save (or change) a task's department, with a history entry. Returns false for an invalid task or department. */
export async function setTaskDepartment(task:unknown,department:unknown,actor:string):Promise<boolean>{
 if(!validTask(task)||!isDepartment(department))return false;
 const d=await db(),now=new Date().toISOString(),who=actor.trim().toLowerCase();
 const before=await d.prepare('SELECT department FROM task_departments WHERE task_id=?').bind(task).first<{department:string}>();
 if(before?.department===department)return true;
 await d.batch([
  d.prepare('INSERT INTO task_departments (task_id,department,set_by,set_at) VALUES (?,?,?,?) ON CONFLICT(task_id) DO UPDATE SET department=excluded.department,set_by=excluded.set_by,set_at=excluded.set_at').bind(task,department,who,now),
  d.prepare('INSERT INTO task_department_events (task_id,before,after,actor,at) VALUES (?,?,?,?,?)').bind(task,before?.department||null,department,who,now),
 ]);
 return true;
}

/** Saved departments for these tasks. Unknown tasks are simply absent. */
export async function taskDepartments(tasks:string[]):Promise<Map<string,WorkDepartment>>{
 const ids=[...new Set(tasks.filter(validTask))],out=new Map<string,WorkDepartment>();if(!ids.length)return out;
 const d=await db();
 for(let i=0;i<ids.length;i+=90){
  const chunk=ids.slice(i,i+90),rows=await d.prepare('SELECT task_id,department FROM task_departments WHERE task_id IN ('+chunk.map(()=>'?').join(',')+')').bind(...chunk).all<{task_id:string;department:string}>();
  for(const row of rows.results||[])if(isDepartment(row.department))out.set(row.task_id,row.department);
 }
 return out;
}

/** A task's hubs: its own department first, then the hubs it already showed on (for example Marketing, for a task under marketing content). */
export function withTaskDepartment<T extends {department:WorkDepartment;departments?:WorkDepartment[];source:{system:string;table:string;id:string}}>(item:T,saved:Map<string,WorkDepartment>):T{
 const own=item.source.system==='Marketing'&&item.source.table==='Tracker'?saved.get(item.source.id):undefined;
 if(!own)return item;
 return {...item,taskDepartment:own,departments:[...new Set([own,...(item.departments||[item.department])])]};
}
