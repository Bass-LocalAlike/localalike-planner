"use client";
import {ChevronDown} from "@/components/ui/chevron";
import {useState} from "react";
import {BarChart3,RefreshCw} from "lucide-react";
import {Button} from "@/components/ui/button";
import type {Visit} from "@/lib/performance/visits";
import {totals,type Fact} from "@/lib/performance/report";
import type {DepartureFinance} from "@/lib/performance/departure-finance";
type DepartureReport={departures:DepartureFinance[];unlinked:string[]};
import "./panel.css";

const names:Record<string,string>={standard:"Standard",join:"Join tour",private:"Private & corporate",unknown:"Type unconfirmed"};
function amounts(t:ReturnType<typeof totals>){
 return [...t.values].map(([code,n])=>code+" "+(n/100).toLocaleString("en-US",{minimumFractionDigits:2})).join(" · ")||"—";
}
const thb=(n:number|null)=>n===null?"—":"THB "+(n/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
/** Trip Projects next to their paid bookings. Cost and profit are each Project's own finance figures. */
function Departures({report,program,date}:{report:DepartureReport;program:string;date:string}){
 const rows=report.departures.filter(d=>(!program||d.tripSlug===program)&&(!date||d.date===date));
 return <section className="la-departures" aria-label="Departure finance">
  <h4>Departure finance</h4>
  <p>Paid bookings per trip Project, the revenue allocated to that Project, and the Project's own cost and profit. Profit shows once the Project's costs are complete. Break-even needs costs split into fixed and per-person.</p>
  {report.unlinked.length>0&&<p role="status">{report.unlinked.length} paid booking{report.unlinked.length===1?"":"s"} belong to no trip Project and are allocated nowhere: {report.unlinked.slice(0,6).join(", ")}{report.unlinked.length>6?"…":""}</p>}
  {rows.length?<div className="master-table-wrap"><table className="master-table stack-table"><thead><tr><th>Project</th><th>Trip</th><th>Travellers</th><th>Paid bookings</th><th>Allocated</th><th>Not allocated</th><th>Cost</th><th>Profit</th><th>Margin</th></tr></thead><tbody>
   {rows.map(d=><tr key={d.projectId}><td data-label="Project">{d.projectId}</td><td data-label="Trip">{d.tripSlug.replaceAll("-"," ")||"Custom trip"}<small> · {d.date||"Date to agree"} · {names[d.type]||d.type}</small></td>
   <td data-label="Travellers">{d.participants}{d.occupancy!==null?` · ${d.occupancy}%`:""}{d.belowMinimum?" · below minimum":""}</td><td data-label="Paid bookings">{d.bookings} · {thb(d.bookedSatang)}</td><td data-label="Allocated">{thb(d.allocatedSatang)}</td>
   <td data-label="Not allocated">{d.unallocated.length?d.unallocated.join(", "):"—"}{d.allocatedElsewhere.length?` (elsewhere: ${d.allocatedElsewhere.join(", ")})`:""}</td><td data-label="Cost">{thb(d.costSatang)}</td>
   <td data-label="Profit">{d.actualProfitSatang!==null?thb(d.actualProfitSatang):d.estimatedProfitSatang!==null?"Est. "+thb(d.estimatedProfitSatang):"Not final"}</td><td data-label="Margin">{d.marginPercent!==null?d.marginPercent+"%":"—"}</td></tr>)}
  </tbody></table></div>:<p>No trip Projects match these filters.</p>}
 </section>
}
export function Measures({items}:{items:[string,string|number][]}){
 return <div className="la-measures">{items.map(([name,n])=><div key={name}><small>{name}</small><strong>{n}</strong></div>)}</div>
}
/** The shared Program performance report. With `program` (a website trip slug, the key the report groups by) it opens on that program. */
export function Performance({program:scope=""}:{program?:string}={}){
 const [open,setOpen]=useState(false),[data,setData]=useState<{rows:Fact[];money:boolean;visits:Visit[];departures?:DepartureReport|null}>(),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [campaign,setCampaign]=useState("");
 const [program,setProgram]=useState(scope),[flow,setFlow]=useState(""),[date,setDate]=useState("");
 async function load(){
  if(busy)return;
  setBusy(true);setError("");
  try{
   const res=await fetch("/api/performance",{cache:"no-store"});
   if(!res.ok)throw Error(String(res.status));
   setData(await res.json());
  }catch(e){setData(undefined);setError(e instanceof Error && e.message==="403"?"Performance access required.":"Could not load performance. Try refreshing.")}
  finally{setBusy(false)}
 }
 const all=data?.rows??[];
 const rows=all.filter(r=>(!campaign||campaign===r.campaign)&&(!program||r.slug===program)&&(!flow||r.flow===flow)&&(!date||r.day===date));
 const t=totals(rows);
 const visits=(data?.visits??[]).filter(v=>!program||program===v.slug).reduce((a,v)=>({views:a.views+v.views,seconds:a.seconds+v.seconds,deep:a.deep+v.deep}),{views:0,seconds:0,deep:0});
 const groups=new Map<string,Fact[]>();
 for(const r of rows){const key=JSON.stringify([r.slug,r.day,r.flow]);if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(r)}
 return <div className="la-report">
 <Button type="button" variant="ghost" aria-expanded={open} onClick={()=>{if(!open)void load();setOpen(!open)}}><BarChart3/>Program performance<ChevronDown/></Button>
 {open&&<div className="la-report-body">
 <div className="la-controls">
 <select aria-label="Journey" value={flow} onChange={e=>setFlow(e.target.value)}><option value="">All journeys</option>{Object.entries(names).map(([v,label])=><option value={v} key={v}>{label}</option>)}</select>
 <select aria-label="Program" value={program} onChange={e=>setProgram(e.target.value)}><option value="">All programs</option>{[...new Set([scope,...all.map(r=>r.slug),...(data?.visits??[]).map(v=>v.slug)].filter(Boolean))].sort().map(s=><option key={s} value={s}>{s.replaceAll("-"," ")}</option>)}</select>
 <select aria-label="Booking-page campaign" value={campaign} onChange={e=>setCampaign(e.target.value)}><option value="">All campaigns</option>{[...new Set(all.map(r=>r.campaign))].sort().map(c=><option key={c} value={c}>{c}</option>)}</select>
 <label>Travel date <input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
 <Button variant="ghost" size="sm" onClick={()=>{setCampaign("");setDate("");setFlow("");setProgram(scope)}}>Reset</Button>
 <Button variant="outline" size="sm" disabled={busy} onClick={load}><RefreshCw/>{busy?"Loading…":"Refresh"}</Button>
 </div>
 {error&&<p role="alert">{error}</p>}
 {data&&!busy&&!flow&&!date&&!campaign&&<><p>Opted-in trip page views · All time through the first tab hide · Each view counts separately.</p>
 {visits.views?<Measures items={[["Views",visits.views],["Average active time",Math.round(visits.seconds/visits.views)+"s"],["Scrolled 75%",Math.round(100*visits.deep/visits.views)+"%"]]}/>:<p>No opted-in visits recorded yet.</p>}</>}
 {data&&!busy&&(rows.length?<>
 <Measures items={[["Requests",t.enquiries],["Interested travellers",t.interest],["Requests paid",t.enquiries? t.converted+" / "+t.enquiries+" · "+Math.round(100*t.converted/t.enquiries)+"%":"—"],["Paid bookings",t.bookings],["Booked travellers",t.pax],["Payment reviews",t.review],...data.money?[["Verified payments",amounts(t)] as [string,string]]:[]]}/>
 <p>Website records · All time by travel date. Campaign uses the page where each request or booking was submitted. Interest includes converted requests. Payments exclude reviews and cancellations. Recognised revenue, costs and profit are unavailable.</p>
 <div className="la-results">{[...groups].map(([key,items])=>{
 const r=items[0],g=totals(items);
 return <button type="button" key={key} onClick={()=>{setProgram(r.slug);setFlow(r.flow);setDate(r.day)}}><span><strong>{r.slug.replaceAll("-"," ")||"Custom trip"}</strong><small>{names[r.flow]} · {r.day||"Date to agree"}</small></span><span>{g.enquiries} requests · {g.bookings} paid · {g.pax} travellers{data.money&&<small>{amounts(g)}</small>}</span></button>
 })}</div></>:<p>No website bookings or requests match these filters.</p>)}
 {data?.departures&&!busy&&<Departures report={data.departures} program={program} date={date}/>}
 </div>}
 </div>
}
