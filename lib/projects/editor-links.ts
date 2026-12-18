import {callStudio} from '../studio/server';
import {projectEntries} from '../studio/project-scope';
import type {Dataset} from '../studio/model';

export async function editorLinks(email:string,project:string){
 const data=await callStudio({action:'v4.studio',sheets:['Project','Planner','Tracker'],currentUserEmail:email},2,undefined,project) as unknown as Dataset;
 const options=projectEntries(data,project,'Projects')
  .filter(entry=>entry.source==='Tracker'||entry.source==='Planner')
  .map(entry=>({ref:'marketing:'+entry.source+':'+entry.record.id,title:entry.title,
   kind:entry.source==='Tracker'?'Artwork / task':'Content',status:entry.status,
   href:'/project-editor?project='+encodeURIComponent(project),parentProjectId:project}));
 return {options,warnings:[]};
}
