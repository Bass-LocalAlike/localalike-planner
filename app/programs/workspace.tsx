"use client";
import {ChevronRight,ChevronLeft} from "@/components/ui/chevron";
import {SalesNav,useSalesFilter} from "../sales/workspace-nav";
import {useState,type ReactNode} from "react";
import {CalendarDays, MapPin, List, GanttChart} from "lucide-react";
import RecordPopup,{RecordPopupHeader} from "@/app/studio/record-popup";
import {DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import {TripOperations} from "@/app/website/trip-departures";
import {openAssignWork} from "@/app/assignments/assign-work-popup";
import "./workspace.css";

type Day={slug:string;date:string;deadline:string;stage:string;decision:string};
type Booking={id:string;travel_date:string;quantity:number;payment:string};
const format=(s:string)=>s?new Date(s+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"}):"No deadline";
export function TripBar({sales,dates=false,account,groups=false}:{sales:boolean;dates?:boolean;account:string;groups?:boolean}){
 return <SalesNav account={account} page={dates?"Join Tour":"Tour Programs"} groups={groups} allowed={id=>id==="Tour Programs"||sales}/>
}
function Frame({title,detail,close,children}:{title:string;detail:string;close:()=>void;children:ReactNode}){
 return <RecordPopup className="trip-dialog" onClose={close}><RecordPopupHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{detail}</DialogDescription></RecordPopupHeader>{children}</RecordPopup>
}
type ProgramProps={slug:string;title:string;place:string;state:string;image?:string;rates:boolean;sales:boolean;studio:boolean;autoOpen:boolean;trips:string[];dates:Day[];orders?:Booking[];performance:ReactNode;overview:ReactNode;summary:string;children:ReactNode};
export function ProgramRecord(p:ProgramProps){
 const [open,setOpen]=useState(p.autoOpen),[tab,setTab]=useState("Overview"),[dirty,setDirty]=useState(false);
 const tabs=["Overview","Itinerary","Pricing",...(p.sales?["Departures"]:[]),...(p.orders?["Bookings"]:[]),"Tasks",...(p.studio?["Marketing"]:[]),...(p.performance?["Performance"]:[])];
 const close=()=>{if(!dirty||confirm("Discard unsaved program changes?")){setDirty(false);setOpen(false);setTab("Overview")}};
 return <><div className="program-listing"><button type="button" id={p.slug} className="trip-row" onClick={()=>setOpen(true)}>
 {p.image?<img src={p.image} loading="lazy" alt=""/>:<MapPin/>}
 <span><strong>{p.title}</strong><small>{p.place} · {p.summary}{!p.rates?" · Rates pending":""}{p.dates.length?" · "+p.dates.length+" dates":""}</small></span>
 <span className="trip-state" data-status={p.state}>{p.state}</span><ChevronRight size={17}/></button><Button variant="outline" aria-label={"Pricing for "+p.title} onClick={()=>{setTab("Pricing");setOpen(true)}}>Pricing</Button></div>
 {open&&<Frame title={p.title} detail={p.place+" · "+p.state} close={close}>
 <nav className="trip-tabs program-tabs" aria-label="Program sections">{tabs.map(t=><button key={t} aria-pressed={t===tab} onClick={()=>setTab(t)}>{t}</button>)}</nav>
 <div className="trip-scroll">
 {tab==="Overview"&&p.overview}
 <div className="program-form" data-tab={tab} hidden={tab!=="Itinerary"&&tab!=="Pricing"} onChange={()=>setDirty(true)}>{p.children}</div>
 {tab==="Departures"&&<>{p.dates.map(d=><a className="trip-line" key={d.slug+d.date} href={dateUrl(d)}>{format(d.date)} · {d.stage} · Booking closes {format(d.deadline)} ↗</a>)}{!p.dates.length&&<p>No departures linked to this program.</p>}<a className="trip-line" href="/programs/departures">Manage departures →</a></>}
 {tab==="Bookings"&&<>{p.orders?.map(o=><a className="trip-line" key={o.id} href={"/bookings?order="+encodeURIComponent(o.id)}>{format(o.travel_date)} · {o.quantity} guests · {o.payment} · {o.id} ↗</a>)}{!p.orders?.length&&<p>No linked website bookings.</p>}</>}
 {tab==="Tasks"&&<div className="trip-controls"><Button onClick={()=>openAssignWork({title:p.title,...(p.sales?{source:{system:"Sales & Operations",kind:"Tour program",id:p.slug}}:{})})}>Assign work</Button><a href="/my-tasks">My tasks ↗</a><a href="/my-approvals">Approvals ↗</a></div>}
 {tab==="Marketing"&&<><a className="trip-line" href="/studio?departures=1">Open Studio calendar ↗</a>{p.dates.map(d=><a className="trip-line" key={d.slug+d.date} href={"/studio?"+new URLSearchParams({departures:"1",tour:d.slug,departure:d.date})}>Studio · {format(d.date)} ↗</a>)}{p.trips.map(s=><a key={s} className="trip-line" href={"/site/trips/p/"+s} target="_blank" rel="noreferrer">{s} ↗</a>)}</>}
 {tab==="Performance"&&p.performance}
 </div></Frame>}</>
}
const dateUrl=(d:Day)=>"/programs/departures?"+new URLSearchParams({trip:d.slug,date:d.date});
type Tour={slug:string;title:string;join:boolean};
export function DepartureWorkspace({trips,dates,today,trip,date,account}:{account:string;trips:Tour[];dates:Day[];today:string;trip?:string;date?:string}){
 const [active,setActive]=useState(trip||""),[selected,select]=useState(date||""),[view,setView]=useSalesFilter(account+":view","List"),[q,search]=useSalesFilter(account+":tripSearch",""),[stage,filter]=useSalesFilter(account+":stage","");
 const [month,setMonth]=useSalesFilter(date?"":account+":month",(date||today).slice(0,7));
 const [rows,setRows]=useState(dates);
 const chosen=trips.find(t=>t.slug===active);
 const titles=new Map(trips.map(t=>[t.slug,t.title]));
 const matches=(t:string)=>t.toLowerCase().includes(q.trim().toLowerCase());
 const items=rows.filter(d=>matches(titles.get(d.slug)||d.slug)&&(!stage||d.stage===stage));
 function show(slug:string,day=""){select(day);setActive(slug)}
 function close(){setActive("");if(trip)window.history.replaceState(null,"","/programs/departures")}
 const first=new Date(month+"-01T12:00:00Z");
 function step(n:number){first.setUTCMonth(first.getUTCMonth()+n);setMonth(first.toISOString().slice(0,7))}
 const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 const events=items.flatMap(d=>[{d,when:d.date,label:"Departure"},{d,when:d.deadline,label:"Close"}]).filter(e=>e.when).sort((a,b)=>a.when.localeCompare(b.when));
 const card=(d:Day,label:string)=><button key={label+d.slug+d.date} className="trip-line" onClick={()=>show(d.slug,d.date)}><strong>{label}</strong> · {titles.get(d.slug)||d.slug} · {d.stage}{d.decision!=="open"?" · "+d.decision:""}</button>;
 return <div className="trip-work"><TripBar sales dates account={account}/>
 <div className="trip-controls">
 <input type="search" value={q} placeholder="Search trips" aria-label="Search trips" onChange={e=>search(e.target.value)}/>
 <select aria-label="Departure status" value={stage} onChange={e=>filter(e.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="active">Active</option><option value="historical">History</option></select>
 {["List","Calendar","Timeline"].map((v,i)=>{const Icon=[List,CalendarDays,GanttChart][i];return <Button key={v} variant={view===v?"default":"outline"} onClick={()=>setView(v)}><Icon/>{v}</Button>})}
 </div>
 <div className="trip-controls"><select value="" aria-label="Manage a trip" onChange={e=>show(e.target.value)}><option value="" disabled>Manage trip or add date…</option>{trips.map(t=><option key={t.slug} value={t.slug}>{t.title}{t.join?"":" · Other"}</option>)}</select><small>{items.length} departures</small></div>
 {view==="Calendar"?<>
 <div className="trip-controls"><Button variant="outline" aria-label="Previous month" onClick={()=>step(-1)}><ChevronLeft/></Button><strong>{first.toLocaleDateString("en-GB",{month:"long",year:"numeric"})}</strong><Button variant="outline" aria-label="Next month" onClick={()=>step(1)}><ChevronRight/></Button><Button variant="ghost" onClick={()=>setMonth(today.slice(0,7))}>Today</Button></div>
 <div className="trip-grid">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(w=><strong key={w}>{w}</strong>)}{Array.from({length:days},(_,i)=>{const day=month+"-"+String(i+1).padStart(2,"0");return <div key={day} style={{gridColumnStart:i===0?first.getUTCDay()+1:undefined}}><strong>{i+1}</strong>{events.filter(e=>e.when===day).map(e=>card(e.d,e.label))}</div>})}</div></>:view==="Timeline"?events.map(e=>card(e.d,format(e.when)+" · "+e.label)):items.map(d=>card(d,format(d.date)+" · Closes "+format(d.deadline)))}
 {!items.length&&<p>No matching departures.</p>}
 {chosen&&<Frame title={chosen.title} detail={selected?format(selected):"Trip settings"} close={close}><div className="trip-scroll"><TripOperations sales slug={chosen.slug} title={chosen.title} focusDate={selected} onRefresh={next=>setRows(old=>[...old.filter(d=>d.slug!==chosen.slug),...next.map(d=>({slug:chosen.slug,date:d.date,deadline:d.deadline,stage:d.stage,decision:d.goStatus}))].sort((a,b)=>a.date.localeCompare(b.date)))}/></div></Frame>}
 </div>
}
