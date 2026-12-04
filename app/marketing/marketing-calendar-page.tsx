"use client";
import { useCallback,useEffect,useMemo,useState } from "react";
import {CalendarDays, RefreshCw} from "lucide-react";
import {ChevronLeft, ChevronRight} from "@/components/ui/chevron";
import { Button } from "@/components/ui/button";

type EventItem={date:string;title:string;id:string;sheet:string;row:number;type:string};
const typeLabels:Record<string,string>={"publish":"Content","task-deadline":"Task","exhibition":"Exhibition","project-deadline":"Project"};
function iso(date:Date){const year=date.getFullYear(),month=String(date.getMonth()+1).padStart(2,"0"),day=String(date.getDate()).padStart(2,"0");return `${year}-${month}-${day}`}
function monthRange(anchor:Date){const first=new Date(anchor.getFullYear(),anchor.getMonth(),1,12),start=new Date(first);start.setDate(first.getDate()-first.getDay());const end=new Date(start);end.setDate(start.getDate()+41);return {start,end}}

export default function MarketingCalendarPage(){
 const [anchor,setAnchor]=useState(()=>new Date()),[items,setItems]=useState<EventItem[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[types,setTypes]=useState<string[]>([]);
 const range=useMemo(()=>monthRange(anchor),[anchor]);
 const load=useCallback(async()=>{setLoading(true);setError("");try{const params=new URLSearchParams({module:"calendar",start:iso(range.start),end:iso(range.end)}),response=await fetch("/api/marketing-operations?"+params,{cache:"no-store"}),result=await response.json() as {error?:string;items?:EventItem[]};if(!response.ok)throw new Error(result.error||"Couldn’t load calendar");setItems(result.items||[])}catch(reason){setError(reason instanceof Error?reason.message:"Calendar is unavailable")}finally{setLoading(false)}},[range.end,range.start]);
 // Loading on month changes is the synchronization this effect owns.
 // eslint-disable-next-line react-hooks/set-state-in-effect
 useEffect(()=>{void load()},[load]);
 const days=Array.from({length:42},(_,index)=>{const value=new Date(range.start);value.setDate(value.getDate()+index);return value});
 const visible=types.length?items.filter(item=>types.includes(item.type)):items;
 const toggle=(type:string)=>setTypes(current=>current.includes(type)?current.filter(value=>value!==type):[...current,type]);
 return <section className="marketing-calendar-page"><div className="module-page-head"><div><span className="eyebrow">Unified source calendar</span><h2>Marketing Calendar</h2><p>Publication dates, task deadlines, project deadlines, and exhibitions—without duplicating source records.</p></div><div><Button variant="outline" onClick={()=>setAnchor(new Date())}>Today</Button><Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw className={loading?"spin":""}/>Refresh</Button></div></div>
  <section className="panel calendar-controls"><div><Button variant="ghost" size="icon" onClick={()=>setAnchor(new Date(anchor.getFullYear(),anchor.getMonth()-1,1))}><ChevronLeft/></Button><strong>{anchor.toLocaleDateString("en-US",{month:"long",year:"numeric"})}</strong><Button variant="ghost" size="icon" onClick={()=>setAnchor(new Date(anchor.getFullYear(),anchor.getMonth()+1,1))}><ChevronRight/></Button></div><div>{Object.entries(typeLabels).map(([type,label])=><button key={type} className={!types.length||types.includes(type)?"active":""} onClick={()=>toggle(type)}><i className={type}/>{label}</button>)}</div></section>
  {error?<section className="panel module-error"><CalendarDays/><div><strong>Calendar source unavailable</strong><p>{error}</p></div></section>:<section className="panel marketing-calendar-grid"><header>{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day=><span key={day}>{day}</span>)}</header><div>{days.map(day=>{const date=iso(day),events=visible.filter(item=>item.date===date),outside=day.getMonth()!==anchor.getMonth();return <article key={date} className={outside?"outside":""}><time>{day.getDate()}</time>{loading?<i className="calendar-loading"/>:events.slice(0,4).map(item=><button key={item.sheet+":"+item.id+":"+item.type} title={item.title}><i className={item.type}/><span>{item.title}</span><small>{item.sheet} · {item.id||"row "+item.row}</small></button>)}{events.length>4&&<em>+{events.length-4} more</em>}</article>})}</div></section>}
 </section>;
}
