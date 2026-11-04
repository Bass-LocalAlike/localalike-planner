import {demo,numeric,type MasterRow,type MasterTable} from './model';
export type QualityIssue={key:string;bookingId:string;title:string;kind:'Prediction'|'Missing data'|'Formula error'|'Broken link';field:string;detail:string};
export const predictedClosure=(r:MasterRow)=>/PREDICTION[\s\S]{0,160}(closure|closed|date unknown)/i.test(r.values.Notes||'');
export function bookingQuality(tables:Record<string,MasterTable>):QualityIssue[]{
 const bookings=(tables['SALES PIPELINE']?.rows||[]).filter(r=>!demo(r)),out:QualityIssue[]=[];
 const add=(r:MasterRow,kind:QualityIssue['kind'],field:string,detail:string)=>out.push({key:r.id+':'+field+':'+kind,bookingId:r.id,title:r.values['Project / Inquiry']||r.id,kind,field,detail});
 for(const r of bookings){const v=r.values,closed=/^Closed:/.test(v.Status||'');
 if(predictedClosure(r))add(r,'Prediction','Closed Date','Estimated closure date. Verify before treating monthly rejection totals as historical fact.');
 if(!v['Sales Owner']||/^(none|n\/a|unassigned)$/i.test(v['Sales Owner']))add(r,'Missing data','Sales Owner','Assign a responsible salesperson.');
 if(!v['First Contact Date'])add(r,'Missing data','First Contact Date','Original inquiry date is missing; do not substitute the import date.');
 if(closed){if(!v['Rejection / Cancellation Cause'])add(r,'Missing data','Rejection / Cancellation Cause','Recover the reason from the source or ask the owner.');if(!v['Closed Date'])add(r,'Missing data','Closed Date','Rejection/cancellation date is missing.');}
 if(/^Winning:/.test(v.Status||'')){for(const h of ['Winning Confirmed Date','Confirmation Evidence'])if(!v[h])add(r,'Missing data',h,'Confirmation needs '+h+'.');if(numeric(v['Approved Winning Value (THB)'])===null)add(r,'Missing data','Approved Winning Value (THB)','Confirmed sales value is missing.');}
 for(const [field,value]of Object.entries(v))if(/^#(REF!|ERROR!|DIV\/0!|VALUE!|N\/A|NAME\?|NUM!)/.test(value||''))add(r,'Formula error',field,value);
 for(const [field,sheet]of [['Customer ID','CUSTOMERS'],['Primary Contact ID','CONTACTS']] as const)if(v[field]&&tables[sheet]&&!tables[sheet].rows.some(x=>x.id===v[field]))add(r,'Broken link',field,'Linked '+sheet.toLowerCase()+' record is unavailable.');
 }
 return out;
}
export function linkedBookingRows(table:MasterTable|undefined,bookingId:string){return (table?.rows||[]).filter(r=>!demo(r)&&r.values['Booking ID']===bookingId);}
