const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
export const workflowStages={
 Content:[['Prepare caption and brief','Content Brief','Brief by Norte','Brief'],['Design','Recording & Asset Preparation','Video Production','Artwork'],['Review and approve','Review & Publishing','Review','Approval'],['Publish','Publishing','Post','Posting','Publish content','Post content']],
 Projects:[['Confirm brief and objectives'],['Prepare activity/content plan'],['Review readiness and launch'],['Summarize results']],
 Exhibitions:[['Confirm registration and booking'],['Prepare booth/materials'],['Arrange logistics and staffing'],['Check setup'],['Follow up leads and summarize results']],
 'Join-Tour':[['Confirm tour details and booking link'],['Prepare promotional content'],['Publish promotion'],['Check bookings before departure'],['Collect feedback and results']]
};
/** A missing order never creates inferred predecessors. Tasks in one stage are parallel. */
export function workflowRanks(rows,read,category){
 const groups=workflowStages[category]||[],stageRank=row=>groups.findIndex(group=>group.some(stage=>norm(stage)===norm(read(row,'Workflow Stage'))));
 if(rows.every(row=>stageRank(row)>=0))return new Map(rows.map(row=>[row.id,stageRank(row)]));
 if(!rows.every(row=>/^[1-9]\d*(?:\.\d+)?$/.test(String(read(row,'Sequence')).trim())))return null;
 return new Map(rows.map(row=>{const stage=norm(read(row,'Workflow Stage')),same=stage?rows.filter(r=>norm(read(r,'Workflow Stage'))===stage):[row];return [row.id,Math.min(...same.map(r=>Number(read(r,'Sequence'))))];}));
}
export const completionStatus=value=>/^(completed|done)$/i.test(String(value||'').trim());
export const closedTask=value=>completionStatus(value)||/^cancell?ed$/i.test(String(value||'').trim());
export function requiresExplicitTaskAction(read,row){return /approv|verif|review|publish|posting|payment|finance|rights/i.test(read(row,'Workflow Stage'))||/\[UGC-GENERATION:v1:[^:]+:(collection|verification)\]/.test(read(row,'Remarks'));}
