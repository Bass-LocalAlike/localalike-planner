import {createHash} from 'node:crypto';
import type {IntakeRequest} from './model';
import type {WorkDatabase} from './database-types';
/** Request-level kinds shown in the existing inbox. Each opens the exact request in My Requests. */
export const REQUEST_NOTICE_KINDS=['received','information','answered','accepted','assigned','declined','withdrawn','followup_request'] as const;
export const REQUEST_NOTICE_TEXT:Record<typeof REQUEST_NOTICE_KINDS[number],string>={received:'A new request arrived for your team.',information:'The receiving team needs more information from you.',answered:'The requester answered your questions.',accepted:'Your request was accepted.',assigned:'You are now responsible for this request.',declined:'Your request was declined.',withdrawn:'The requester withdrew this request.',followup_request:'The requester followed up on this request.'};
/** Who acts next on the receiving side: the named person, else the department queue (its heads get a copy). */
const receiving=(r:IntakeRequest,taskOwner='')=>taskOwner||r.acceptance?.ownerEmail||r.brief.work?.recipientEmail||'department:'+r.origin.receivingDepartment;
/**
 * Inbox rows written in the same transaction as the request change, gated on its receipt, so a failed
 * or replayed save never sends a notice twice. Never notifies the person who made the change.
 */
export function requestNoticeStatements(db:WorkDatabase,request:IntakeRequest,action:string,actor:string,mutation:string,fingerprint:string,now:string,taskOwner=''){
 const out:Array<[string,string]>=[];const sender=request.origin.submittedBy;
 if(action==='submit')out.push(['received',receiving(request)]);
 else if(action==='prepare'&&request.state==='clarifying')out.push(['information',sender]);
 else if(action==='respond')out.push(['answered',request.brief.work?.recipientEmail||'department:'+request.origin.receivingDepartment]);
 else if(action==='accept'){out.push(['accepted',sender]);if(request.acceptance?.ownerEmail)out.push(['assigned',request.acceptance.ownerEmail]);}
 else if(action==='execute'&&taskOwner)out.push(['assigned',taskOwner]);
 else if(action==='decline')out.push(['declined',sender]);
 else if(action==='withdraw')out.push(['withdrawn',receiving(request,taskOwner)]);
 else if(action==='follow_up')out.push(['followup_request',receiving(request,taskOwner)]);
 const seen=new Set<string>(),ref='request:'+request.id,gate=' WHERE EXISTS(SELECT 1 FROM assignment_request_receipts WHERE mutation=? AND fingerprint=?)';
 const notices=out.filter(([kind,to])=>to&&to!==actor&&!seen.has(kind+to)&&seen.add(kind+to));if(!notices.length)return [];
 const due=request.acceptance?.agreedDate||request.brief.requestedDate||'';
 return [db.prepare('INSERT OR IGNORE INTO work_refs(ref,source_json,task_id,request_id,created_at) SELECT ?,?,?,?,?'+gate).bind(ref,JSON.stringify({system:'Local Alike',table:'Requests',id:request.id}),null,request.id,now,mutation,fingerprint),
  ...notices.map(([kind,to])=>db.prepare('INSERT OR IGNORE INTO work_notices(id,recipient,ref,kind,due_at,created_at) SELECT ?,?,?,?,?,?'+gate).bind(createHash('md5').update(ref+':'+kind+':'+request.revision+':'+to).digest('hex'),to,ref,kind,due,now,mutation,fingerprint))];
}
