import 'server-only';
import {callStudio} from './server';
import {entries,type Dataset} from './model';
import {contentReadiness} from './workflow';
import {CreativeError} from './creative-access';

export async function requireProduction(content:string,email:string){
 const data=await callStudio({action:'v4.studio',sheets:['Planner','Tracker'],currentUserEmail:email}) as unknown as Dataset;
 const entry=entries(data).find(e=>e.source==='Planner'&&e.record.id===content);
 if(!data.tables.Tracker||!entry||entry.record.taskProgress&&entry.record.presentation)
  throw new CreativeError('Could not verify production tasks. Reload and try again.',409);
 const tasks=contentReadiness(data,entry,'auto-post');
 if(!tasks.available||!tasks.ready||/^cancell?ed$/i.test(entry.status.trim()))
  throw new CreativeError('Complete all production tasks before auto-post approval.',409);
}
