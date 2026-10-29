import {isoDate,moveDates,validDate,value,type Entry,type Table} from './model';
export function dateChanges(entry:Entry,target:string,field?:string):Record<string,string>{
 if(!validDate(target))throw new Error('Choose a valid date.');
 if(!field)return moveDates(entry,target);
 if(!entry.milestones?.some(m=>m.field===field))throw new Error('Choose a milestone from this card.');
 return {[field]:target};
}
export function dateMoveWarnings(table:Table,entry:Entry,changes:Record<string,string>){
 const date=(field:string)=>changes[field]||entry.record.rawDates?.[field]?.slice(0,10)||isoDate(value(table,entry.record,field));
 const warnings:string[]=[];
 if(date('Start Date')&&date('End Date')&&date('Start Date')>date('End Date'))warnings.push('Start Date is after End Date.');
 if(date('Booking Deadline')&&date('Departure Date')&&date('Booking Deadline')>date('Departure Date'))warnings.push('Booking closes after departure.');
 if(date('Registration Deadline')&&date('Start Date')&&date('Registration Deadline')>date('Start Date'))warnings.push('Registration closes after the event starts.');
 return warnings;
}
export function canMoveField(table:Table|undefined,field:string){const f=table?.schema.fields.find(f=>f.name===field);return !!f?.editable&&!f.id&&!f.formulaControlled&&!f.derived;}
