'use client';
// One look per task type, wherever a task card appears (timeline, list, calendar, My Work):
// approval steps are orange with a shield, AI tasks carry the AI gradient and their agent's animated head.
import {ShieldCheck} from 'lucide-react';
import type {RecordRow} from '@/lib/studio/model';
import AgentCharacter from '@/app/workforce/agent-character';
import {AGENT_IDENTITIES} from '@/app/workforce/agent-identity';
import './task-kinds.css';

export type TaskKind='approval'|'ai'|'';
export const taskKind=(row?:RecordRow):TaskKind=>row?.approval?'approval':row?.aiAgent?'ai':'';

/** The marker shown before a task's title: the agent's animated head for AI, a shield for approvals. */
export function TaskKindMark({row,size=22}:{row?:RecordRow;size?:number}){
 const kind=taskKind(row);
 // AI work waiting for approval keeps the orange approval card but always shows its agent's head.
 if(kind==='approval'&&row?.aiAgent){
  const who=AGENT_IDENTITIES[row.aiAgent as keyof typeof AGENT_IDENTITIES];
  return <span className="task-kind-mark task-kind-ai-mark" title={(who?who.name:'AI')+' · work waiting for approval'}><AgentCharacter profile={row.aiAgent} size={size}/><span className="sr-only">{'Approval request for AI work'+(who?' by '+who.name:'')+': '}</span></span>;
 }
 if(kind==='approval')return <span className="task-kind-mark task-kind-approval-mark" title="Approval request"><ShieldCheck size={Math.round(size*0.72)} aria-hidden="true"/><span className="sr-only">Approval request: </span></span>;
 if(kind==='ai'&&row?.aiAgent){
  const who=AGENT_IDENTITIES[row.aiAgent as keyof typeof AGENT_IDENTITIES];
  return <span className="task-kind-mark task-kind-ai-mark" title={who?who.name+' · AI '+who.role:'AI task'}><AgentCharacter profile={row.aiAgent} size={size}/><span className="sr-only">{who?'AI task by '+who.name+': ':'AI task: '}</span></span>;
 }
 return null;
}
