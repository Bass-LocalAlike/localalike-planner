import {workflowRanks,completionStatus,closedTask,requiresExplicitTaskAction,postPublicationStep} from '../studio/workflow-order.mjs';
/** Plans only task status updates. Publication, reviews, payments and measurements stay separate. */
export function completionPlan(data,body){
 const table=data.tables.Tracker;if(!table)throw Error('Task data is unavailable. Refresh before completing.');
 const read=(row,name)=>String(row.values[table.schema.headers.indexOf(name)]||''),unique=row=>row.id&&table.rows.filter(r=>r.id===row.id).length===1;
 const done=table.schema.fields.find(f=>f.name==='Status')?.options?.find(completionStatus)||'Completed';
 const content=body.sheet==='Planner',parent=content||body.sheet==='Project';
 if(!(content?/^(posted|published)$/i.test(String(body.changes?.['Prior/Status']||'').trim()):completionStatus(body.changes?.Status))||!['Tracker','Project','Planner'].includes(body.sheet)||!body.id)throw Error('A saved task or project completion is required.');
 const targetTable=data.tables[body.sheet],targets=targetTable?.rows.filter(r=>r.id===body.id)||[];if(targets.length!==1)throw Error('The completion target is missing or duplicated.');
 const target=targets[0];let peers=[],earlier=[];
 if(parent)peers=table.rows.filter(r=>read(r,'Related Record Type')===(content?'Content':'Project')&&read(r,'Content Reference / Planner Row')===body.id);
 else{
  const type=read(target,'Related Record Type'),parentId=read(target,'Content Reference / Planner Row');
  if(parentId){
   for(const name of ['Related Record Type','Content Reference / Planner Row','Workflow Stage','Sequence'])if(body.expectedValues?.[name]===undefined||String(body.expectedValues[name])!==read(target,name))throw Error('Task order or relationship changed. Refresh before completing.');
   for(const name of ['Related Record Type','Content Reference / Planner Row','Workflow Stage','Sequence'])if(body.changes?.[name]!==undefined&&String(body.changes[name])!==read(target,name))throw Error('Save task order or relationship changes before completing.');
   const source=type==='Content'?'Planner':type==='Project'?'Project':type==='Exhibition'?'Exhibition':null,parentTable=source&&data.tables[source],parents=parentTable?.rows.filter(r=>r.id===parentId)||[];
   if(!parents.length)return {status:done,tasks:[]}; // No parent means only the explicitly selected task completes.
   if(parents.length!==1)throw Error('The linked record is missing or duplicated.');
   const projectType=source==='Project'?String(parents[0].values[parentTable.schema.headers.indexOf('Project Type')]||''):'';
   const category=type==='Content'?'Content':type==='Exhibition'||/exhibition|trade fair|conference booth|community fair|roadshow|pop-up booth/i.test(projectType)?'Exhibitions':/^join tour$/i.test(projectType)?'Join-Tour':'Projects';
   peers=table.rows.filter(r=>read(r,'Related Record Type')===type&&read(r,'Content Reference / Planner Row')===parentId);
   const ranks=workflowRanks(peers,read,category);earlier=ranks?peers.filter(r=>ranks.get(r.id)<ranks.get(target.id)):[];
  }
 }
 if(peers.some(r=>!unique(r)))throw Error('A linked task ID is missing or duplicated. Resolve it before completing.');
 const creatorLinked=content&&['Creator IDs','UGC Deliverable ID'].some(name=>String(target.values[targetTable.schema.headers.indexOf(name)]||'').trim());
 const automatic=(parent?peers:earlier).filter(r=>!closedTask(read(r,'Status'))&&!(content&&postPublicationStep(read(r,'Workflow Stage'),read(r,'Remarks'),creatorLinked)));
 if(automatic.length&&!body.taskCompletionAllowed)throw Error('Completing linked tasks requires Task Tracker edit access.');
 const protectedSteps=automatic.filter(r=>content?/payment|finance|rights|legal approval|compliance verification/i.test(read(r,'Workflow Stage'))||/\[UGC-GENERATION:v1:[^:]+:(collection|verification)\]/.test(read(r,'Remarks')):parent?/approv|verif|publish|posting|payment|finance|rights/i.test(read(r,'Workflow Stage'))||/\[UGC-GENERATION:v1:[^:]+:(collection|verification)\]/.test(read(r,'Remarks')):requiresExplicitTaskAction(read,r));if(protectedSteps.length)throw Error('Complete required approval, verification or publishing steps explicitly first: '+protectedSteps.map(r=>r.id).join(', '));
 return {status:done,tasks:automatic.map(row=>({id:row.id,changes:{Status:done},expectedValues:Object.fromEntries(['Status','Related Record Type','Content Reference / Planner Row','Workflow Stage','Sequence'].map(name=>[name,read(row,name)]))}))};
}
