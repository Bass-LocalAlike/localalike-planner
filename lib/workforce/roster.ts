// AI members as part of the team: one roster for People & Access, the org chart and AI Office.
// Department and supervision come from the coordinator's standing charter, the same record AI Office saves to.
import {AGENT_IDENTITIES} from '@/app/workforce/agent-identity';
import type {Dataset,RecordRow} from '../studio/model';
import {decode,PROFILES,type Assignment,type ProfileId} from './model';
import {agentDepartment,AI_DEPARTMENTS,type AgentDepartment} from './supervision';

export type AiMember={id:ProfileId;name:string;role:string;department:AgentDepartment;departmentLabel:string;owner:string;backup:string;status:'active'|'paused'|'setup-incomplete'};

/** The standing charter, or undefined when none or several exist (nobody can say which is in force). */
export function charter(data:Dataset):Assignment|undefined{
 const t=data.tables?.Tracker,at=t?.schema.headers.indexOf('Remarks')??-1,title=t?.schema.headers.indexOf('Task Description')??-1;
 if(!t||at<0||title<0)return undefined;
 const found=(t.rows as RecordRow[]).flatMap(row=>{if(!/^Standing charter\b/i.test(String(row.values[title]||'')))return [];try{const a=decode(String(row.values[at]||''));return a?.profile==='coordinator'?[a]:[];}catch{return [];}});
 return found.length===1?found[0]:undefined;
}

/** Every AI member that does work. */
export function aiRoster(data:Dataset):AiMember[]{
 const control=charter(data);
 return PROFILES.map(p=>{const s=control?.supervision?.[p.id],department=agentDepartment(p.id,control);return {id:p.id,name:AGENT_IDENTITIES[p.id].name,role:AGENT_IDENTITIES[p.id].role,department,departmentLabel:AI_DEPARTMENTS[department],owner:s?.owner||'',backup:s?.backup||'',status:s?.status||'setup-incomplete'};});
}
