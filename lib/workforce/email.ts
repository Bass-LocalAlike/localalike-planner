import {isoDate} from '../studio/model';
import type {Assignment} from './model';
export type Contact={name:string;email:string};
export const COORDINATOR_SENDER='bass@localalike.com';
export function directoryContacts(directory:{headers?:string[];schema?:{headers:string[]};rows:Array<{values:string[]}>}):Contact[]{
 const headers=directory.headers||directory.schema?.headers||[],name=headers.includes('Active Members')?headers.indexOf('Active Members'):headers.indexOf('Display Name'),status=headers.indexOf('Status'),email=headers.findIndex(h=>/^(email|email address)$/i.test(h.trim()));
 return directory.rows.flatMap(row=>{const n=String(row.values[name]||'').trim(),e=String(row.values[email]||'').trim().toLowerCase();return n&&(status<0||String(row.values[status]||'').trim().toLowerCase()==='active')?[{name:n,email:/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(e)?e:''}]:[];});
}
export function requestContact(name:string,contacts:Contact[]){const matches=contacts.filter(c=>c.name.toLowerCase()===name.trim().toLowerCase());return matches.length===1?{...matches[0],email:COORDINATOR_SENDER}:null;}
export function requestEmail(task:{id:string;title:string;brief:string;deadline:string;assignee:string;assignment:Assignment},contacts:Contact[],now=new Date().toISOString()){
 const r=task.assignment.request;if(!r)return null;
 const owner=requestContact(task.assignee,contacts),deadline=isoDate(task.deadline),today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now)),email=r.email;
 let blocked='';if(!owner)blocked='The named data owner is missing or ambiguous in Team Directory.';
 else if(task.assignee!==r.recipient)blocked='The task owner changed. Reconcile the request recipient before emailing.';
 else if(!deadline)blocked='A confirmed deadline is required.';
 else if(email?.status==='unknown')blocked='Previous email delivery is uncertain. Check Sent mail before retrying.';
 else if(r.stage!=='requested'||task.assignment.state==='approved'||task.assignment.state==='blocked')blocked='This request is received, verified, closed or blocked; no automatic follow-up.';
 else if((email?.sentCount||0)>=3)blocked='Initial request and two follow-ups are already recorded. Escalate to Bass.';
 else if(email?.lastSentAt&&(Date.parse(now)-Date.parse(email.lastSentAt)<86400000||deadline>=today))blocked='Follow up only after the deadline and at least one day after the last email.';
 const kind=email?.lastSentAt?'followup':'request';
 return {from:COORDINATOR_SENDER,to:owner?.email||'',kind,canSend:!blocked,blocked,threadId:email?.threadId||'',subject:`[Planner data ${task.id}] ${task.title}`.slice(0,250),body:`Hi ${r.recipient},\n\n${kind==='followup'?'Following up on this outstanding data request.':'Please help with this data request from Bass’s marketing team.'}\n\nDepartment: ${r.department}\nNamed data owner: ${r.recipient}\nTask: ${task.id} — ${task.title}\nRequired information and acceptance criteria:\n${task.brief}\n\nDeadline (Asia/Bangkok): ${deadline}\n\nPlease reply in this email thread with the requested information or its source link. If it is delayed, please give the missing items and an expected delivery date.\n\nPlanner: https://planner.localalike.com/ai-workforce\n\nThank you,\nTeam Coordinator, on behalf of Bass\nLocal Alike`,deliveryNote:'Owner-confirmed routing: all Local Alike task emails go to bass@localalike.com. The named data owner comes from the planner. The connected Gmail worker sends; this page only prepares and records evidence.'};
}
