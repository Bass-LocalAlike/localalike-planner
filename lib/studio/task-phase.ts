import {value,type Dataset,type RecordRow} from './model';
export function postPublicationTask(data:Dataset,parent:RecordRow,task:RecordRow){
 const planner=data.tables.Planner,tracker=data.tables.Tracker;
 if(!planner||!tracker||!(value(planner,parent,'Creator IDs').trim()||value(planner,parent,'UGC Deliverable ID').trim()))return false;
 const stage=value(tracker,task,'Workflow Stage').trim();
 return /^(collect performance report|verify performance and usage rights|performance collection|performance verification|rights review)$/i.test(stage);
}
