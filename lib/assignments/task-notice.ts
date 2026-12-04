import {createHash} from 'node:crypto';
import type {ExecutionTask} from './execution';
import type {WorkDatabase} from './database-types';
export function taskNoticeStatements(db:WorkDatabase,before:ExecutionTask,next:ExecutionTask,action:string,mutation:string,fingerprint:string){
 const kind=['remind','request_update'].includes(action)?'update_requested':next.status==='Submitted for review'?'review':action==='block'?'blocker':action==='extension'?'extension':['remind','request_update'].includes(action)?'update_requested':action==='revise'?'revision':action==='approve'||next.status==='Done'&&before.status!=='Done'?'completed':action==='configure'?'assignment_changed':next.status==='Cancelled'&&before.status!=='Cancelled'?'cancelled':'';
 const recipient=kind==='review'?next.approval?.reviewer:['revision','assignment_changed','update_requested'].includes(kind)?next.ownerEmail:next.origin.submittedBy;if(!kind||!recipient)return [];
 const ref='request:'+next.requestId,id=createHash('md5').update(ref+':'+kind+':'+(kind==='review'?next.approval?.submissionFingerprint||next.approval?.submissionRevision||next.revision:next.revision)+':'+recipient).digest('hex'),gate=' WHERE EXISTS(SELECT 1 FROM execution_task_receipts WHERE mutation=? AND fingerprint=?)';
 return [db.prepare('INSERT OR IGNORE INTO work_refs(ref,source_json,task_id,request_id,created_at) SELECT ?,?,?,?,?'+gate).bind(ref,JSON.stringify({system:'Local Alike',table:'Tasks',id:next.id}),next.id,next.requestId,next.updatedAt,mutation,fingerprint),db.prepare('INSERT OR IGNORE INTO work_notices(id,recipient,ref,kind,due_at,created_at) SELECT ?,?,?,?,?,?'+gate).bind(id,recipient,ref,kind,next.dueDate,next.updatedAt,mutation,fingerprint)];
}
