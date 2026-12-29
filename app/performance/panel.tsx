"use client";
import { askText } from "@/components/ui/ask";
import {DateInput} from '@/components/ui/date-input';
import { inProgramScope } from "@/lib/programs/program-trip-links";
import {ChevronDown} from "@/components/ui/chevron";
import {useState,useEffect} from "react";
import {BarChart3,RefreshCw,Users,TicketCheck,MessageSquare,Eye} from "lucide-react";
import {Button} from "@/components/ui/button";
import type {Visit,Traffic,Outcome} from "@/lib/performance/visits";
import {totals,type Fact} from "@/lib/performance/report";
import type {DepartureFinance} from "@/lib/performance/departure-finance";
type CostReport=import("@/lib/performance/break-even").BreakEven&{confirmation:import("@/lib/performance/break-even").Confirmation|null};
type DepartureReport={departures:DepartureFinance[];unlinked:string[];costs?:Record<string,CostReport|undefined>};
import "./panel.css";
import {TravelCalendar} from "./travel-calendar";

const names:Record<string,string>={standard:"Standard",join:"Join tour",private:"Private & corporate",unknown:"Type unconfirmed"};
function amounts(t:ReturnType<typeof totals>){
 return [...t.values].map(([code,n])=>code+" "+(n/100).toLocaleString("en-US",{minimumFractionDigits:2})).join(" · ")||"—";
}
const thb=(n:number|null)=>n===null?"—":"THB "+(n/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
/** Trip Projects next to their paid bookings. Cost and profit are each Project's own finance figures. */
function Departures({report,inScope,date,canMark,reload}:{report:DepartureReport;inScope:(slug:string)=>boolean;date:string;canMark:boolean;reload:()=>void}){
 const rows=report.departures.filter(d=>inScope(d.tripSlug)&&(!date||d.date===date));
 return <section className="la-departures" aria-label="Departure finance">
  <h4>Departure finance · {rows.length}</h4><small>All activity dates &amp; campaigns · {date||"All travel dates"}</small>
  <details><summary>How finance is calculated</summary><p>Paid bookings per trip Project, the revenue allocated to that Project, and the Project's own cost and profit. Profit shows once the Project's costs are complete. Paid add-ons are shown apart from the booking total. Break-even shows only once Finance has marked every cost and confirmed the price per person.</p></details>
  {report.unlinked.length>0&&<p role="status">{report.unlinked.length} paid booking{report.unlinked.length===1?"":"s"} belong to no trip Project and are allocated nowhere: {report.unlinked.slice(0,6).join(", ")}{report.unlinked.length>6?"…":""}</p>}
  {rows.length?<div className="master-table-wrap"><table className="master-table stack-table"><thead><tr><th>Project</th><th>Trip</th><th>Travellers</th><th>Paid bookings</th><th>Add-ons</th><th>Allocated</th><th>Not allocated</th><th>Cost</th><th>Profit</th><th>Margin</th><th>Break-even</th></tr></thead><tbody>
   {rows.map(d=><tr key={d.projectId}><td data-label="Project">{d.projectId}</td><td data-label="Trip">{d.tripSlug.replaceAll("-"," ")||"Custom trip"}<small> · {d.date||"Date to agree"} · {names[d.type]||d.type}</small></td>
   <td data-label="Travellers">{d.participants}{d.occupancy!==null?` · ${d.occupancy}%`:""}{d.belowMinimum?" · below minimum":""}</td><td data-label="Paid bookings">{d.bookings} · {thb(d.bookedSatang)}</td><td data-label="Add-ons">{d.addOns?`${d.addOns} · ${thb(d.addOnsSatang)}`:"—"}</td><td data-label="Allocated">{thb(d.allocatedSatang)}</td>
   <td data-label="Not allocated">{d.unallocated.length?d.unallocated.join(", "):"—"}{d.allocatedElsewhere.length?` (elsewhere: ${d.allocatedElsewhere.join(", ")})`:""}</td><td data-label="Cost">{thb(d.costSatang)}</td>
   <td data-label="Profit">{d.actualProfitSatang!==null?thb(d.actualProfitSatang):d.estimatedProfitSatang!==null?"Est. "+thb(d.estimatedProfitSatang):"Not final"}</td><td data-label="Margin">{d.marginPercent!==null?d.marginPercent+"%":"—"}</td>
   <td data-label="Break-even">{d.breakEven!==null?`${d.breakEven} travellers`:<small>{d.breakEvenReason||"Not available"}</small>}</td></tr>)}
  </tbody></table></div>:<p>No departures to report.</p>}
  {canMark&&rows.map(d=>report.costs?.[d.projectId]&&<CostMarks key={d.projectId} projectId={d.projectId} costs={report.costs[d.projectId]!} reload={reload}/>)}
 </section>
}
/** Finance only: mark each cost fixed or per-person, then confirm the price per person. Records inputs; moves no money. */
function CostMarks({projectId,costs,reload}:{projectId:string;costs:CostReport;reload:()=>void}){
 const [busy,setBusy]=useState(false),[note,setNote]=useState(""),[price,setPrice]=useState(costs.confirmation?String(costs.confirmation.pricePerPersonSatang/100):"");
 async function send(body:Record<string,unknown>,done:string){
  setBusy(true);setNote("");
  try{const r=await fetch("/api/performance",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({projectId,...body})});const j=await r.json().catch(()=>({})) as {error?:string};if(!r.ok)throw Error(j.error||"Could not save.");setNote(done);reload();}
  catch(e){setNote(e instanceof Error?e.message:"Could not save.")}finally{setBusy(false)}
 }
 return <details className="la-costs"><summary>Costs for break-even · {projectId}{costs.breakEven!==null?` · ${costs.breakEven} travellers`:""}</summary>
  {costs.lines.length?<ul>{costs.lines.map(l=><li key={l.expenseId}><span>{l.label}</span><small>{thb(l.costSatang)}</small>
   <select aria-label={"How "+l.label+" behaves"} disabled={busy} value={l.mark?.behaviour||""} onChange={async e=>{const b=e.target.value;if(b==="fixed")void send({action:"mark",expenseId:l.expenseId,behaviour:b},"Marked as fixed.");else if(b==="per_person"){const n=await askText({title:"How many people does this cost cover?",value:String(l.mark?.people||""),range:[1,10000]});if(n)void send({action:"mark",expenseId:l.expenseId,behaviour:b,people:Number(n)},"Marked as per-person.");}}}>
    <option value="" disabled>Not marked</option><option value="fixed">Fixed</option><option value="per_person">Per person{l.mark?.people?` (${l.mark.people} people)`:""}</option></select></li>)}</ul>:<p>No approved costs on this Project yet.</p>}
  <label>Price per person (THB) <input inputMode="decimal" value={price} disabled={busy} onChange={e=>setPrice(e.target.value)}/></label>
  <Button size="sm" variant="outline" disabled={busy||!/^\d+(\.\d{1,2})?$/.test(price)} onClick={()=>void send({action:"confirm",price:Math.round(Number(price)*100)},"Inputs confirmed.")}>Confirm inputs</Button>
  {costs.missing.length>0&&<p className="wm-hint">{costs.missing.join(" ")}</p>}
  {costs.confirmation&&<p className="wm-hint">Last confirmed by {costs.confirmation.by}.</p>}
  {note&&<p role="status">{note}</p>}
 </details>
}
export function Measures({items}:{items:[string,string|number][]}){
 return <div className="la-measures">{items.map(([name,n])=><div key={name}><small>{name}</small><strong>{n}</strong></div>)}</div>
}
/** The shared Program performance report. With `program` (a website trip slug, the key the report groups by) it opens on that program. */
export function Performance({program:scope="",trips=[],calendar={},standard=false}:{standard?:boolean;program?:string;trips?:string[];calendar?:Record<string,string>}={}){
 const [open,setOpen]=useState(!!scope),[data,setData]=useState<{rows:Fact[];money:boolean;traffic:Traffic[];outcomes:Outcome[];visits:Visit[];departures?:DepartureReport|null;canMarkCosts?:boolean}>(),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [from,setFrom]=useState(""),[until,setUntil]=useState("");
 const invalid=!!from&&!!until&&from>until;
 const within=(day?:string)=>!scope||((!from||!!day&&day>=from)&&(!until||!!day&&day<=until));
 const [campaign,setCampaign]=useState("");
 const [program,setProgram]=useState(scope),[flow,setFlow]=useState(""),[date,setDate]=useState("");
 // On a program's own page the report covers its key and the website trips explicitly linked to it, nothing guessed.
 const inScope=(slug:string)=>inProgramScope(slug,scope||program,scope,trips);
 useEffect(()=>{if(scope)void load()},[scope]);
 async function load(){
  if(busy)return;
  setBusy(true);setError("");
  try{
   const res=await fetch(scope?"/api/performance?program="+encodeURIComponent(scope):"/api/performance",{cache:"no-store"});
   if(!res.ok)throw Error(String(res.status));
   setData(await res.json());
  }catch(e){setData(undefined);setError(e instanceof Error && e.message==="403"?"Performance access required.":"Could not load performance. Try refreshing.")}
  finally{setBusy(false)}
 }
 const all=data?.rows??[];
 const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
 const days=new Set(Object.keys(calendar));
 if(scope){
   for(const r of all) if(inScope(r.slug)&&r.day) days.add(r.day);
   for(const d of data?.departures?.departures??[]) if(inScope(d.tripSlug)&&d.date) days.add(d.date);
 }
 const travelDays=[...days].filter(day=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))).sort();
 const dayFormat=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
 const activity=all.filter(r=>inScope(r.slug)&&within(r.activityDay));
 const rows=activity.filter(r=>(!campaign||campaign===r.campaign)&&inScope(r.slug)&&(!flow||r.flow===flow)&&(!date||r.day===date));
 const t=totals(rows);
 const visits=(data?.visits??[]).filter((v:Visit&{day?:string})=>inScope(v.slug)&&within(v.day)).reduce((a,v)=>({views:a.views+v.views,seconds:a.seconds+v.seconds,deep:a.deep+v.deep}),{views:0,seconds:0,deep:0});
 const sources=new Map<string,number>();
 let views=0,since="";
 for(const row of data?.traffic??[]){
   if(!inScope(row.slug)||!within(row.since))continue;
   sources.set(row.source,(sources.get(row.source)||0)+row.views);
   views+=row.views;
   if(!since||row.since<since)since=row.since;
 }
 const conversions=activity.filter(r=>r.tracked).reduce((a,r)=>({paid:a.paid+r.bookings,requests:a.requests+r.enquiries}),{paid:0,requests:0});
 const breakdown=new Map<string,Map<string,Fact[]>>();
 for(const row of rows){
   if(!row.bookings&&!row.enquiries)continue;
   const source=row.channel||"Unattributed";
   if(!breakdown.has(source))breakdown.set(source,new Map());
   const campaigns=breakdown.get(source)!;
   const name=row.tag||"No campaign";
   if(!campaigns.has(name))campaigns.set(name,[]);
   campaigns.get(name)!.push(row);
 }
 const channels=[...new Set([...breakdown.keys(),...(!campaign&&!date?sources.keys():[])])].map(name=>{
   const campaigns=breakdown.get(name)??new Map<string,Fact[]>();
   return {name,campaigns,counts:totals([...campaigns.values()].flat())};
 }).sort((a,b)=>b.counts.bookings-a.counts.bookings||b.counts.enquiries-a.counts.enquiries||(sources.get(b.name)||0)-(sources.get(a.name)||0));
 const ratio=(n:number)=>views?(100*n/views).toLocaleString("en-US",{maximumFractionDigits:2})+"%":"—";
 const groups=new Map<string,Fact[]>();
 for(const r of rows){const key=JSON.stringify([r.slug,r.day,r.flow]);if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(r)}
 const [reportView,setReportView]=useState("Sales");
 const rate=t.enquiries?Math.round(100*t.converted/t.enquiries):0;
 const scroll=visits.views?Math.round(100*visits.deep/visits.views):0;
 return <div className={scope?"la-report program-metrics":"la-report"}>
 {!scope&&<>
 <Button type="button" variant="ghost" aria-expanded={open} onClick={()=>{if(!open)void load();setOpen(!open)}}><BarChart3/>Program performance<ChevronDown/></Button></>}
 {open&&<div className="la-report-body">
 {scope&&<nav className="pm-reports" aria-label="Performance reports">{["Sales","Sources","Traffic",...(data?.departures?["Finance"]:[])].map(view=>
 <button type="button" key={view} aria-pressed={view===reportView} onClick={()=>setReportView(view)}>{view}</button>)}</nav>}
 {scope&&reportView!=="Finance"&&<div className="pm-range"><strong>Activity dates <small>Bangkok time</small></strong>
 <label>From<DateInput type="date" aria-label="Activity from" value={from} max={until||undefined} onChange={e=>setFrom(e.target.value)}/></label>
 <label>To<DateInput type="date" aria-label="Activity to" value={until} min={from||undefined} onChange={e=>setUntil(e.target.value)}/></label>
 </div>}
 <div className="la-controls" data-report={scope?reportView:""}>
 {!scope&&<select aria-label="Journey" value={flow} onChange={e=>setFlow(e.target.value)}><option value="">All journeys</option>{Object.entries(names).map(([v,label])=><option value={v} key={v}>{label}</option>)}</select>}
 {!scope&&<select aria-label="Program" value={program} onChange={e=>setProgram(e.target.value)}><option value="">All programs</option>{[...new Set([scope,...all.map(r=>r.slug),...(data?.visits??[]).map(v=>v.slug)].filter(Boolean))].sort().map(s=><option key={s} value={s}>{s.replaceAll("-"," ")}</option>)}</select>}
 <label>Campaign <select aria-label="Booking-page campaign" value={campaign} onChange={e=>setCampaign(e.target.value)}><option value="">All campaigns</option>{[...new Set(all.filter(r=>!scope||inScope(r.slug)).map(r=>r.campaign))].sort().map(c=><option key={c} value={c}>{c}</option>)}</select></label>
 {scope&&standard?<TravelCalendar days={travelDays} today={today} value={date} onChange={setDate}/>:<label>Travel date {scope?<select aria-label="Travel date" value={date} onChange={e=>setDate(e.target.value)}>
   <option value="">All travel dates</option>
   {["Upcoming","Past"].map(label=>{
     const list=travelDays.filter(day=>(day<today)===(label==="Past"));
     return list.length?<optgroup key={label} label={label}>{list.map(day=>
       <option key={day} value={day}>{dayFormat.format(Date.parse(day))}{calendar[day]?" · "+calendar[day]:""}</option>)}</optgroup>:null;
   })}
 </select>:<DateInput type="date" value={date} onChange={e=>setDate(e.target.value)}/>}</label>}
 <Button type="button" variant="ghost" size="sm" onClick={()=>{setFrom("");setUntil("");setCampaign("");setDate("");setFlow("");setProgram(scope)}}>Reset</Button>
 <Button type="button" variant="outline" size="sm" disabled={busy} onClick={load}><RefreshCw/>{busy?"Loading…":"Refresh"}</Button>
 </div>
 {error&&<p role="alert">{error}</p>}
 {invalid&&reportView!=="Finance"&&<p role="alert">Choose an end date on or after the start date.</p>}
 {scope&&data&&!busy&&!invalid&&<>
 <section hidden={reportView!=="Sales"}>
 <div className="pm-heading"><h3>Bookings &amp; requests</h3><small>{date||"All travel dates"}</small></div>
 <div className="pm-grid">
 <div><span><MessageSquare/>Requests</span><strong>{t.enquiries}</strong><small>{t.interest} interested travellers</small></div>
 <div><span>Request conversion</span><div className="pm-rate"><strong>{t.enquiries?rate+"%":"—"}</strong><i aria-hidden style={{background:"conic-gradient(var(--primary) "+rate+"%,var(--border) 0)"}}/></div><small>{t.converted} of {t.enquiries} paid</small></div>
 <div><span><TicketCheck/>Paid bookings</span><strong>{t.bookings}</strong><small>{t.review} payments in review</small></div>
 <div><span><Users/>Booked travellers</span><strong>{t.pax}</strong><small>Paid bookings only</small></div>
 </div>
 {data.money&&<div className="pm-total"><span>Verified payments</span><strong>{t.values.size?amounts(t):"0"}</strong></div>}
 {!rows.length&&(date||campaign)&&<p role="status">No bookings or requests match these filters.</p>}
 </section><section hidden={reportView!=="Sources"}>
 <div className="pm-heading"><h3>Sources &amp; campaigns</h3><small>By submission date</small></div>
 <div className="pm-attribution">
 <div className="pm-columns"><span>Source / campaign</span><span>Requests</span><span>Paid bookings</span></div>
 {channels.map(({name,campaigns,counts})=><section key={name}>
 <div className="pm-channel"><strong>{name}</strong><strong>{counts.enquiries}</strong><strong>{counts.bookings}</strong></div>
 {[...campaigns].map(([label,items])=>{
 const stats=totals(items);
 return <div className="pm-campaign" key={label}><span>{label.replaceAll("_"," ")}</span><span>{stats.enquiries}</span><span>{stats.bookings}</span></div>
 })}
 </section>)}
 {!channels.length&&<p className="list-empty">No matching sources yet.</p>}
 </div>
 <p>Campaigns are included in the source totals. Untagged records stay unattributed when the source is unknown.</p>
 </section><section hidden={reportView!=="Sales"}>
 {groups.size>0&&<details className="pm-details"><summary>Breakdown by travel date</summary>
 {[...groups].sort((a,b)=>(b[1][0].day||"").localeCompare(a[1][0].day||"")).map(([key,items])=>{
 const r=items[0],g=totals(items);
 return <div key={key}><span>{r.day||"Date to agree"} · {names[r.flow]}{trips.length?" · "+r.slug:""}</span><span>{g.enquiries} requests · {g.bookings} paid · {g.pax} travellers{data.money&&g.values.size?" · "+amounts(g):""}</span></div>
 })}</details>}
 </section><section hidden={reportView!=="Traffic"}>
 <div className="pm-heading"><h3><Eye/>Website traffic</h3><small>All campaigns &amp; travel dates · {from||until?"Selected period":since?"Since "+since:"Awaiting first view"}</small></div>
 <div className="pm-visits">
 <div><small>Page views</small><strong>{views.toLocaleString("en-US")}</strong></div>
 <div><small>Requests per view</small><strong>{ratio(conversions.requests)}</strong><small>{conversions.requests} requests</small></div>
 <div><small>Paid bookings per view</small><strong>{ratio(conversions.paid)}</strong><small>{conversions.paid} paid bookings</small></div>
 </div>
 <div className="pm-sources"><h4>Traffic sources</h4>
 {[...sources].sort((a,b)=>b[1]-a[1]).map(([name,n])=><div key={name}><span>{name}</span><i><b style={{width:(100*n/views)+"%"}}/></i><strong>{n}</strong><small>{ratio(n)}</small></div>)}
 {!views&&<p>Sources appear after the first recorded view.</p>}
 <details><summary>How traffic and conversion are counted</summary><p>Each visible page load counts once, including repeat visits. Privacy signals and automated visits are excluded. Sources describe the current page visit. Direct / unknown includes missing referrers. Rates compare requests and paid bookings created since each page’s first counted view with its views, across all travel dates. Activity dates use the request or order creation date, including both endpoints. Source and campaign come from the submission page, not a visitor’s earlier visits.</p></details></div>
 <div className="pm-heading"><h3>Reading activity</h3><small>Optional · {from||until?"Selected period":"All time"}</small></div>
 <div className="pm-visits">
 <div><small>Opted-in visits</small><strong>{visits.views}</strong></div>
 <div><small>Avg. active time</small><strong>{visits.views?Math.round(visits.seconds/visits.views)+"s":"—"}</strong></div>
 <div><small>Scrolled at least 75%</small><strong>{visits.views?scroll+"%":"—"}</strong><progress aria-label="Share scrolling at least 75%" value={scroll} max={100}/></div>
 </div>
 </section></>}
 {!scope&&data&&!busy&&!flow&&!date&&!campaign&&<><p>All-time page views · Reading activity is opt-in.</p>
 <Measures items={[["Page views",views]]}/>{visits.views?<Measures items={[["Opted-in visits",visits.views],["Average active time",Math.round(visits.seconds/visits.views)+"s"],["Scrolled 75%",Math.round(100*visits.deep/visits.views)+"%"]]}/>:<p>No opted-in visits recorded yet.</p>}</>}
 {!scope&&data&&!busy&&(rows.length?<>
 <Measures items={[["Requests",t.enquiries],["Interested travellers",t.interest],["Requests paid",t.enquiries? t.converted+" / "+t.enquiries+" · "+Math.round(100*t.converted/t.enquiries)+"%":"—"],["Paid bookings",t.bookings],["Booked travellers",t.pax],["Payment reviews",t.review],...data.money?[["Verified payments",amounts(t)] as [string,string]]:[]]}/>
 <p>Website records · All time by travel date. Campaign uses the page where each request or booking was submitted. Interest includes converted requests. Payments exclude reviews and cancellations. Recognised revenue, costs and profit are unavailable.</p>
 <div className="la-results">{[...groups].map(([key,items])=>{
 const r=items[0],g=totals(items);
 return <button type="button" key={key} onClick={()=>{if(!scope)setProgram(r.slug);setFlow(r.flow);setDate(r.day)}}><span><strong>{scope?"Current program":r.slug.replaceAll("-"," ")||"Custom trip"}</strong><small>{names[r.flow]} · {r.day||"Date to agree"}</small></span><span>{g.enquiries} requests · {g.bookings} paid · {g.pax} travellers{data.money&&<small>{amounts(g)}</small>}</span></button>
 })}</div></>:<p className="list-empty">No website bookings or requests match these filters.</p>)}
 {(!scope||reportView==="Finance")&&data?.departures&&!busy&&(!invalid||!!scope)&&<Departures report={data.departures} inScope={inScope} date={date} canMark={!!data.canMarkCosts} reload={()=>void load()}/>}
 </div>}
 </div>
}
