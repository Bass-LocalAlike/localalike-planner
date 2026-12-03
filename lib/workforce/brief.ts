export const CONTENT_KINDS=['facebook','instagram','calendar','team','image','document','ads','tour'] as const;
export type AgentBrief={request:string;done:string;blocked:string;decision:string;kind:typeof CONTENT_KINDS[number];priority:'normal'|'low'|'urgent';priorityReason?:string};
export const AGENT_WRITING_DEFAULT='Every agent message, question, blocker and deliverable must include quickReview: request (one clear sentence, <=180 characters), done (verified result), blocked (specific blocker or None), decision (exact owner decision and recommendation, or No decision needed), kind, priority. Done + blocked + decision must total <=60 words. Use short plain sentences; distinguish verified facts from plans; do not repeat background or IDs. Urgent requires priorityReason. Put complete content, evidence and links in text, organized under descriptive headings with short paragraphs. No excerpts, no invented summaries, no inferred approvals. Summarize existing reports using action summarize without changing their original text or state.';
export function wordCount(text:string){return Array.from(new Intl.Segmenter(undefined,{granularity:'word'}).segment(text)).filter(s=>s.isWordLike).length;}
export function validateBrief(value:unknown):AgentBrief{
 if(!value||typeof value!=='object')throw Error('A real quick review is required: request, done, blocked and decision.');
 const b=value as AgentBrief;
 for(const key of ['request','done','blocked','decision'] as const)if(typeof b[key]!=='string'||!b[key].trim()||b[key].length>800)throw Error('Complete the quick review field: '+key+'.');
 if(b.request.length>180||/[\r\n]/.test(b.request))throw Error('Use one short request sentence (maximum 180 characters).');
 if(wordCount([b.done,b.blocked,b.decision].join(' '))>60)throw Error('Quick review must total 60 words or fewer. Rewrite it; do not truncate it.');
 if(!CONTENT_KINDS.includes(b.kind)||!['normal','low','urgent'].includes(b.priority))throw Error('Choose a content type and priority.');
 if(b.priority==='urgent'&&(typeof b.priorityReason!=='string'||!b.priorityReason.trim()||b.priorityReason.length>180))throw Error('Explain why this is urgent (maximum 180 characters).');
 return {request:b.request.trim(),done:b.done.trim(),blocked:b.blocked.trim(),decision:b.decision.trim(),kind:b.kind,priority:b.priority,...(b.priority==='urgent'?{priorityReason:b.priorityReason!.trim()}:{})};
}
export const briefSchema={type:'object',properties:{request:{type:'string',maxLength:180},done:{type:'string'},blocked:{type:'string'},decision:{type:'string'},kind:{type:'string',enum:CONTENT_KINDS},priority:{type:'string',enum:['normal','low','urgent']},priorityReason:{type:'string',maxLength:180}},required:['request','done','blocked','decision','kind','priority'],additionalProperties:false};
