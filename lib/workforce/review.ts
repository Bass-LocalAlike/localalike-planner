import type {Assignment} from './model';
export type ReviewTask={id:string;title:string;parentId?:string;parentSource?:string;assignment:Assignment};
export function isRoutineTask(task:ReviewTask){return !!task.assignment.conversationRootId||/^(TEST ONLY|Standing (?:charter|duty))\b/i.test(task.title);}
/** Each real deliverable remains reviewable; reports accompany, never replace, its approval. */
export function reviewPackets<T extends ReviewTask>(tasks:T[]){
 const delivered=tasks.filter(t=>!isRoutineTask(t)&&t.assignment.deliverable);
 const isReport=(t:T)=>['research','quality'].includes(t.assignment.profile);
 const sameParent=(a:T,b:T)=>!!a.parentId&&!!a.parentSource&&a.parentId===b.parentId&&a.parentSource===b.parentSource;
 const packets=delivered.map(primary=>({primary,support:isReport(primary)?[]:delivered.filter(t=>t.id!==primary.id&&isReport(t)&&sameParent(t,primary))}));
 return packets.sort((a,b)=>(b.primary.assignment.deliverable?.at||'').localeCompare(a.primary.assignment.deliverable?.at||''));
}
