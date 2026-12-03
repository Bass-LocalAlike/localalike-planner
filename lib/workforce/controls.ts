import {PROFILES,type Assignment,type ProfileId} from './model';
export const OWNER='bass@localalike.com';
export function isOwner(actor:string){return actor.trim().toLowerCase()===OWNER;}
export function controlTask<T extends {title:string;assignment:Assignment}>(tasks:T[]){const matches=tasks.filter(t=>t.assignment.profile==='coordinator'&&/^Standing charter\b/i.test(t.title));return matches.length===1?matches[0]:undefined;}
export function agentEnabled(profile:ProfileId,control?:Assignment){return control?.agentControls?.[profile]??['coordinator','social','quality','research'].includes(profile);}
export function agentStates(control?:Assignment){return Object.fromEntries(PROFILES.map(p=>[p.id,agentEnabled(p.id,control)]));}
export function pendingQuestions(assignment:Assignment){return assignment.events.flatMap((event,index)=>{
 if(event.action!=='ask'&&!(event.action==='message'&&/^\[(Decision needed|Coordination gap|Review needed)\]/i.test(event.text)))return [];
 const ref=event.requestId||event.at+':'+index;
 return assignment.events.some(e=>e.action==='answer'&&e.questionRef===ref)?[]:[{ref,text:event.text,at:event.at,brief:event.brief}];
});}
