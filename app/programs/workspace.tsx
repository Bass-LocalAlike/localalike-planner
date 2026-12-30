"use client";
import { askConfirm } from "@/components/ui/ask";
import {ChevronRight,ChevronLeft} from "@/components/ui/chevron";
import {SalesNav,useSalesFilter} from "../sales/workspace-nav";
import {useRouter} from "next/navigation";
import {TripForm,blank} from "../website/website-manager";
import type {Trip} from "@/lib/website/model";
import {useMemo,useState,type ReactNode} from "react";
import {Info, Route, Tags, Ticket, ListChecks, Handshake, Megaphone, ChartColumn, MessageCircleQuestion, CalendarDays, MapPin, List, GanttChart} from "lucide-react";
import ProgramOffers from "../promotions/program-offers";
import GroupPricing from "./group-pricing";
import {RecordContext} from "./record-context";
import RecordPopup,{RecordPopupHeader} from "@/app/studio/record-popup";
import {DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import {TripOperations} from "@/app/website/trip-departures";
import TripQuestions from "./trip-questions"; import {ProgramWork} from "./program-panels"; import WebsiteBookings from "../website/website-bookings";
import "./workspace.css";
import "./program-design.css";

type Day={slug:string;date:string;deadline:string;stage:string;decision:string};
type Booking={id:string;travel_date:string;quantity:number;payment:string};
const format=(s:string)=>s?new Date(s+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"}):"No deadline";
export function TripBar({sales,dates=false,account,groups=false}:{sales:boolean;dates?:boolean;account:string;groups?:boolean}){
 return <SalesNav account={account} page={dates?"Join Tour":"Tour Programs"} groups={groups} allowed={id=>id==="Tour Programs"||sales}/>
}
function Frame({title,detail,close,children}:{title:ReactNode;detail:string;close:()=>void;children:ReactNode}){
 return <RecordPopup className="trip-dialog" onClose={close}><RecordPopupHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{detail}</DialogDescription></RecordPopupHeader>{children}</RecordPopup>
}
type TripDraft={data?:Trip;revision:number;edit:boolean;publish:boolean;fresh:boolean};
type ProgramProps={footer?:ReactNode;promos?:boolean;rules?:{policy?:Trip["pricing"]};projectIds:string[];rename?:boolean;partners?:ReactNode;slug:string;title:string;place:string;state:string;methods?:string;sales:boolean;studio:boolean;trips:string[];dates:Day[];orders?:Booking[];performance?:ReactNode;overview?:ReactNode;children?:ReactNode;trip?:TripDraft;panel?:string;related?:{slug:string;group:boolean;title:string}[]};
export function ProgramRecord(p:ProgramProps){
 const router=useRouter();
 const [order,pick]=useState<string>();
 const [tab,setTab]=useState(p.panel==="Partners"&&p.partners?"Partners":p.panel==="Marketing"&&(p.promos||p.studio||p.rules||p.trip?.edit)?"Marketing":p.panel==="Pricing"?"Pricing":p.panel==="Tasks"&&!p.trip?.fresh?"Tasks":"Overview"),[dirty,setDirty]=useState(false);
 const [trip,update]=useState(()=>p.trip?.fresh?blank("trip") as Trip:p.trip?.data);
 const [saving,busy]=useState(false),[error,fail]=useState("");
 const icons:Record<string,typeof Info>={Overview:Info,Itinerary:Route,Pricing:Tags,Departures:CalendarDays,Questions:MessageCircleQuestion,Bookings:Ticket,Tasks:ListChecks,Partners:Handshake,Marketing:Megaphone,Performance:ChartColumn};
 const tabs=["Overview","Itinerary","Pricing",...(!p.trip?.fresh?[...(p.sales||p.trip?["Departures","Questions"]:[]),...(p.orders?["Bookings"]:[]),"Tasks",...(p.partners?["Partners"]:[]),...(p.studio||p.promos||p.rules||p.trip?.edit?["Marketing"]:[]),...(p.performance?["Performance"]:[])]:[])];
 // Costs are saved by themselves, below the program's own form.
 const [slot,setSlot]=useState<HTMLElement|null>(null),[costsDirty,costs]=useState(false);
 // So are the questions travellers answer. Kept open once opened, so switching tabs loses nothing.
 const [asked,openQuestions]=useState(false),[askDirty,setAskDirty]=useState(false);
 const record=useMemo(()=>({slot,pricing:tab==="Pricing",edited:()=>setDirty(true),costs}),[slot,tab]);
 const leave=async()=>!saving&&(!(dirty||costsDirty||askDirty)||await askConfirm("Discard unsaved program changes?","Discard changes",true));
 const close=async()=>{if(await leave())router.replace("/programs",{scroll:false})};
 async function saveTrip(){
  if(!p.trip?.edit||!trip||saving)return;
  busy(true);fail("");
  try{
   const r=await fetch("/api/website?catalog=trips",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"trip",data:trip,revision:p.trip.revision,...(p.trip.fresh?{}:{previous:p.slug})})});
   const reply=await r.json() as {doc?:{data:Trip};error?:string};
   if(!r.ok||!reply.doc)throw Error(reply.error||"Could not save this program.");
   setDirty(false);router.replace("/programs?saved=1&trip="+encodeURIComponent(reply.doc.data.slug),{scroll:false});

  }catch(e){fail(e instanceof Error?e.message:"Save failed");busy(false)}
 }
 return <Frame title={p.trip?p.title:<textarea rows={1} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur()}}} className="pm-title" aria-label="Program name" maxLength={180} form="program-edit" name="title" required readOnly={!p.rename} defaultValue={p.title} onChange={()=>setDirty(true)}/> } detail={[p.place,p.state,p.methods].filter(Boolean).join(" · ")} close={close}>
 {p.related&&p.related.length>1&&<label className="mx-5 flex items-center gap-2 text-sm">Offer<select className="min-w-0 flex-1 rounded-lg border bg-background p-2" value={p.slug} onChange={async e=>{const next=p.related?.find(o=>o.slug===e.target.value);if(next&&await leave())router.replace("/programs?"+(next.group?"at":"trip")+"="+encodeURIComponent(next.slug)+"&panel="+(tab==="Pricing"?"Pricing":"Overview"),{scroll:false})}}>{p.related.map(o=><option key={o.slug} value={o.slug}>{o.title} · {o.group?"Rate sheet":"Trip"}</option>)}</select></label>}
 <nav className="trip-tabs program-tabs" aria-label="Program sections">{tabs.map(t=>{const Icon=icons[t];return <button key={t} aria-pressed={t===tab} onClick={e=>{const body=e.currentTarget.closest("nav")?.nextElementSibling;body?.scrollTo(0,0);if(t==="Departures")body?.querySelector("details.pm-availability")?.setAttribute("open","");if(t==="Questions")openQuestions(true);setTab(t)}}><Icon size={16} aria-hidden/>{t}</button>})}</nav>
 <div className="trip-scroll pm-body" data-section={tab}>
 {tab==="Overview"&&p.overview}
 {tab==="Overview"&&trip&&p.trip&&!p.trip.fresh&&<section className="pm-cover">
 {trip.images?.[0]&&<img src={trip.images[0]} alt=""/>}
 <div><small>{[trip.region,trip.place].filter(Boolean).join(" · ")}</small><h3>{trip.priceFrom>0?"From "+trip.currency+" "+trip.priceFrom.toLocaleString("en-GB"):"Rates pending"}</h3>
 <p>{trip.options?.length||0} options · {p.dates.length} departures</p></div></section>}
 {trip&&p.trip&&<div className="website-manager program-trip" hidden={!["Overview","Itinerary","Pricing"].includes(tab)}>
 <fieldset className="wm-form" disabled={!p.trip.edit||saving}><TripForm panel={tab} value={trip} isNew={p.trip.fresh} canPublish={p.trip.publish} onChange={v=>{update(v);setDirty(true)}}/></fieldset>
</div>}
 <div className="program-form" data-tab={tab} hidden={!["Itinerary","Pricing","Departures"].includes(tab)||!!trip} onChange={()=>setDirty(true)}><RecordContext.Provider value={record}>{p.children}</RecordContext.Provider></div>
 {!trip&&<div ref={setSlot} className="program-costing pp" hidden={tab!=="Pricing"}/>}
 {tab==="Departures"&&p.trip&&<TripOperations sales slug={p.slug} title={p.title}/> }
 {tab==="Departures"&&!p.trip&&p.trips.slice(1).map(slug=><TripOperations key={slug} sales slug={slug} title={slug.replaceAll("-"," ")}/>)}
 {asked&&<div hidden={tab!=="Questions"}><TripQuestions slug={p.slug} onDirty={setAskDirty}/></div>}
 {tab==="Bookings"&&<><h3 className="pm-heading">Bookings · {p.orders?.length}</h3>{p.orders?.map(o=><button type="button" className="trip-line pm-booking w-full" key={o.id} onClick={()=>pick(o.id)}><b>{format(o.travel_date)}</b><span>{o.quantity} guests</span><span className="pm-status">{o.payment==="contract"?"partner contract":o.payment}</span><span>{o.id}</span><ChevronRight/></button>)}{!p.orders?.length&&<p className="pm-empty">No website bookings yet.</p>}
 {order&&<WebsiteBookings sales popupOnly order={order} onClose={()=>pick(undefined)}/>}</>}
 {p.partners&&<div hidden={tab!=="Partners"}>{p.partners}</div>}
 {tab==="Marketing"&&p.promos&&<ProgramOffers slug={p.slug}/>}
 {p.rules&&<div hidden={tab!=="Marketing"}><details className="pm-rules"><summary>Advanced group rules</summary><GroupPricing contract changed={()=>setDirty(true)} initial={p.rules.policy}/></details></div>}
 {tab==="Marketing"&&trip&&p.trip?.edit&&(trip.pricing||trip.booking==="online"&&(trip.perPerson||!!trip.rates?.length))&&<details className="pm-rules"><summary>Advanced group rules</summary><GroupPricing initial={trip.pricing} mixed={!!trip.rates?.length} onChange={pricing=>{update({...trip,pricing});setDirty(true)}}/></details>}
 {(tab==="Tasks"||tab==="Marketing"&&p.studio)&&<ProgramWork projects={p.projectIds} studio={p.studio} slug={p.slug} title={p.title} sales={p.sales} marketing={tab==="Marketing"}/>}
 {tab==="Performance"&&p.performance}
 </div>
 {tab!=="Partners"&&tab!=="Questions"&&<footer className="pm-footer" onChange={()=>setDirty(true)}>
 {trip&&p.trip?<>{error&&<p role="alert">{error}</p>}
 {!p.trip.fresh&&p.trip.data?.published&&<a href={"/site/trips/p/"+p.slug} target="_blank" rel="noreferrer">View trip ↗</a>}
 {p.trip.edit?<Button disabled={saving||!dirty} onClick={saveTrip}>{saving?"Saving…":"Save program"}</Button>:<p>View only</p>}</>:p.footer}
 </footer>}
 </Frame>
}
type Tour={slug:string;title:string;join:boolean};
export function DepartureWorkspace({trips,dates,today,trip,date,account}:{account:string;trips:Tour[];dates:Day[];today:string;trip?:string;date?:string}){
 const [active,setActive]=useState(trip||""),[selected,select]=useState(date||""),[view,setView]=useSalesFilter(account+":view","List"),[q,search]=useSalesFilter(account+":tripSearch",""),[stage,filter]=useSalesFilter(account+":stage","");
 const [month,setMonth]=useSalesFilter(date?"":account+":month",(date||today).slice(0,7));
 const [rows,setRows]=useState(dates);
 const chosen=trips.find(t=>t.slug===active);
 const titles=new Map(trips.map(t=>[t.slug,t.title]));
 const matches=(t:string)=>t.toLowerCase().includes(q.trim().toLowerCase());
 const items=rows.filter(d=>matches([titles.get(d.slug),d.slug,d.date,format(d.date)].join(" "))&&(!stage||d.stage===stage));
 function show(slug:string,day=""){select(day);setActive(slug)}
 function close(){setActive("");if(trip)window.history.replaceState(null,"","/programs/departures")}
 const first=new Date(month+"-01T12:00:00Z");
 function step(n:number){first.setUTCMonth(first.getUTCMonth()+n);setMonth(first.toISOString().slice(0,7))}
 const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 const events=items.flatMap(d=>[{d,when:d.date,label:"Departure"},{d,when:d.deadline,label:"Close"}]).filter(e=>e.when).sort((a,b)=>a.when.localeCompare(b.when));
 const card=(d:Day,label:string)=><button key={label+d.slug+d.date} className="trip-line" onClick={()=>show(d.slug,d.date)}><strong>{label}{view==="List"&&<small className="sales-deadline">{d.deadline?(d.deadline<today?"Closed ":"Closes ")+format(d.deadline):"No deadline"}</small>}</strong><span>{titles.get(d.slug)||d.slug}</span><small className="sales-state" data-stage={d.stage}>{d.stage}{d.decision!=="open"?" · "+d.decision:""}</small></button>;
 return <div className="trip-work"><TripBar sales dates account={account}/>
 <div className="sales-heading"><h2>Departures <small role="status">{items.length} of {rows.length}</small></h2><select value="" aria-label="Manage a trip" onChange={e=>show(e.target.value)}><option value="" disabled>Manage trip or add date…</option>{trips.map(t=><option key={t.slug} value={t.slug}>{t.title}{t.join?"":" · Other"}</option>)}</select></div>
 <div className="trip-controls">
 <input type="search" value={q} placeholder="Trip name, code or date" aria-label="Search trips" onChange={e=>search(e.target.value)}/>
 <select aria-label="Departure status" value={stage} onChange={e=>filter(e.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="active">Active</option><option value="historical">History</option></select>
 {["List","Calendar","Timeline"].map((v,i)=>{const Icon=[List,CalendarDays,GanttChart][i];return <Button key={v} aria-pressed={view===v} variant={view===v?"default":"outline"} onClick={()=>setView(v)}><Icon/>{v}</Button>})}
 </div>

 {view==="Calendar"?<>
 <div className="trip-controls"><Button variant="outline" aria-label="Previous month" onClick={()=>step(-1)}><ChevronLeft/></Button><strong>{first.toLocaleDateString("en-GB",{month:"long",year:"numeric"})}</strong><Button variant="outline" aria-label="Next month" onClick={()=>step(1)}><ChevronRight/></Button><Button variant="ghost" onClick={()=>setMonth(today.slice(0,7))}>Today</Button></div>
 {items.length>0&&!events.some(e=>e.when.startsWith(month))&&<p role="status">No departures or deadlines this month.</p>}<div className="trip-grid">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(w=><strong key={w}>{w}</strong>)}{Array.from({length:days},(_,i)=>{const day=month+"-"+String(i+1).padStart(2,"0");return <div key={day} style={{gridColumnStart:i===0?first.getUTCDay()+1:undefined}}><strong>{i+1}</strong>{events.filter(e=>e.when===day).map(e=>card(e.d,e.label))}</div>})}</div></>:view==="Timeline"?events.map(e=>card(e.d,format(e.when)+" · "+e.label)):[...items].sort((a,b)=>Number(a.date<today)-Number(b.date<today)||(a.date<today?b.date.localeCompare(a.date):a.date.localeCompare(b.date))).map(d=>card(d,format(d.date)))}
 {!items.length&&<p className="sales-empty">No matching departures. <Button variant="ghost" onClick={()=>{filter("");search("")}}>Clear filters</Button></p>}
 {chosen&&<Frame title={chosen.title} detail={selected?format(selected):"Trip settings"} close={close}><div className="trip-scroll"><TripOperations sales slug={chosen.slug} title={chosen.title} focusDate={selected} onRefresh={next=>setRows(old=>[...old.filter(d=>d.slug!==chosen.slug),...next.map(d=>({slug:chosen.slug,date:d.date,deadline:d.deadline,stage:d.stage,decision:d.goStatus}))].sort((a,b)=>a.date.localeCompare(b.date)))}/></div></Frame>}
 </div>
}
