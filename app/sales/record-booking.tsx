'use client';
import { askConfirm } from '@/components/ui/ask';
import {DateInput} from '@/components/ui/date-input';
import {groupPrice,type Policy} from "@/lib/website/group-price";
import {useEffect,useMemo,useState} from 'react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {DialogTitle} from '@/components/ui/dialog';
import RecordPopup from '@/app/studio/record-popup';

type Trip={pricing?:Policy;slug:string;title:string;perPerson:boolean;rates:{label:string;price:number}[];options:{date?:string;index:number;label:string;price:number;dated:boolean}[]};
const baht=(n:number)=>'฿'+n.toLocaleString('en-US',{maximumFractionDigits:2});
const tomorrow=()=>new Date(Date.now()+31*3600_000).toISOString().slice(0,10);

/**
 * A booking the team takes by phone, chat or in person, for a trip sold on the website. It is saved unpaid;
 * the booking then opens so the team can make the customer's payment QR. The price comes from the trip unless
 * the team sets a total and says why.
 */
export default function RecordBooking({onClose,onRecorded}:{onClose:()=>void;onRecorded:(orderId:string)=>void}){
 const [trips,setTrips]=useState<Trip[]|null>(null),[error,setError]=useState('');
 const [slug,setSlug]=useState(''),[option,setOption]=useState(''),[date,setDate]=useState(''),[guests,setGuests]=useState(1),[counts,setCounts]=useState<number[]>([]);
 const [name,setName]=useState(''),[email,setEmail]=useState(''),[phone,setPhone]=useState(''),[note,setNote]=useState('');
 const [custom,setCustom]=useState(false),[total,setTotal]=useState(''),[reason,setReason]=useState(''),[saving,setSaving]=useState(false);
 useEffect(()=>{let live=true;fetch('/api/website/orders?trips=1',{cache:'no-store'}).then(async r=>{const reply=await r.json() as {trips?:Trip[];error?:string};if(!r.ok||!reply.trips)throw new Error(reply.error||'Trips could not be loaded.');if(live)setTrips(reply.trips);}).catch(e=>{if(live)setError(e instanceof Error?e.message:'Try again.');});return()=>{live=false;};},[]);
 const trip=trips?.find(t=>t.slug===slug),chosen=trip?.options.find(o=>String(o.index)===option);
 useEffect(()=>{setOption(trip?.options.length===1?String(trip.options[0].index):'');setCounts(trip?.rates.map((_,i)=>i===0?1:0)||[]);},[trip]);
 const people=trip?.rates.length?counts.reduce((a,b)=>a+b,0):guests;
 const basePrice=useMemo(()=>!trip||!chosen?0:trip.rates.length?trip.rates.reduce((sum,r,i)=>sum+r.price*(counts[i]||0),0):chosen.price*(trip.perPerson?guests:1),[trip,chosen,counts,guests]);
 let price=basePrice, needsQuote=false;
 if(trip?.pricing && chosen && people>0 && (chosen.date||date)){
   try {price=(groupPrice(trip.pricing,chosen.date||date,people,Math.round(basePrice*100),!!trip.rates.length)?.amount??basePrice*100)/100}
   catch {needsQuote=true}
 }
 const dirty=!!(slug||name||email||phone||note);
 async function close(){if(!dirty||await askConfirm('Discard this booking? Nothing has been saved.','Discard booking',true))onClose();}
 async function save(event:React.FormEvent){
  event.preventDefault();setSaving(true);
  try{
   const r=await fetch('/api/website/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'record',trip:slug,option:Number(option),date:chosen?.dated?'':date,guests:people,counts:trip?.rates.length?counts:undefined,name,email,phone,note,...(custom?{total,reason}:{})})});
   const reply=await r.json().catch(()=>({})) as {order?:{id:string};error?:string};
   if(!r.ok||!reply.order)throw new Error(reply.error||'Try again.');
   toast.success('Booking recorded',{description:'Make the payment QR in the booking.'});onRecorded(reply.order.id);
  }catch(problem){toast.error('Booking not recorded',{description:problem instanceof Error?problem.message:'Try again.'});}
  finally{setSaving(false);}
 }
 const field=(label:string,input:React.ReactNode,wide=false)=><label className={'wm-field'+(wide?' wide':'')}><span>{label}</span>{input}</label>;
 return <RecordPopup onClose={close} className="studio-task-editor wm-booking-popup"><section className="wm-editor website-manager">
  <header className="wm-editor-head"><div><DialogTitle asChild><h2>Record a booking</h2></DialogTitle><small>Saved unpaid. Then make the payment QR for the customer.</small></div></header>
  {error?<p className="wm-notice" role="alert">{error}</p>:!trips?<p className="wm-hint" role="status">Loading trips…</p>:!trips.length?<p className="wm-notice">No trip can be booked online right now. Turn on online booking for a trip on the website first.</p>:
  <form className="wm-form" onSubmit={e=>void save(e)}>
   <div className="wm-fields">
    {field('Trip',<select required value={slug} onChange={e=>setSlug(e.target.value)}><option value="">Choose a trip</option>{trips.map(t=><option key={t.slug} value={t.slug}>{t.title}</option>)}</select>,true)}
    {trip&&field('Date or option',<select required value={option} onChange={e=>setOption(e.target.value)}><option value="">Choose</option>{trip.options.map(o=><option key={o.index} value={o.index}>{o.label} · {baht(o.price)}</option>)}</select>,true)}
    {chosen&&!chosen.dated&&field('Travel date',<DateInput type="date" required min={tomorrow()} value={date} onChange={e=>setDate(e.target.value)}/>)}
    {trip&&(trip.rates.length?trip.rates.map((r,i)=><span key={r.label}>{field(r.label+' · '+baht(r.price),<input type="number" min={0} max={60} value={counts[i]??0} onChange={e=>setCounts(c=>c.map((n,j)=>j===i?Math.max(0,Math.trunc(Number(e.target.value))||0):n))}/>)}</span>)
     :field('Guests',<input type="number" required min={1} max={60} value={guests} onChange={e=>setGuests(Math.max(1,Math.trunc(Number(e.target.value))||1))}/>))}
    {field('Customer name',<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/>)}
    {field('Email',<input type="email" required maxLength={160} value={email} onChange={e=>setEmail(e.target.value)}/>)}
    {field('Phone',<input type="tel" required maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)}/>)}
    {field('Customer note',<input maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/>,true)}
   </div>
   {chosen&&<div className="wm-record-total">
    <p><span>Trip price</span><strong>{needsQuote?"Custom quote required":baht(price)}</strong><small>{people} {people===1?'traveller':'travellers'}</small></p>
    <label className="wm-check"><input type="checkbox" checked={custom} onChange={e=>setCustom(e.target.checked)}/> Set a different total</label>
    {custom&&<div className="wm-fields">{field('Total (baht)',<input type="number" required min={1} step="0.01" value={total} onChange={e=>setTotal(e.target.value)}/>)}{field('Why it differs',<input required maxLength={300} placeholder="For example: agreed group price" value={reason} onChange={e=>setReason(e.target.value)}/>)}</div>}
   </div>}
   <div className="wm-record-actions"><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button type="submit" disabled={saving||!chosen||needsQuote}>{saving?'Saving…':'Record booking'}</Button></div>
  </form>}
 </section></RecordPopup>;
}
