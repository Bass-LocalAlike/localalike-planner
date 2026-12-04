import {createHash} from 'node:crypto';
import type {IntakeRequest,Department} from './model';
import type {WorkDatabase} from './database-types';
export const TASK_STATUSES=['Pending','In progress','Blocked','Done','Cancelled'] as const;
export type ExecutionTask={id:string;requestId:string;revision:number;title:string;scope:string;ownerEmail:string;department:Department;dueDate:string;status:typeof TASK_STATUSES[number];origin:IntakeRequest['origin'];acceptance:NonNullable<IntakeRequest['acceptance']>;createdBy:string;createdAt:string;updatedAt:string};
export function executionTask(request:IntakeRequest,actor:string,now:string):ExecutionTask{
 if(request.state!=='accepted'||!request.acceptance)throw Error('Human acceptance is required before creating a task.');
 return {id:'TASK-'+createHash('sha256').update(request.id).digest('hex').slice(0,32),requestId:request.id,revision:1,title:request.brief.outcome,scope:request.acceptance.scope,ownerEmail:request.acceptance.ownerEmail,department:request.origin.receivingDepartment,dueDate:request.acceptance.agreedDate,status:'Pending',origin:structuredClone(request.origin),acceptance:structuredClone(request.acceptance),createdBy:actor,createdAt:now,updatedAt:now};
}
export function taskInsert(db:WorkDatabase,task:ExecutionTask,mutation:string,fingerprint:string){return db.prepare('INSERT OR IGNORE INTO execution_tasks(id,request_id,owner,department,status,revision,payload,created_at,updated_at) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM assignment_request_receipts WHERE mutation=? AND fingerprint=?)').bind(task.id,task.requestId,task.ownerEmail,task.department,task.status,task.revision,JSON.stringify(task),task.createdAt,task.updatedAt,mutation,fingerprint);}
