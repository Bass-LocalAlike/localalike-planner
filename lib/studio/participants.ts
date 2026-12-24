import {value,type Dataset,type Entry} from './model';
export type ParticipantSummary={label?:string;unit?:string;min:number|null;max:number|null;confirmed:number|null;target:number;count:number;invalid:boolean;state:string;percent:number;minimumPercent:number|null};
export function participantProgress(data:Dataset,entry:Entry):ParticipantSummary|null{
 if(entry.record.participants!==undefined)return entry.record.participants;
 // A project's chosen progress highlight (participants, registrations, views…) replaces the fixed pax columns.
 const kpi=entry.record.kpiHighlight;if(kpi&&kpi.label){const count=kpi.current??0,target=kpi.target&&kpi.target>0?kpi.target:0;return {label:kpi.label,unit:kpi.unit,min:null,max:target||null,confirmed:kpi.current,target:target||Math.max(count,1),count,invalid:false,state:kpi.current===null?'Update '+kpi.label.toLowerCase():target?(count>=target?'Target reached':(target-count).toLocaleString()+' to target'):'No target set',percent:target?Math.min(100,count/target*100):0,minimumPercent:null};}
 // Projects show only their chosen highlight; with none chosen they show tasks only, never the old pax columns.
 const table=data.tables[entry.source];if(!table||entry.source!=='Exhibition')return null;
 const number=(name:string)=>{const raw=value(table,entry.record,name).replace(/,/g,'').trim();return raw!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0?Number(raw):null;};
 const min=number('Minimum Pax'),max=number('Maximum Pax'),confirmed=number('Confirmed Pax');if(!(min&&min>0)&&!(max&&max>0))return null;
 const target=max&&max>0?max:min!,count=confirmed??0,invalid=!!min&&!!max&&min>max,state=confirmed===null?'Update confirmed pax':invalid?'Check pax targets':max&&count>max?'Over capacity':max&&count===max?'Full':min&&count>=min?'Minimum reached':min?`${min-count} more to minimum`:'Bookings open';
 return {min,max,confirmed,target,count,invalid,state,percent:Math.min(100,count/target*100),minimumPercent:min?Math.min(100,min/target*100):null};
}
