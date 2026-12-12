import {value,type Dataset,type Entry} from './model';
export type ParticipantSummary={min:number|null;max:number|null;confirmed:number|null;target:number;count:number;invalid:boolean;state:string;percent:number;minimumPercent:number|null};
export function participantProgress(data:Dataset,entry:Entry):ParticipantSummary|null{
 if(entry.record.participants!==undefined)return entry.record.participants;
 const table=data.tables[entry.source];if(!table||!['Project','Exhibition'].includes(entry.source))return null;
 const number=(name:string)=>{const raw=value(table,entry.record,name).replace(/,/g,'').trim();return raw!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0?Number(raw):null;};
 const min=number('Minimum Pax'),max=number('Maximum Pax'),confirmed=number('Confirmed Pax');if(!(min&&min>0)&&!(max&&max>0))return null;
 const target=max&&max>0?max:min!,count=confirmed??0,invalid=!!min&&!!max&&min>max,state=confirmed===null?'Update confirmed pax':invalid?'Check pax targets':max&&count>max?'Over capacity':max&&count===max?'Full':min&&count>=min?'Minimum reached':min?`${min-count} more to minimum`:'Bookings open';
 return {min,max,confirmed,target,count,invalid,state,percent:Math.min(100,count/target*100),minimumPercent:min?Math.min(100,min/target*100):null};
}
