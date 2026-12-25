// Itinerary requests on D1: the same Sales → Operations → Sales workflow the retired Sales store enforced, as pure
// rules the store applies inside one conditional write. A booking is a website request (private/corporate trip) or a
// paid website booking; one itinerary per booking.
import type {MasterRow} from '@/lib/sales-master/model';

export type Itinerary={id:string;booking_id:string;title:string;destination:string;trip_start:string;trip_end:string;pax:string;brief_owner:string;draft_owner:string;
 draft_due:string;client_feedback_due:string;final_due:string;brief:string;notes:string;stage:string;version:number;itinerary_link:string;quotation_link:string;client_approved:string;
 revision:number;created_at:string;updated_at:string};
export type ItineraryEvent={id:string;itinerary_id:string;at:string;actor:string;action:string;comment:string;version:number;itinerary_link:string};
export type Workspace='salesItinerary'|'operationsItinerary';

export class ItineraryError extends Error{constructor(message:string,public status=400){super(message);}}

const FIELD:Record<string,keyof Itinerary>={'Itinerary Title':'title',Destination:'destination','Trip Start':'trip_start','Trip End':'trip_end',Pax:'pax','Brief Owner':'brief_owner',
 'Draft Owner':'draft_owner','Draft Due':'draft_due','Client Feedback Due':'client_feedback_due','Final Due':'final_due','Brief / Requirements':'brief',Notes:'notes',
 'Booking ID':'booking_id','Current Stage':'stage',Version:'version','Itinerary Link':'itinerary_link','Quotation Link':'quotation_link','Client Approved':'client_approved'};
const ASSIGNMENT=['Draft Owner','Draft Due','Final Due','Client Feedback Due','Brief / Requirements'];
const PRODUCTION=['Itinerary Title','Destination','Trip Start','Trip End','Pax','Notes'];
const REQUEST=[...PRODUCTION,...ASSIGNMENT];
const EDITABLE=['Assigned','In Progress','Revision Requested','Draft Ready'];
const ACTIONS:Record<Workspace,string[]>={salesItinerary:['itinerary.request','itinerary.assign','itinerary.review','itinerary.forward'],operationsItinerary:['itinerary.accept','itinerary.save','itinerary.submit']};

const text=(v:unknown,max=4000)=>String(v??'').trim().slice(0,max);
const day=(v:unknown)=>{const s=text(v,10);if(s&&!/^\d{4}-\d{2}-\d{2}$/.test(s))throw new ItineraryError('Use dates as YYYY-MM-DD.');return s;};
const link=(v:unknown)=>{const s=text(v,2000);if(s&&!/^https:\/\//i.test(s)&&!s.startsWith('/api/'))throw new ItineraryError('Use an https:// document link or an uploaded file.');return s;};
function clean(field:string,value:unknown){
 if(field.endsWith('Due')||field.startsWith('Trip'))return day(value);
 if(field==='Draft Owner'){const s=text(value,200).toLowerCase();if(s&&!/^[^\s@]+@[^\s@]+$/.test(s))throw new ItineraryError('Draft Owner needs an email address.');return s;}
 if(field==='Pax'){const s=text(value,6);if(s&&!(Number(s)>=0&&Number.isInteger(Number(s))))throw new ItineraryError('Pax is a whole number.');return s;}
 return text(value,field==='Itinerary Title'||field==='Destination'?300:4000);
}
function pick(changes:unknown,allowed:string[]){
 if(!changes||typeof changes!=='object'||Array.isArray(changes))return {};
 const out:Record<string,string>={};
 for(const [k,v] of Object.entries(changes as Record<string,unknown>)){if(!allowed.includes(k))throw new ItineraryError(REQUEST.includes(k)?'Assignment fields belong to Sales; production fields to Operations.':'Protected or unsupported field.',403);out[k]=clean(k,v);}
 return out;
}

/**
 * Apply one workflow action. Returns the column changes and the history entry to write; throws when the action is
 * not allowed in this workspace, at this stage or for this person. Never writes anything itself.
 */
export function applyAction(input:{workspace:Workspace;action:string;actor:string;manager:boolean;current:Itinerary|null;booking?:string;changes?:unknown;version?:{itineraryLink?:unknown;quotationLink?:unknown;comment?:unknown};decision?:unknown;comment?:unknown;bookingTaken?:boolean}){
 const {workspace,action,actor,current:old}=input,comment=text(input.comment);
 if(!ACTIONS[workspace].includes(action))throw new ItineraryError('Action is not allowed in this workspace.',403);
 if(!old&&action!=='itinerary.request')throw new ItineraryError('Create itinerary requests from Sales.');
 if(old&&action==='itinerary.request')throw new ItineraryError('This request already exists; open it instead.',409);
 if(old&&workspace==='operationsItinerary'&&!input.manager&&old.draft_owner&&old.draft_owner.toLowerCase()!==actor.toLowerCase()&&action!=='itinerary.accept')throw new ItineraryError('This itinerary is assigned to another owner.',403);
 let set:Record<string,string|number>={},event=action;
 const stage=old?.stage||'';
 if(action==='itinerary.request'){
  const c=pick(input.changes,REQUEST),booking=text(input.booking,80);
  if(!booking||!c['Brief / Requirements']||!c['Draft Owner']||!c['Draft Due'])throw new ItineraryError('Booking, requirements, deadline and OP owner are required.');
  if(input.bookingTaken)throw new ItineraryError('This booking already has an itinerary. Use the existing request.',409);
  set={...c,'Booking ID':booking,'Brief Owner':actor.toLowerCase(),'Current Stage':'Assigned',Version:1,'Client Approved':'Pending'};
 }else if(action==='itinerary.assign'){
  if(['Sent to Sales','Finalized'].includes(stage))throw new ItineraryError('Review or request revision before changing the assignment.',409);
  set=pick(input.changes,ASSIGNMENT);
 }else if(action==='itinerary.accept'){
  if(!['Assigned','Brief Needed'].includes(stage))throw new ItineraryError('Only assigned requests may be accepted.',409);
  if(!input.manager&&old!.draft_owner&&old!.draft_owner.toLowerCase()!==actor.toLowerCase())throw new ItineraryError('This itinerary is assigned to another owner.',403);
  set={'Current Stage':'In Progress','Draft Owner':actor.toLowerCase()};
 }else if(action==='itinerary.save'){
  if(!EDITABLE.includes(stage))throw new ItineraryError('Production is locked until Sales requests a revision.',409);
  set=pick(input.changes,PRODUCTION);
  if(input.version){
   const doc=link(input.version.itineraryLink),note=text(input.version.comment);
   if(!doc||!note)throw new ItineraryError('A version needs its document link and change notes.');
   set={...set,'Itinerary Link':doc,'Quotation Link':link(input.version.quotationLink)||old!.quotation_link,Version:old!.version+1,'Current Stage':'Draft Ready'};event='itinerary.version';
  }else set['Current Stage']=stage==='Draft Ready'?'Draft Ready':'In Progress';
 }else if(action==='itinerary.submit'){
  if(!['Draft Ready','In Progress','Revision Requested'].includes(stage)||!old!.itinerary_link)throw new ItineraryError('Save an itinerary version before submitting.',409);
  set={'Current Stage':'Sent to Sales'};
 }else if(action==='itinerary.review'){
  if(stage!=='Sent to Sales')throw new ItineraryError('Only a submitted version may be reviewed.',409);
  if(input.decision!=='approve'&&input.decision!=='revise')throw new ItineraryError('Choose approve or revise.');
  if(input.decision==='revise'&&!comment)throw new ItineraryError('Revision comments are required.');
  set={'Current Stage':input.decision==='approve'?'Finalized':'Revision Requested'};event=input.decision==='approve'?'itinerary.approved':'itinerary.revision';
 }else if(action==='itinerary.forward'){
  if(stage!=='Finalized')throw new ItineraryError('Approve the final version before recording client handover.',409);
  if(!comment)throw new ItineraryError('Record a handover note.');
  set={Notes:((old!.notes||'')+'\nClient handover: '+comment).trim()};
 }
 const columns:Partial<Record<keyof Itinerary,string|number>>={};
 for(const [k,v] of Object.entries(set))columns[FIELD[k]]=v;
 const after={...(old||{}),...columns} as Itinerary;
 return {columns,event:{action:event,comment:comment||text(input.version?.comment),version:Number(after.version)||0,itinerary_link:String(after.itinerary_link||'')}};
}

/** The record in the shape the board already reads. */
export function itineraryRow(i:Itinerary,index:number):MasterRow{
 const values:Record<string,string>={};for(const [k,f] of Object.entries(FIELD))values[k]=String(i[f]??'');
 return {id:i.id,row:index+2,version:String(i.revision),values};
}
/** History in the shape the board reads (Reason JSON with recordId, comment and the version after the change). */
export function eventRow(e:ItineraryEvent,index:number):MasterRow{
 const label:Record<string,string>={'itinerary.request':'Requested','itinerary.assign':'Assignment changed','itinerary.accept':'Accepted','itinerary.save':'Production notes saved',
  'itinerary.version':'New version','itinerary.submit':'Sent to Sales','itinerary.approved':'Approved','itinerary.revision':'Revision requested','itinerary.forward':'Client handover','itinerary.import':'Copied from the old Sales store'};
 return {id:e.id,row:index+2,version:'1',values:{'Recorded At':e.at.replace('T',' ').slice(0,16),'Event Type':label[e.action]||e.action,Owner:e.actor,
  Reason:JSON.stringify({recordId:e.itinerary_id,comment:e.comment,after:{Version:String(e.version||''),'Itinerary Link':e.itinerary_link}})}};
}

export type BookingSource={id:string;title:string;client:string;day:string;guests:number;kind:string;owner:string};
/** Bookings Sales can attach an itinerary to, in the shape the board's booking picker reads. */
export function bookingRow(b:BookingSource,index:number):MasterRow{
 return {id:b.id,row:index+2,version:'1',values:{'Project / Inquiry':b.title||b.client||b.id,Client:b.client,'Travel Start':b.day||'','Travel End':'',Pax:b.guests?String(b.guests):'','Sales Owner':b.owner,Source:b.kind}};
}
