import {questionRecords} from './questions';
import {isSpecialist,PROFILES,type Assignment,type ProfileId} from './model';
export const OWNER='bass@localalike.com';
export function isOwner(actor:string){return actor.trim().toLowerCase()===OWNER;}
export function controlTask<T extends {title:string;assignment:Assignment}>(tasks:T[]){const matches=tasks.filter(t=>t.assignment.profile==='coordinator'&&/^Standing charter\b/i.test(t.title));return matches.length===1?matches[0]:undefined;}
export function agentEnabled(profile:ProfileId,control?:Assignment){
 const s=control?.supervision?.[profile];
 if(isSpecialist(profile))return !!(control?.agentControls?.[profile]&&s?.status==='active'&&s.owner&&s.backup&&s.owner!==s.backup&&s.escalateTo&&s.allowedActions&&s.approvalRequirements&&s.responsibility);
 if(control?.supervision?.[profile]?.status==='paused')return false;return control?.agentControls?.[profile]??['coordinator','social','quality','research'].includes(profile);}
export function agentStates(control?:Assignment){return Object.fromEntries(PROFILES.map(p=>[p.id,agentEnabled(p.id,control)]));}
export function pendingQuestions(assignment:Assignment){return questionRecords(assignment).filter(q=>q.status==='open');}
