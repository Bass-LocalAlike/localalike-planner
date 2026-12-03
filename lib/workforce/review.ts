import type {Assignment} from './model';
export type ReviewTask={id:string;title:string;parentId?:string;parentSource?:string;assignment:Assignment};
export function isRoutineTask(task:ReviewTask){return /^(TEST ONLY|Standing (?:charter|duty))\b/i.test(task.title);}
/** Each real deliverable remains reviewable; reports accompany, never replace, its approval. */
export function reviewPackets<T extends ReviewTask>(tasks:T[]){
 const delivered=tasks.filter(t=>!isRoutineTask(t)&&t.assignment.deliverable);
 const isReport=(t:T)=>['research','quality'].includes(t.assignment.profile);
 const sameParent=(a:T,b:T)=>!!a.parentId&&!!a.parentSource&&a.parentId===b.parentId&&a.parentSource===b.parentSource;
 const work=delivered.filter(t=>!isReport(t));
 const packets=work.map(primary=>({primary,support:delivered.filter(t=>isReport(t)&&sameParent(t,primary))}));
 for(const report of delivered.filter(isReport))if(!work.some(t=>sameParent(t,report)))packets.push({primary:report,support:[]});
 return packets.sort((a,b)=>(b.primary.assignment.deliverable?.at||'').localeCompare(a.primary.assignment.deliverable?.at||''));
}

/** Use an author-provided summary when available. Legacy records get a labelled excerpt, never invented conclusions. */
export function reviewSummary(text:string){
 const blocks=text.trim().split(/\n\s*\n/).filter(Boolean);
 const index=blocks.findIndex(block=>/^(?:#{1,3}\s*)?(?:executive summary|summary|สรุป)(?:\s*[:—-]\s*|\s*\n|$)/i.test(block));
 const explicit=index>=0;
 const block=explicit?blocks[index].replace(/^(?:#{1,3}\s*)?(?:executive summary|summary|สรุป)\s*[:—-]?\s*/i,''):'';
 const source=(explicit?(block||blocks[index+1]||''):text).trim();
 const segments=Array.from(new Intl.Segmenter(undefined,{granularity:'word'}).segment(source));
 let words=0,end=source.length,truncated=false;
 for(const segment of segments){if(segment.isWordLike){if(words===100){end=segment.index;truncated=true;break;}words++;}}
 return {text:source.slice(0,end).trimEnd().replace(/\s+/g,' '),words,truncated,explicit};
}
