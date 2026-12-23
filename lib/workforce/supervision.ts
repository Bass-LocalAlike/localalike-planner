import type {Assignment,ProfileId} from './model';
import {ACCEPTANCE_DEPARTMENTS} from '../assignments/head-policy';
import type {Department} from '../assignments/model';
// AI agents belong to the same departments as staff: one list, one set of labels.
export const AI_DEPARTMENTS=Object.fromEntries(ACCEPTANCE_DEPARTMENTS.map(d=>[d.id,d.label])) as Record<Department,string>;
export type AgentDepartment=Department;
export const HOME_DEPARTMENT:Record<ProfileId,AgentDepartment>={coordinator:'central',social:'marketing',quality:'marketing',research:'marketing',ads:'marketing',join_tour:'sales',marketing_project:'projects',fund_outreach:'projects',proposal_fund:'finance',video:'marketing'};
/** The department an agent works for: a saved supervision choice wins over the default. */
export function agentDepartment(profile:ProfileId,control?:Pick<Assignment,'supervision'>):AgentDepartment{const saved=control?.supervision?.[profile]?.department;return saved&&Object.hasOwn(AI_DEPARTMENTS,saved)?saved:HOME_DEPARTMENT[profile];}
export type Supervision={followup?:{startHour:number;endHour:number;escalateAfterHours:number};owner:string;backup:string;department:AgentDepartment;responsibility:string;allowedActions:string;approvalRequirements:string;escalateTo:string;status:'active'|'paused'|'setup-incomplete';takeover?:{by:string;reason:string;from:string;until:string;outstanding:string};updatedBy:string;updatedAt:string};
export type SupervisionMember={email:string;name:string;taskAccess:boolean};
export const ACTION_APPROVALS=['Internal deliverable review','Content publication','External communications','Advertising launch or budget','Prices, discounts or customer commitments','Project scope or deadline','Contracts, funding or financial actions','Access or permission changes'] as const;
export function supervisionGaps(config?:Supervision){return [...(!config?.owner?['Owner needed']:[]),...(!config?.backup?['Backup needed']:[]),...(config?.owner&&config.backup===config.owner?['Owner and backup are the same person']:[]),...(!config?.responsibility?['Responsibility brief needed']:[]),...(!config?.escalateTo?['Escalation destination needed']:[])];}
export function supervisor(config:Supervision|undefined,now=Date.now()){const t=config?.takeover;return t&&Date.parse(t.from)<=now&&Date.parse(t.until)>now?t.by:config?.owner||'';}
export function validateSupervision(value:unknown,members:SupervisionMember[],actor:string,at:string):Supervision{
 const v=value as Supervision;if(!v||!Object.hasOwn(AI_DEPARTMENTS,v.department)||!['active','paused','setup-incomplete'].includes(v.status))throw Error('Choose a department and setup status.');
 const member=(input:string,label:string)=>{const email=typeof input==='string'?input.trim().toLowerCase():'';if(email&&!members.some(m=>m.email===email))throw Error('Choose an existing active company member for '+label+'.');return email;};
 const line=(input:string,label:string)=>{if(typeof input!=='string'||input.length>3000)throw Error('Check '+label+'.');return input.trim();};
 const next:Supervision={owner:member(v.owner,'owner'),backup:member(v.backup,'backup'),escalateTo:member(v.escalateTo,'escalation'),department:v.department,status:v.status,responsibility:line(v.responsibility,'responsibilities'),allowedActions:line(v.allowedActions,'allowed actions'),approvalRequirements:line(v.approvalRequirements,'approval requirements'),updatedBy:actor,updatedAt:at};
 if(v.status==='active'&&(!next.owner||!next.responsibility||!next.allowedActions||!next.approvalRequirements||!next.escalateTo))throw Error('Complete the owner, responsibilities, boundaries and escalation before enabling new responsibilities.');
 if(v.followup){const f=v.followup;if(!Number.isInteger(f.startHour)||!Number.isInteger(f.endHour)||f.startHour<0||f.endHour>24||f.startHour>=f.endHour||!Number.isInteger(f.escalateAfterHours)||f.escalateAfterHours<24||f.escalateAfterHours>168)throw Error('Use valid working hours and an escalation delay between 24 and 168 hours.');next.followup={...f};}
 if(v.takeover){const t=v.takeover,by=member(t.by,'backup takeover');if(!next.backup||by!==next.backup)throw Error('Only the configured backup can take over supervision.');if(!Number.isFinite(Date.parse(t.from))||!Number.isFinite(Date.parse(t.until))||Date.parse(t.until)<=Date.parse(t.from)||Date.parse(t.until)<=Date.parse(at))throw Error('Choose a valid takeover period.');const reason=line(t.reason,'takeover reason'),outstanding=line(t.outstanding,'outstanding work');if(!reason||!outstanding)throw Error('Record the takeover reason and outstanding work.');next.takeover={by,from:new Date(t.from).toISOString(),until:new Date(t.until).toISOString(),reason,outstanding};}
 return next;
}
export function canAnswerQuestion(a:Assignment,ref:string,actor:string){const event=a.events.find((e,i)=>(e.requestId||e.at+':'+i)===ref),route=a.events.filter(e=>e.questionRef===ref&&e.action==='question_route').at(-1)?.questionRoute||event?.questionRoute;return !!route?.respondent&&route.respondent.toLowerCase()===actor.trim().toLowerCase();}
export function approvalVersion(a:Assignment){return JSON.stringify({deliverable:a.deliverable&&{text:a.deliverable.text,url:a.deliverable.url,at:a.deliverable.at,actor:a.deliverable.actor},quality:a.qualityReview});}
export function validApproval(a:Assignment){return a.state==='approved'&&(!a.approvalDecision||a.approvalDecision.version===approvalVersion(a));}

export function routineHours(config:Supervision|undefined,now:Date){const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',hourCycle:'h23'}).format(now)),f=config?.followup||{startHour:9,endHour:18};return hour>=f.startHour&&hour<f.endHour;}
