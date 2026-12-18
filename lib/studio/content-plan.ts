import type {Destination} from './destinations';
export const bangkokDay=(at:number)=>new Date(at+25200000).toISOString().slice(0,10);
export function missingForPost(v:Destination){
 const missing=[];
 if(!v.caption?.trim())missing.push('caption');
 if(!v.format)missing.push('format');
 if(!v.account&&!v.pageId)missing.push('account');
 if(!(v.assets?.length||v.mediaUrl)||v.format==='Carousel'&&(v.assets?.length||0)<2||v.pageId&&!v.assets?.length)missing.push('media');
 return missing;
}
export function contentPlan(versions:Destination[],jobs:{id:string;at:number;status:string}[]){
 const dates=new Set<string>(),alerts:{at:number;message:string}[]=[];
 for(const v of versions){
  const job=jobs.find(j=>j.id===v.id),at=job?.at||v.plannedAt;
  if(!at)continue;
  dates.add(bangkokDay(at));
  if(v.liveUrl||v.manualPosted||job?.status==='published')continue;
  const missing=missingForPost(v);
  if(missing.length||job?.status==='failed'||!job)alerts.push({at,message:v.channel+' · '+(job?.status==='failed'?'Publishing failed':missing.length?'Missing '+missing.join(', '):'Planned time passed. Check publishing')});
 }
 return {dates:[...dates].sort(),alerts};
}
