export type FollowupSchedule={mode:'date'|'before'|'deadline'|'overdue'|'recurring'|'none';at?:string;days?:number;intervalDays?:number;reminders:boolean};
export type Followup={assignedBy?:string;id:string;ref:string;owner:string;revision:number;schedule:FollowupSchedule;status:'active'|'paused'|'completed'|'removed'|'closed';lastAt:string;nextAt:string;closedByTask?:boolean;resumeStatus?:'active'|'paused';createdAt:string;updatedAt:string};
export function scheduleInput(raw:unknown):FollowupSchedule{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Choose a follow-up schedule.');const s=raw as FollowupSchedule;
 if(!['date','before','deadline','overdue','recurring','none'].includes(s.mode)||typeof s.reminders!=='boolean')throw Error('Choose a valid follow-up schedule.');
 if(['date','recurring'].includes(s.mode)&&(!s.at||!/^\d{4}-\d{2}-\d{2}T/.test(s.at)||!Number.isFinite(Date.parse(s.at))))throw Error('Choose a follow-up date and time.');
 if(s.mode==='before'&&(!Number.isInteger(s.days)||s.days!<0||s.days!>365))throw Error('Choose from 0 to 365 days before the deadline.');
 if(s.mode==='recurring'&&(!Number.isInteger(s.intervalDays)||s.intervalDays!<1||s.intervalDays!>365))throw Error('Choose a recurrence of 1 to 365 days.');
 return {mode:s.mode,reminders:s.reminders,...(['date','recurring'].includes(s.mode)?{at:new Date(s.at!).toISOString()}:{}),...(s.mode==='before'?{days:s.days}:{}),...(s.mode==='recurring'?{intervalDays:s.intervalDays}: {})};
}
export function nextFollowup(schedule:FollowupSchedule,deadline:string,lastAt='',now=Date.now()){
 if(schedule.mode==='none')return '';if(schedule.mode==='date')return schedule.at!;
 if(schedule.mode==='recurring'){const first=Date.parse(schedule.at!),interval=schedule.intervalDays!*86400000;return new Date(lastAt?first+Math.max(0,Math.floor((Date.parse(lastAt)-first)/interval)+1)*interval:first).toISOString();}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(deadline))return '';const base=Date.parse(deadline+'T09:00:00+07:00');return new Date(base+(schedule.mode==='before'?-schedule.days!*86400000:schedule.mode==='overdue'?86400000:0)).toISOString();
}
export function reconcileFollowup(f:Followup,deadline:string,finished:boolean,now=Date.now()):Followup{
 if(['removed','completed'].includes(f.status))return f;
 if(finished)return {...f,status:'closed',closedByTask:true,resumeStatus:f.status==='paused'?'paused':'active',nextAt:''};
 if(f.status==='closed'&&!f.closedByTask)return f;
 if(f.status==='paused'||f.status==='closed'&&f.resumeStatus==='paused')return {...f,status:'paused',closedByTask:false,nextAt:''};
 return {...f,status:'active',closedByTask:false,nextAt:nextFollowup(f.schedule,deadline,f.lastAt,now)};
}
export type AssignmentOptions={followupOwner?:string;recipientEmail?:string;priority:'Low'|'Normal'|'High'|'Urgent';approvalRequired:boolean;reviewer:string;followup?:FollowupSchedule;acceptanceHours?:number;unassignedHours?:number;progressHours?:number;allowAgentReminders?:boolean;coordinatorReminderHours?:number};
export function assignmentOptions(raw:unknown,actor:string):AssignmentOptions|undefined{
 if(raw===undefined)return;if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Check assignment options.');const o=raw as AssignmentOptions;
 if(!['Low','Normal','High','Urgent'].includes(o.priority)||typeof o.approvalRequired!=='boolean')throw Error('Choose task priority and approval settings.');const reviewer=(o.reviewer||actor).trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reviewer))throw Error('Choose a reviewer.');
 const times:Partial<AssignmentOptions>={};for(const k of ['acceptanceHours','unassignedHours','progressHours','coordinatorReminderHours'] as const)if(o[k]!==undefined){if(!Number.isInteger(o[k])||o[k]!<1||o[k]!>8760)throw Error('Monitoring intervals must be from 1 to 8760 hours.');times[k]=o[k];}
const followupOwner=(o.followupOwner||actor).trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(followupOwner))throw Error('Choose an authorized follow-up owner.');const recipient=(o.recipientEmail||'').trim().toLowerCase();if(recipient&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient))throw Error('Choose an existing responsible person.');
if(o.allowAgentReminders!==undefined&&typeof o.allowAgentReminders!=='boolean')throw Error('Choose coordinator reminder permission.');if(o.allowAgentReminders&&!o.coordinatorReminderHours)throw Error('Set the coordinator reminder interval.');
 return {...(o.followup?{followupOwner}:{}),...(o.allowAgentReminders!==undefined?{allowAgentReminders:o.allowAgentReminders}:{}),...(recipient?{recipientEmail:recipient}:{}),priority:o.priority,approvalRequired:o.approvalRequired,reviewer,...(o.followup?{followup:scheduleInput(o.followup)}:{}),...times};
}
