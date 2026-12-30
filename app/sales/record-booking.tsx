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
type Known={id:string;name:string;email:string;phone:string;related:string};
const baht=(n:number)=>'฿'+n.toLocaleString('en-US',{maximumFractionDigits:2});
const tomorrow=()=>new Date(Date.now()+31*3600_000).toISOString().slice(0,10);
const field=(label:string,input:React.ReactNode,wide=false)=><label className={'wm-field'+(wide?' wide':'')}><span>{label}</span>{input}</label>;

/** Finds someone already in Customers, so their details are filled in and the booking joins their history. */
function CustomerSearch({onPick}:{onPick:(customer:Known)=>void}){
 const [q,setQ]=useState(''),[found,setFound]=useState<Known[]|null>(null),[off,setOff]=useState(false);
 useEffect(()=>{
  if(q.trim().length<2){setFound(null);return;}
  const controller=new AbortController(),timer=setTimeout(()=>{void fetch('/api/crm?q='+encodeURIComponent(q.trim()),{cache:'no-store',signal:controller.signal})
   .then(async r=>{if(r.status===403){setOff(true);return;}const reply=await r.json() as {items?:Known[]};if(!controller.signal.aborted)setFound((reply.items||[]).slice(0,6));}).catch(()=>{});},300);
  return()=>{clearTimeout(timer);controller.abort();};
 },[q]);
 if(off)return null;
 return <div className="wm-find">{field('Find an existing customer',<input type="search" autoComplete="off" placeholder="Name, email or phone" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}}/>)}
  {found&&(found.length?<ul>{found.map(c=><li key={c.id}><button type="button" onClick={()=>{onPick(c);setQ('');}}><strong>{c.name}</strong><small>{[c.email,c.phone,c.related].filter(Boolean).join(' · ')}</small></button></li>)}</ul>:<p className="wm-hint" role="status">No match. Fill in their details below and we'll add them to Customers.</p>)}</div>;
}

/**
 * A booking the team takes by phone, chat or in person: a trip sold on the website, or one Sales put together. It is
 * saved unpaid with its payment link, and the booking then opens to send that link. A website trip's price comes from
 * the trip unless the team sets a total and says why.
 */
export default function RecordBooking({onClose,onRecorded}:{onClose:()=>void;onRecorded:(orderId:string)=>void}){
 const [trips,setTrips]=useState<Trip[]|null>(null),[error,setError]=useState('');
 const [own,setOwn]=useState(false),[title,setTitle]=useState(''),[programme,setProgramme]=useState(''),[details,setDetails]=useState('');
 const [slug,setSlug]=useState(''),[option,setOption]=useState(''),[date,setDate]=useState(''),[guests,setGuests]=useState(1),[counts,setCounts]=useState<number[]>([]);
 const [party,setParty]=useState(''),[name,setName]=useState(''),[email,setEmail]=useState(''),[phone,setPhone]=useState(''),[company,setCompany]=useState(''),[note,setNote]=useState('');
 const [custom,setCustom]=useState(false),[total,setTotal]=useState(''),[reason,setReason]=useState(''),[saving,setSaving]=useState(false);
 useEffect(()=>{let live=true;fetch('/api/website/orders?trips=1',{cache:'no-store'}).then(async r=>{const reply=await r.json() as {trips?:Trip[];error?:string};if(!r.ok||!reply.trips)throw new Error(reply.error||'Trips could not be loaded.');if(live)setTrips(reply.trips);}).catch(e=>{if(live)setError(e instanceof Error?e.message:'Try again.');});return()=>{live=false;};},[]);
 const trip=own?undefined:trips?.find(t=>t.slug===slug),chosen=trip?.options.find(o=>String(o.index)===option);
 useEffect(()=>{setOption(trip?.options.length===1?String(trip.options[0].index):'');setCounts(trip?.rates.map((_,i)=>i===0?1:0)||[]);},[trip]);
 const people=trip?.rates.length?counts.reduce((a,b)=>a+b,0):guests;
 const basePrice=useMemo(()=>!trip||!chosen?0:trip.rates.length?trip.rates.reduce((sum,r,i)=>sum+r.price*(counts[i]||0),0):chosen.price*(trip.perPerson?guests:1),[trip,chosen,counts,guests]);
 let price=basePrice, needsQuote=false;
 if(trip?.pricing && chosen && people>0 && (chosen.date||date)){
   try {price=(groupPrice(trip.pricing,chosen.date||date,people,Math.round(basePrice*100),!!trip.rates.length)?.amount??basePrice*100)/100}
   catch {needsQuote=true}
 }
 const dirty=!!(slug||title||details||name||email||phone||company||note);
 async function close(){if(!dirty||await askConfirm('Discard this booking? Nothing has been saved.','Discard booking',true))onClose();}
 function pick(c:Known){setParty(c.id);setName(c.name);setEmail(c.email);setPhone(c.phone);if(c.related)setCompany(c.related.split(', ')[0]);}
 async function save(event:React.FormEvent){
  event.preventDefault();setSaving(true);
  try{
   const customer={name,email,phone,company,note,details,...(party?{party}:{})};
   const body=own?{action:'record',custom:true,title,programme,date,guests,total,...customer}
    :{action:'record',trip:slug,option:Number(option),date:chosen?.dated?'':date,guests:people,counts:trip?.rates.length?counts:undefined,...customer,...(custom?{total,reason}:{})};
   const r=await fetch('/api/website/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const reply=await r.json().catch(()=>({})) as {order?:{id:string};payLink?:{url:string}|null;error?:string};
   if(!r.ok||!reply.order)throw new Error(reply.error||'Try again.');
   toast.success(reply.payLink?'Payment link ready':'Booking recorded',{description:reply.payLink?'Copy the link or show the QR code in the booking.':'Make the payment link in the booking.'});onRecorded(reply.order.id);
  }catch(problem){toast.error('Booking not recorded',{description:problem instanceof Error?problem.message:'Try again.'});}
  finally{setSaving(false);}
 }
 const guestsField=field('Travellers',<input type="number" required min={1} max={own?1000:60} value={guests} onChange={e=>setGuests(Math.max(1,Math.trunc(Number(e.target.value))||1))}/>);
 return <RecordPopup onClose={close} className="studio-task-editor wm-booking-popup"><section className="wm-editor website-manager">
  <header className="wm-editor-head"><div><DialogTitle asChild><h2>New booking and payment link</h2></DialogTitle><small>Fill this in and you'll get a link to send to the customer.</small></div></header>
  <form className="wm-form" onSubmit={e=>void save(e)}>
   <div className="wp-seg" role="group" aria-label="Kind of trip">{([[false,'Website trip'],[true,'My own trip']] as const).map(([value,label])=><button key={label} type="button" className={own===value?'active':''} aria-pressed={own===value} onClick={()=>setOwn(value)}>{label}</button>)}</div>
   {own?<div className="wm-fields">
    {field('Trip name',<input required maxLength={160} placeholder="For example: CSR day at Khlong Toei" value={title} onChange={e=>setTitle(e.target.value)}/>,true)}
    {field('Travel date',<DateInput type="date" required value={date} onChange={e=>setDate(e.target.value)}/>)}
    {guestsField}
    {field('Total to pay (baht)',<input type="number" required min={10} step="0.01" value={total} onChange={e=>setTotal(e.target.value)}/>)}
    {field('Program or option (optional)',<input maxLength={120} placeholder="For example: 2 days 1 night" value={programme} onChange={e=>setProgramme(e.target.value)}/>)}
   </div>:error?<p className="wm-notice" role="alert">{error}</p>:!trips?<p className="wm-hint" role="status">Loading trips…</p>:!trips.length?<p className="wm-notice">No trip can be booked online right now. Choose My own trip, or turn on online booking for a trip on the website.</p>:<div className="wm-fields">
    {field('Trip',<select required value={slug} onChange={e=>setSlug(e.target.value)}><option value="">Choose a trip</option>{trips.map(t=><option key={t.slug} value={t.slug}>{t.title}</option>)}</select>,true)}
    {trip&&field('Date or option',<select required value={option} onChange={e=>setOption(e.target.value)}><option value="">Choose</option>{trip.options.map(o=><option key={o.index} value={o.index}>{o.label} · {baht(o.price)}</option>)}</select>,true)}
    {chosen&&!chosen.dated&&field('Travel date',<DateInput type="date" required min={tomorrow()} value={date} onChange={e=>setDate(e.target.value)}/>)}
    {trip&&(trip.rates.length?trip.rates.map((r,i)=><span key={r.label}>{field(r.label+' · '+baht(r.price),<input type="number" min={0} max={60} value={counts[i]??0} onChange={e=>setCounts(c=>c.map((n,j)=>j===i?Math.max(0,Math.trunc(Number(e.target.value))||0):n))}/>)}</span>):guestsField)}
   </div>}
   {field(own?'Trip details for the customer':'Trip details for the customer (leave empty to use the website text)',<textarea rows={own?6:3} required={own} maxLength={4000} placeholder={'What the trip includes, for example:\n09:00 Meet at the community\n12:00 Lunch with local families'} value={details} onChange={e=>setDetails(e.target.value)}/>,true)}
   <fieldset className="wm-group"><legend>Customer</legend>
    <CustomerSearch onPick={pick}/>
    {party&&<p className="wm-hint">This booking will be added to this customer's history. <button type="button" className="wp-link" onClick={()=>setParty('')}>Use a different customer</button></p>}
    <div className="wm-fields">
     {field('Customer name',<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/>)}
     {field('Company (optional, shown on the link)',<input maxLength={160} value={company} onChange={e=>setCompany(e.target.value)}/>)}
     {field('Email',<input type="email" required maxLength={160} value={email} onChange={e=>setEmail(e.target.value)}/>)}
     {field('Phone',<input type="tel" required maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)}/>)}
     {field('Note about the customer (only the team sees it)',<input maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/>,true)}
    </div>
   </fieldset>
   {chosen&&<div className="wm-record-total">
    <p><span>Trip price</span><strong>{needsQuote?"Custom quote required":baht(price)}</strong><small>{people} {people===1?'traveller':'travellers'}</small></p>
    <label className="wm-check"><input type="checkbox" checked={custom} onChange={e=>setCustom(e.target.checked)}/> Set a different total</label>
    {custom&&<div className="wm-fields">{field('Total (baht)',<input type="number" required min={1} step="0.01" value={total} onChange={e=>setTotal(e.target.value)}/>)}{field('Why it differs',<input required maxLength={300} placeholder="For example: agreed group price" value={reason} onChange={e=>setReason(e.target.value)}/>)}</div>}
   </div>}
   <div className="wm-record-actions"><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button type="submit" disabled={saving||(!own&&(!chosen||needsQuote))}>{saving?'Saving…':'Save and make link'}</Button></div>
  </form>
 </section></RecordPopup>;
}
