// One set of task-write rules for every route that saves a Tracker row (/api/studio and /api/marketing-operations).
// A route that writes tasks without these could complete an approval step without its approver, skip the workflow
// order, or overwrite the AI Workforce history and decisions kept in a task's Remarks.
import {assertNoOpenApprovals,assertNotApprovalCompletion,evaluateAfterWrite} from '@/lib/approvals/engine';

type WriteBody={sheet?:string;id?:string;changes?:Record<string,unknown>;taskGroup?:{mode?:string}};
const WORKFORCE='[AI-WORKFORCE:';
/** An AI Workforce assignment: its conversation, deliverable and Admin decisions live in the task's Remarks. */
export const workforceRemarks=(value:unknown)=>String(value??'').startsWith(WORKFORCE);
/** Approval steps are decided in Review only. Throws an Error carrying status 409 when one is in the way. */
export async function assertApprovalGuards(body:WriteBody){
 await assertNotApprovalCompletion(body);
 if(body.taskGroup?.mode==='complete'&&body.id&&['Planner','Project'].includes(String(body.sheet)))await assertNoOpenApprovals(body.sheet==='Planner'?'Content':'Project',body.id);
}
/** Completing a saved task, project or content runs the workflow cascade (v4.completeWorkflow) instead of a plain write. */
export const completesWorkflow=(body:WriteBody)=>!!body.id&&(body.sheet==='Planner'?/^(posted|published)$/i.test(String(body.changes?.['Prior/Status']||'').trim()):['Tracker','Project'].includes(String(body.sheet))&&/^(completed|done)$/i.test(String(body.changes?.Status||'').trim()));
/**
 * Why a plain record save may not change this task's Remarks, or '' when it may.
 * `current` is the task's saved Remarks ('' for a new task). Sending the unchanged value back is not a change.
 */
export function workforceRemarksRefusal(current:unknown,changes:Record<string,unknown>|undefined){
 if(!changes||!Object.hasOwn(changes,'Remarks'))return '';
 const next=String(changes.Remarks??'');
 if(workforceRemarks(current))return next===String(current??'')?'':'This is an AI Workforce task. Its remarks hold the conversation and decisions: update it from AI Workforce in Studio.';
 if(workforceRemarks(next))return 'AI Workforce assignments are created from AI Workforce in Studio, not by editing remarks.';
 return '';
}
/** Event-driven approval activation after a saved write. Never fails the save that already happened. */
export const afterTaskWrite=(body:{sheet?:string;id?:string;placement?:{type:string;id:string}},actor:string)=>evaluateAfterWrite(body,actor).catch(()=>null);
