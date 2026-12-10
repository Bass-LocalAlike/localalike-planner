/** Timeline presentation and workflow use the same deterministic order. */
export function timelineTasks(rows,read){return [...rows].sort((a,b)=>{const x=Number(read(a,'Sequence')),y=Number(read(b,'Sequence'));return (x>0?x:Infinity)-(y>0?y:Infinity)||a.row-b.row;});}
export function workflowRanks(rows,read){return new Map(timelineTasks(rows,read).map((row,index)=>[row.id,index]));}
export const completionStatus=value=>/^(completed|done)$/i.test(String(value||'').trim());
export const closedTask=value=>completionStatus(value)||/^cancell?ed$/i.test(String(value||'').trim());
export function requiresExplicitTaskAction(read,row){return /approv|verif|review|publish|posting|payment|finance|rights/i.test(read(row,'Workflow Stage'))||/\[UGC-GENERATION:v1:[^:]+:(collection|verification)\]/.test(read(row,'Remarks'));}

export function postPublicationStep(stage,remarks,creatorLinked){return !!creatorLinked&&(/^(collect performance report|verify performance and usage rights|performance collection|performance verification|rights review)$/i.test(String(stage).trim())||/^\[UGC-GENERATION:v1:[A-Za-z0-9_-]+:(collection|verification)\]/.test(String(remarks)));}
