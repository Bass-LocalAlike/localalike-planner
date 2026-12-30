'use client';
import { askConfirm } from '@/components/ui/ask';
import {DateInput} from '@/components/ui/date-input';
import {groupPrice,type Policy} from "@/lib/website/group-price";
import {useEffect,useMemo,useRef,useState} from 'react';
import {Plus,Trash2} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {DialogTitle} from '@/components/ui/dialog';
import RecordPopup from '@/app/studio/record-popup';

type Trip={pricing?:Policy;slug:string;title:string;perPerson:boolean;rates:{label:string;price:number}[];options:{date?:string;index:number;label:string;price:number;dated:boolean}[]};
type Known={id:string;name:string;email:string;phone:string;related:string};
type Photo={slug:string;title:string};
type Over={date:string;left:number;over:number};
/** One trip of the booking, as typed. `own`: put together by Sales instead of sold on the website. */
type Line={key:number;own:boolean;slug:string;option:string;date:string;guests:number;counts:number[];title:string;programme:string;price:string;photos:string;details:string;discount:string;discountIn:'baht'|'percent';reason:string;holds:boolean};
const blank=(key:number):Line=>({key,own:false,slug:'',option:'',date:'',guests:1,counts:[],title:'',programme:'',price:'',photos:'',details:'',discount:'',discountIn:'baht',reason:'',holds:true});
const MAX_TRIPS=10;
const baht=(n:number)=>'฿'+n.toLocaleString('en-US',{minimumFractionDigits:Math.round(n*100)%100?2:0,maximumFractionDigits:2});
const shortDay=(iso:string)=>iso.split('-').reverse().join('/');
const tomorrow=()=>new Date(Date.now()+31*3600_000).toISOString().slice(0,10);
const field=(label:string,input:React.ReactNode,wide=false)=><label className={'wm-field'+(wide?' wide':'')}><span>{label}</span>{input}</label>;

/** What a trip costs before and after its discount. The server works it out again; this is what Sales sees while typing. */
function price(line:Line,trips:Trip[]){
 const trip=line.own?undefined:trips.find(t=>t.slug===line.slug),chosen=trip?.options.find(o=>String(o.index)===line.option);
 const people=trip?.rates.length?line.counts.reduce((a,b)=>a+b,0):line.guests,day=chosen?.date||line.date;
 let list=line.own?Number(line.price)||0:!trip||!chosen?0:trip.rates.length?trip.rates.reduce((sum,r,i)=>sum+r.price*(line.counts[i]||0),0):chosen.price*(trip.perPerson?line.guests:1),needsQuote=false;
 if(trip?.pricing&&chosen&&people>0&&day){
  try{list=(groupPrice(trip.pricing,day,people,Math.round(list*100),!!trip.rates.length)?.amount??list*100)/100;}catch{needsQuote=true;}
 }
 const typed=Number(line.discount)||0,off=Math.min(list,Math.max(0,line.discountIn==='percent'?Math.round(list*typed)/100:typed));
 return {trip,chosen,people,day,list,off,pay:list-off,needsQuote,tooMuch:line.discountIn==='percent'?typed>100:typed>list};
}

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

/** One trip of the booking. A day with fewer seats than travellers shows a warning and can still be sold. */
function TripFields({line,trips,photos,error,title,over,onChange,onRemove}:{line:Line;trips:Trip[]|null;photos:Photo[];error:string;title:string;over?:Over;onChange:(change:Partial<Line>)=>void;onRemove?:()=>void}){
 const {trip,chosen,list,off,needsQuote,tooMuch}=price(line,trips||[]);
 function choose(slug:string){const next=trips?.find(t=>t.slug===slug);onChange({slug,option:next?.options.length===1?String(next.options[0].index):'',counts:next?.rates.map((_,i)=>i===0?1:0)||[]});}
 const guests=field('Travellers',<input type="number" required min={1} max={line.own?1000:60} value={line.guests} onChange={e=>onChange({guests:Math.max(1,Math.trunc(Number(e.target.value))||1)})}/>);
 return <fieldset className="wm-group wm-sale-line"><legend>{title}</legend>
  <div className="wm-sale-head">
   <div className="wp-seg" role="group" aria-label={title+': kind of trip'}>{([[false,'Website trip'],[true,'My own trip']] as const).map(([value,label])=><button key={label} type="button" className={line.own===value?'active':''} aria-pressed={line.own===value} onClick={()=>onChange({own:value})}>{label}</button>)}</div>
   {onRemove&&<Button type="button" variant="ghost" size="sm" onClick={onRemove}><Trash2/> Remove</Button>}
  </div>
  {line.own?<div className="wm-fields">
   {field('Trip name',<input required maxLength={160} placeholder="For example: CSR day at Khlong Toei" value={line.title} onChange={e=>onChange({title:e.target.value})}/>,true)}
   {field('Travel date',<DateInput type="date" required value={line.date} onChange={e=>onChange({date:e.target.value})}/>)}
   {guests}
   {field('Price (baht)',<input type="number" required min={10} step="0.01" value={line.price} onChange={e=>onChange({price:e.target.value})}/>)}
   {field('Program or option (optional)',<input maxLength={120} placeholder="For example: 2 days 1 night" value={line.programme} onChange={e=>onChange({programme:e.target.value})}/>)}
   {photos.length>0&&field('Photos from a website trip (optional)',<select value={line.photos} onChange={e=>onChange({photos:e.target.value})}><option value="">No photos</option>{photos.map(p=><option key={p.slug} value={p.slug}>{p.title}</option>)}</select>,true)}
  </div>:error?<p className="wm-notice" role="alert">{error}</p>:!trips?<p className="wm-hint" role="status">Loading trips…</p>:!trips.length?<p className="wm-notice">No trip can be booked online right now. Choose My own trip, or turn on online booking for a trip on the website.</p>:<div className="wm-fields">
   {field('Trip',<select required value={line.slug} onChange={e=>choose(e.target.value)}><option value="">Choose a trip</option>{trips.map(t=><option key={t.slug} value={t.slug}>{t.title}</option>)}</select>,true)}
   {trip&&field('Date or option',<select required value={line.option} onChange={e=>onChange({option:e.target.value})}><option value="">Choose</option>{trip.options.map(o=><option key={o.index} value={o.index}>{o.label} · {baht(o.price)}</option>)}</select>,true)}
   {chosen&&!chosen.dated&&field('Travel date',<DateInput type="date" required min={tomorrow()} value={line.date} onChange={e=>onChange({date:e.target.value})}/>)}
   {trip&&(trip.rates.length?trip.rates.map((r,i)=><span key={r.label}>{field(r.label+' · '+baht(r.price),<input type="number" min={0} max={60} value={line.counts[i]??0} onChange={e=>onChange({counts:line.counts.map((n,j)=>j===i?Math.max(0,Math.trunc(Number(e.target.value))||0):n)})}/>)}</span>):guests)}
  </div>}
  {!line.own&&trip&&<label className="wm-check"><input type="checkbox" checked={line.holds} onChange={e=>onChange({holds:e.target.checked})}/> Take these seats off the website</label>}
  {over&&line.holds&&<p className="wm-notice" role="status">{over.left?`Only ${over.left} ${over.left===1?'seat':'seats'} left`:'No seats left'} on {shortDay(over.date)}. You can still sell this, but it goes {over.over} over.</p>}
  {field(line.own?'Trip details for the customer':'Trip details for the customer (leave empty to use the website text)',<textarea rows={line.own?6:3} required={line.own} maxLength={4000} placeholder={'What the trip includes, for example:\n09:00 Meet at the community\n12:00 Lunch with local families'} value={line.details} onChange={e=>onChange({details:e.target.value})}/>,true)}
  <div className="wm-fields">
   <div className="wm-field"><span>Discount (optional)</span><div className="wm-discount"><input type="number" aria-label="Discount" min={0} max={line.discountIn==='percent'?100:undefined} step="0.01" placeholder="0" value={line.discount} onChange={e=>onChange({discount:e.target.value})}/><select aria-label="Discount in" value={line.discountIn} onChange={e=>onChange({discountIn:e.target.value as Line['discountIn']})}><option value="baht">Baht</option><option value="percent">%</option></select></div></div>
   {!!line.discount&&field('Why (only the team sees it, optional)',<input maxLength={300} placeholder="For example: repeat customer" value={line.reason} onChange={e=>onChange({reason:e.target.value})}/>)}
  </div>
  {(chosen||line.own&&list>0)&&<p className="wm-sale-price"><span>{line.own?'Price':'Website price'}</span><strong>{needsQuote?'Custom quote required':baht(list)}</strong>{!needsQuote&&off>0&&<><span>Discount</span><strong>-{baht(off)}</strong><span>To pay</span><strong>{baht(list-off)}</strong></>}</p>}
  {tooMuch&&<p className="wm-notice" role="alert">The discount is more than the price.</p>}
 </fieldset>;
}

/**
 * A booking the team takes by phone, chat or in person: one trip or several paid together, each sold on the website or
 * put together by Sales. It is saved unpaid with its payment link, and the booking then opens to send that link. A
 * website trip's price comes from the trip; Sales can take a discount off each trip.
 */
export default function RecordBooking({onClose,onRecorded}:{onClose:()=>void;onRecorded:(orderId:string)=>void}){
 const [trips,setTrips]=useState<Trip[]|null>(null),[photos,setPhotos]=useState<Photo[]>([]),[error,setError]=useState('');
 const [lines,setLines]=useState<Line[]>([blank(1)]),next=useRef(2),[over,setOver]=useState<Record<string,Over>>({});
 const [party,setParty]=useState(''),[name,setName]=useState(''),[email,setEmail]=useState(''),[phone,setPhone]=useState(''),[company,setCompany]=useState(''),[note,setNote]=useState('');
 const [saving,setSaving]=useState(false);
 useEffect(()=>{let live=true;fetch('/api/website/orders?trips=1',{cache:'no-store'}).then(async r=>{const reply=await r.json() as {trips?:Trip[];photos?:Photo[];error?:string};if(!r.ok||!reply.trips)throw new Error(reply.error||'Trips could not be loaded.');if(live){setTrips(reply.trips);setPhotos(reply.photos||[]);}}).catch(e=>{if(live)setError(e instanceof Error?e.message:'Try again.');});return()=>{live=false;};},[]);
 const sums=useMemo(()=>lines.map(line=>price(line,trips||[])),[lines,trips]);
 // The days being sold, each trip and day once with all its travellers.
 const days=useMemo(()=>{const map=new Map<string,{slug:string;date:string;guests:number}>();lines.forEach((line,i)=>{const {trip,day,people}=sums[i];if(!trip||!day||people<1||!line.holds)return;const key=trip.slug+' '+day,seen=map.get(key);if(seen)seen.guests+=people;else map.set(key,{slug:trip.slug,date:day,guests:people});});return JSON.stringify([...map.values()]);},[lines,sums]);
 useEffect(()=>{
  const asked=JSON.parse(days) as {slug:string;date:string;guests:number}[];
  if(!asked.length){setOver({});return;}
  const controller=new AbortController(),timer=setTimeout(()=>{void Promise.all(asked.map(async d=>{const r=await fetch('/api/website/orders?seats='+encodeURIComponent(JSON.stringify([d])),{cache:'no-store',signal:controller.signal}),reply=await r.json() as {over?:Over[]};return [d.slug+' '+d.date,reply.over?.[0]] as const;}))
   .then(found=>{if(!controller.signal.aborted)setOver(Object.fromEntries(found.filter((x):x is [string,Over]=>!!x[1])));}).catch(()=>{});},300);
  return()=>{clearTimeout(timer);controller.abort();};
 },[days]);
 const change=(key:number,part:Partial<Line>)=>setLines(all=>all.map(line=>line.key===key?{...line,...part}:line));
 const dirty=!!(name||email||phone||company||note||lines.length>1||lines.some(l=>l.slug||l.title||l.details));
 const list=sums.reduce((a,s)=>a+s.list,0),off=sums.reduce((a,s)=>a+s.off,0),ready=lines.every((line,i)=>(line.own||!!sums[i].chosen)&&!sums[i].needsQuote&&!sums[i].tooMuch);
 async function close(){if(!dirty||await askConfirm('Discard this booking? Nothing has been saved.','Discard booking',true))onClose();}
 function pick(c:Known){setParty(c.id);setName(c.name);setEmail(c.email);setPhone(c.phone);if(c.related)setCompany(c.related.split(', ')[0]);}
 async function save(event:React.FormEvent){
  event.preventDefault();setSaving(true);
  try{
   const body={action:'record',name,email,phone,company,note,...(party?{party}:{}),trips:lines.map((line,i)=>({
    ...(line.own?{custom:true,title:line.title,programme:line.programme,date:line.date,guests:line.guests,total:line.price,photos:line.photos}
     :{trip:line.slug,option:Number(line.option),date:sums[i].chosen?.dated?'':line.date,guests:sums[i].people,counts:sums[i].trip?.rates.length?line.counts:undefined,holds:line.holds}),
    details:line.details,...(line.discount?{discount:line.discount,discountIn:line.discountIn,reason:line.reason}:{})}))};
   const r=await fetch('/api/website/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const reply=await r.json().catch(()=>({})) as {order?:{id:string};payLink?:{url:string}|null;error?:string};
   if(!r.ok||!reply.order)throw new Error(reply.error||'Try again.');
   toast.success(reply.payLink?'Payment link ready':'Booking recorded',{description:reply.payLink?'Copy the link or show the QR code in the booking.':'Make the payment link in the booking.'});onRecorded(reply.order.id);
  }catch(problem){toast.error('Booking not recorded',{description:problem instanceof Error?problem.message:'Try again.'});}
  finally{setSaving(false);}
 }
 return <RecordPopup onClose={close} className="studio-task-editor wm-booking-popup"><section className="wm-editor website-manager">
  <header className="wm-editor-head"><div><DialogTitle asChild><h2>New booking and payment link</h2></DialogTitle><small>Fill this in and you'll get a link to send to the customer.</small></div></header>
  <form className="wm-form" onSubmit={e=>void save(e)}>
   {lines.map((line,i)=><TripFields key={line.key} line={line} trips={trips} photos={photos} error={error} title={lines.length>1?'Trip '+(i+1):'Trip'} over={sums[i].trip&&over[sums[i].trip!.slug+' '+sums[i].day]} onChange={part=>change(line.key,part)} onRemove={lines.length>1?()=>setLines(all=>all.filter(l=>l.key!==line.key)):undefined}/>)}
   {lines.length<MAX_TRIPS&&<div><Button type="button" variant="outline" onClick={()=>{const key=next.current++;setLines(all=>[...all,blank(key)]);}}><Plus/> Add another trip</Button></div>}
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
   {list>0&&<div className="wm-record-total"><p><span>Customer pays</span><strong>{baht(list-off)}</strong>{off>0&&<small>{baht(list)} less {baht(off)} discount</small>}</p></div>}
   <div className="wm-record-actions"><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button type="submit" disabled={saving||!ready}>{saving?'Saving…':'Save and make link'}</Button></div>
  </form>
 </section></RecordPopup>;
}
