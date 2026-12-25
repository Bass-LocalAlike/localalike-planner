// Sales Performance from the website's own records. It produces the same table shape the report (performanceModel,
// the PDF and the target editor) already reads, so the report itself is unchanged; only its source moved off the
// retired Sales store. Pure: the caller reads D1.
import type {MasterRow,MasterTable} from '@/lib/sales-master/model';

export type PerformanceOrder={id:string;payment:string;handling:string;trip_title:string;quantity:number;amount:number;currency:string;customer_name:string;paid_at:string|null;created_at:string;updated_at:string;owner:string};
export type PerformanceRequest={id:string;kind:string;title:string;name:string;amount:number;share:string;confirmed:number;order_id:string;created:number|string;booking:string};
export type SalesTarget={year:number;month:number;owner_team:string;winning_goal:number|null;pipeline_goal:number|null;notes:string;revision:number};
export type MonthSnapshot={month:string;as_of:string;pipeline_value:number;owners:string};

const bangkokDay=(when:string|number|null|undefined)=>{if(when===null||when===undefined||when==='')return '';const t=typeof when==='number'?when:/^\d+$/.test(when)?Number(when):Date.parse(when);return Number.isFinite(t)?new Date(t+25200000).toISOString().slice(0,10):'';};
const baht=(satang:number)=>String(Math.round(satang)/100);
const row=(id:string,index:number,version:string|number,values:Record<string,string>):MasterRow=>({id,row:index+2,version:String(version),values});
export const PIPELINE_HEADERS=['Project / Inquiry','Client','Sales Owner','Status','Winning Confirmed Date','Approved Winning Value (THB)','Quoted Value (THB)','Estimated Cost (THB)','Confidence %','Closed Date','Rejection / Cancellation Cause','Pax','Source'];
export const TARGET_HEADERS=['Year','Month','Owner / Team','Monthly Winning Goal (THB)','Monthly Pipeline Goal (THB)','Notes'];

/**
 * Bookings and proposals as report rows:
 * - a paid booking (paid, or paid and under review) is a win on its payment date, at the amount paid;
 * - a published proposal not yet accepted or paid is open pipeline at its quoted total;
 * - a cancelled booking or withdrawn request is lost on the day it changed.
 * Cost and confidence are not recorded for website bookings: they stay blank and the report shows them as unknown,
 * never as zero.
 */
export function performanceRows(orders:PerformanceOrder[],requests:PerformanceRequest[]):MasterRow[]{
 const out:MasterRow[]=[];
 for(const o of orders){
  if(o.currency&&o.currency.toLowerCase()!=='thb')continue;
  const paid=o.payment==='paid'||o.payment==='review',cancelled=o.handling==='cancelled';
  if(!paid&&!cancelled)continue;
  out.push(row(o.id,out.length,o.updated_at,{
   'Project / Inquiry':o.trip_title,Client:o.customer_name,'Sales Owner':o.owner,Pax:String(o.quantity||''),Source:'Website booking',
   Status:cancelled?'Closed: Cancelled':'Winning',
   'Winning Confirmed Date':paid&&!cancelled?bangkokDay(o.paid_at):'',
   'Approved Winning Value (THB)':paid?baht(o.amount):'','Quoted Value (THB)':baht(o.amount),'Estimated Cost (THB)':'','Confidence %':'',
   'Closed Date':cancelled?bangkokDay(o.updated_at):'','Rejection / Cancellation Cause':cancelled?'Booking cancelled':'',
  }));
 }
 for(const r of requests){
  const withdrawn=r.kind.startsWith('cancelled-');
  if(r.order_id)continue;                                           // Paid: counted as its booking above.
  if(withdrawn){out.push(row('request:'+r.id,out.length,r.created,{'Project / Inquiry':r.title||r.kind.slice(10),Client:r.name,'Sales Owner':r.booking,Status:'Closed: Cancelled (request withdrawn)',
   'Closed Date':bangkokDay(r.created),'Rejection / Cancellation Cause':'Request withdrawn','Quoted Value (THB)':r.amount?baht(r.amount):'',Source:'Website request'}));continue;}
  if(!r.share||r.confirmed||!r.amount)continue;                    // Not yet a priced proposal the customer has seen.
  out.push(row('request:'+r.id,out.length,r.created,{'Project / Inquiry':r.title,Client:r.name,'Sales Owner':r.booking,Status:'Pipeline: Proposal sent',
   'Quoted Value (THB)':baht(r.amount),'Estimated Cost (THB)':'','Confidence %':'',Source:'Website request'}));
 }
 return out;
}

export function targetRows(targets:SalesTarget[]):MasterRow[]{
 return targets.map((t,i)=>row(JSON.stringify([String(t.year),String(t.month),t.owner_team.trim().toLowerCase()]),i,t.revision,{
  Year:String(t.year),Month:String(t.month),'Owner / Team':t.owner_team,
  'Monthly Winning Goal (THB)':t.winning_goal===null?'':String(t.winning_goal),'Monthly Pipeline Goal (THB)':t.pipeline_goal===null?'':String(t.pipeline_goal),Notes:t.notes,
 }));
}

/** The open pipeline as it stood at the end of each past month; this month is computed live. */
export function snapshotRows(snapshots:MonthSnapshot[]):MasterRow[]{
 return snapshots.map((s,i)=>row('snapshot:'+s.month,i,s.as_of,{'Month (1st day)':s.month+'-01','Snapshot As Of':s.as_of,'Active Pipeline Value (THB)':String(s.pipeline_value),Notes:s.owners}));
}

/** Today's open pipeline in total and by owner, for this month's snapshot. */
export function pipelineSnapshot(rows:MasterRow[]){
 const open=rows.filter(r=>/^Pipeline:/i.test(r.values.Status||'')),owners:Record<string,{pipeline:number}>={};
 for(const r of open){const o=r.values['Sales Owner']||'';(owners[o]??={pipeline:0}).pipeline+=Number(r.values['Quoted Value (THB)'])||0;}
 return {value:open.reduce((a,r)=>a+(Number(r.values['Quoted Value (THB)'])||0),0),owners:JSON.stringify({owners})};
}

export function performanceTables(rows:MasterRow[],targets:SalesTarget[],snapshots:MonthSnapshot[]):Record<string,MasterTable>{
 return {
  'SALES PIPELINE':{sheet:'SALES PIPELINE',headers:PIPELINE_HEADERS,rows},
  TARGETS:{sheet:'TARGETS',headers:TARGET_HEADERS,rows:targetRows(targets)},
  'MONTH-END SNAPSHOTS':{sheet:'MONTH-END SNAPSHOTS',headers:['Month (1st day)','Snapshot As Of','Active Pipeline Value (THB)','Notes'],rows:snapshotRows(snapshots)},
 };
}

/** A target as the editor sends it: amounts in baht, blank when not set (zero is a recorded target). */
export function parseTarget(changes:Record<string,unknown>){
 const year=Math.trunc(Number(changes.Year)),month=Math.trunc(Number(changes.Month)),owner=String(changes['Owner / Team']??'').trim();
 if(!(year>=2020&&year<=2100))throw new Error('Choose a year.');
 if(!(month>=1&&month<=12))throw new Error('Choose a month.');
 if(!owner||owner.length>80)throw new Error('Name the owner or team.');
 const amount=(v:unknown)=>{const s=String(v??'').replace(/[฿,\s]/g,'');if(!s)return null;const n=Number(s);if(!Number.isFinite(n)||n<0||n>1e11)throw new Error('Enter amounts in baht.');return n;};
 return {year,month,owner_team:owner,winning_goal:amount(changes['Monthly Winning Goal (THB)']),pipeline_goal:amount(changes['Monthly Pipeline Goal (THB)']),notes:String(changes.Notes??'').slice(0,500)};
}
