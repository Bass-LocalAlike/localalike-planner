import {addDays,iso,type Entry} from './model';

export function calendarDays(anchor:Date,weekly=false){
 const first=weekly?anchor:new Date(anchor.getFullYear(),anchor.getMonth(),1,12);
 const offset=first.getDay();
 const monthLength=new Date(anchor.getFullYear(),anchor.getMonth()+1,0).getDate();
 const count=weekly?7:Math.ceil((monthLength+offset)/7)*7;
 return Array.from({length:count},(_,index)=>addDays(iso(first),index-offset));
}

export function weekSpans(items:Entry[],days:string[]){
 const lanes:number[]=[];
 return items.filter(item=>item.start&&item.end>item.start&&item.start<=days[6]&&item.end>=days[0]).sort((a,b)=>a.start.localeCompare(b.start)||b.end.localeCompare(a.end)||a.key.localeCompare(b.key)).map(entry=>{
  const start=entry.start<days[0]?0:days.indexOf(entry.start),end=entry.end>days[6]?6:days.indexOf(entry.end);
  let lane=lanes.findIndex(last=>last<start);if(lane<0)lane=lanes.length;lanes[lane]=end;
  return {entry,start,end,lane};
 });
}

/** Keep history available without letting it consume active calendar lanes. */
export function calendarSections(items:Entry[],isFinished:(entry:Entry)=>boolean){
 const active:Entry[]=[],finished:Entry[]=[];
 for(const entry of items)(isFinished(entry)?finished:active).push(entry);
 return {active,finished};
}
