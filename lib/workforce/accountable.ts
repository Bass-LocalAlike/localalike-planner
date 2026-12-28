import type {Contact} from './email';
import {isMyTask} from '../studio/task-owner';
/**
 * The accountable person for an AI assignment is the team member the task is assigned to.
 * A saved assignee email decides; otherwise the assignee name must match exactly one directory entry, and that entry must be the signed-in person.
 */
export function isAccountable(task:{assignee:string;assignedEmail?:string},contacts:readonly Contact[],actor:string){
 const me=actor.trim().toLowerCase();if(!me)return false;
 if((task.assignedEmail||'').trim())return isMyTask(task.assignedEmail!,task.assignee,me);
 const matches=contacts.filter(c=>c.name.trim().toLowerCase()===task.assignee.trim().toLowerCase());
 return matches.length===1&&matches[0].email.trim().toLowerCase()===me;
}
/** Steps taken as the assignee: starting, resuming, pausing, handing on and returning the work. */
export const ASSIGNEE_ACTIONS=['start','question_pickup','wait','handoff','submit'] as const;
export const ASSIGNEE_REFUSAL='Only the person this assignment belongs to, or an Admin, can start, pause, hand off or return this work.';
