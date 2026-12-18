import 'server-only';
import {callStudio} from './server';
import {entries,type Dataset} from './model';
import {contentReadiness} from './workflow';
import {CreativeError} from './creative-access';

export async function requireProduction(content:string,email:string){
 const data=await callStudio({action:'v4.studio',sheets:['Planner','Tracker'],currentUserEmail:email}) as unknown as Dataset;
 const entry=entries(data).find(e=>e.source==='Planner'&&e.record.id===content);
 const tasks=entry&&contentReadiness(data,entry);
 if(!tasks?.available||!tasks.ready||/^cancelled$/i.test(entry!.status.trim()))
  throw new CreativeError('Complete all production tasks before auto-post approval.',409);
}
