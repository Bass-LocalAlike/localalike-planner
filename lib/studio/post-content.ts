import {postPublicationTask} from './task-phase';
import {completed,completionValue,terminal} from './actions';
import {value,type Dataset,type Table} from './model';

type StudioCall=(body:Record<string,unknown>)=>Promise<unknown>;
type Request={
 id?:string;requestId?:string;changes?:Record<string,unknown>;expectedValues?:Record<string,string>;
 actorEmail:string;actorName:string;
};
const status='Status', reference='Content Reference / Planner Row', type='Related Record Type';
const linked=(tracker:Table,id:string)=>tracker.rows.filter(row=>value(tracker,row,type)==='Content'&&value(tracker,row,reference)===id);

async function taskRequestId(requestId:string,taskId:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([requestId,taskId])));
 return 'post-task-'+Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}

export async function postContentWithTasks(call:StudioCall,request:Request,canEditTasks:()=>Promise<boolean>){
 const {id,requestId,changes,expectedValues,actorEmail,actorName}=request;
 if(!id||!requestId||!/^[A-Za-z0-9._:-]{8,100}$/.test(requestId)||changes?.['Prior/Status']!=='Posted'){
  throw new Error('A saved content record and a valid Mark Posted request are required.');
 }
 const actor={actorEmail,actorName};
 const contentWrite={...actor,sheet:'Planner',id,requestId,changes,expectedValues,intent:'markPosted'};
 const snapshot=async()=>(await call({action:'v4.studio',sheets:['Planner','Tracker']})) as Dataset;
 const before=await snapshot(),tracker=before.tables.Tracker,planner=before.tables.Planner;
 if(!tracker||!planner)throw new Error('Could not verify the content and linked tasks. Refresh and try again.');
 const parents=planner.rows.filter(row=>row.id===id);
 if(parents.length!==1)throw new Error('This content ID is missing or duplicated. Refresh before posting.');
 const publishStatus=value(planner,parents[0],'Prior/Status');
 if(/^(posted|published|cancell?ed)$/i.test(publishStatus.trim())||completed(before,publishStatus,'Planner')){
  throw new Error('This content is already posted or closed. Refresh to see its current status.');
 }
 // Even older drafts must prove the source status has not changed before publishing.
 contentWrite.expectedValues={...expectedValues,'Prior/Status':expectedValues?.['Prior/Status']??publishStatus};
 const tasks=linked(tracker,id);
 const pending=tasks.filter(row=>!postPublicationTask(before,parents[0],row)&&!terminal(before,value(tracker,row,status),'Tracker'));
 const done=completionValue(tracker)||tracker.schema.fields.find(field=>field.name===status)?.options?.find(option=>completed(before,option,'Tracker'));
 if(pending.length&&(!done||!await canEditTasks())){
  throw new Error('Completing linked tasks requires Task Tracker edit access and a completion status.');
 }
 if(tasks.some(row=>!row.id||tracker.rows.filter(task=>task.id===row.id).length!==1)){
  throw new Error('A linked task has a missing or duplicate ID. Resolve it before marking the content Posted.');
 }
 await call({action:'v4.validateRecord',...contentWrite});
 const updates=await Promise.all(pending.map(async row=>({
  ...actor,sheet:'Tracker',id:row.id,requestId:await taskRequestId(requestId,row.id),
  changes:{[status]:done},expectedValues:{[status]:value(tracker,row,status),[reference]:id,[type]:'Content'},
 })));
 for(const update of updates)await call({action:'v4.validateRecord',...update});
 let confirmed=0;
 try{
  for(const update of updates){
   await call({action:'v4.writeRecord',...update});
   confirmed++;
  }
  const after=await snapshot(),latestTracker=after.tables.Tracker;
  if(!latestTracker)throw new Error('The linked task statuses could not be verified.');
  const latest=linked(latestTracker,id);
  if(latest.length!==tasks.length||tasks.some(task=>!latest.some(current=>current.id===task.id))||
     latest.some(row=>!postPublicationTask(after,after.tables.Planner!.rows.find(r=>r.id===id)!,row)&&!terminal(after,value(latestTracker,row,status),'Tracker'))){
   throw new Error('Linked tasks changed during posting. Refresh and try again.');
  }
 }catch(reason){
  const detail=reason instanceof Error?reason.message:'Task update failed.';
  throw new Error(`Content was not marked Posted. ${confirmed} of ${updates.length} task updates were confirmed. ${detail}`);
 }
 try{
  return await call({action:'v4.writeRecord',...contentWrite});
 }catch(reason){
  const detail=reason instanceof Error?reason.message:'Save failed.';
  throw new Error(`Linked tasks are complete, but the content save could not be confirmed. ${detail}`);
 }
}
