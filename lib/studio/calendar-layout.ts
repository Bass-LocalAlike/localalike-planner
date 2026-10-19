import type {Entry} from './model';
export function weekSpans(items:Entry[],days:string[]){
 const lanes:number[]=[];
 return items.filter(item=>item.start&&item.end>item.start&&item.start<=days[6]&&item.end>=days[0]).sort((a,b)=>a.start.localeCompare(b.start)||b.end.localeCompare(a.end)||a.key.localeCompare(b.key)).map(entry=>{
  const start=entry.start<days[0]?0:days.indexOf(entry.start),end=entry.end>days[6]?6:days.indexOf(entry.end);
  let lane=lanes.findIndex(last=>last<start);if(lane<0)lane=lanes.length;lanes[lane]=end;
  return {entry,start,end,lane};
 });
}
