"use client";
import {useState,useRef,useEffect} from "react";
import {ChevronUp,ChevronDown} from "@/components/ui/chevron";
import {Plus,Trash2} from "lucide-react";
import {parseProgram,type ScheduleLine} from "@/lib/website/trip-program";
import {programHTML,formattedText} from "@/lib/website/program-html";
import {Button} from "@/components/ui/button";

const frame='<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/site-assets/site.css"><style>body{margin:0;padding:0;overflow-wrap:anywhere}section.panel{margin:0 0 8px;border-radius:0}a{pointer-events:none}</style></head><body><article class="trip-main"></article></body></html>';
function Guest({value}:{value:string}){
 const ref=useRef<HTMLIFrameElement>(null);
 function paint(){
  const root=ref.current?.contentDocument?.querySelector("article");
  if(!root)return;
  const firstPaint=!root.childElementCount;
  const folds=Array.from(root.querySelectorAll("details"),d=>d.open);
  root.innerHTML=value.trim()?programHTML(text=>formattedText(text,(_,label)=>"<a>"+label+"</a>"),value):"<p>Add your first activity to preview the trip.</p>";
  if(firstPaint){const timeline=root.querySelector(".timeline")?.closest("section");if(timeline)root.ownerDocument.defaultView?.scrollTo(0,timeline.offsetTop)}
  root.querySelectorAll("details").forEach((d,i)=>{if(i<folds.length)d.open=folds[i]});
 }
 useEffect(paint,[value]);
 return <div className="it-guest"><strong>Guest preview</strong><iframe ref={ref} title="Guest preview" sandbox="allow-same-origin" srcDoc={frame} onLoad={paint}/></div>
}

export default function ItineraryEditor({initial,edit,onChange}:{initial:string;edit:boolean;onChange?:(s:string)=>void}){
 const [local,set]=useState(initial),[raw,showRaw]=useState(false);
 const value=onChange?initial:local;
 const lines=value.split("\n"),marks:ScheduleLine[]=[];
 parseProgram(value,m=>marks.push(m));
 const stops=marks.filter(m=>m.kind==="stop");
 function update(s:string){if(edit){set(s);onChange?.(s)}}
 function end(m:ScheduleLine){return marks[marks.indexOf(m)+1]?.line??lines.length}
 function replace(start:number,until:number,part:string[]){
  update([...lines.slice(0,start),...part,...lines.slice(until)].join("\n"))
 }
 function add(day=false){
  const last=marks.filter(m=>m.kind!=="section").at(-1);
  const at=last?end(last):lines.length;
  const heading=day?"**Day "+(marks.filter(m=>m.kind==="day").length+1)+"**":"09:00 New activity";
  const extra=last?[]:["**Itinerary**",""];
  if(day&&last&&!marks.some(m=>m.kind==="day")){
   const next=lines.slice();next.splice(at,0,"","**Day 2**","");next.splice(stops[0].line,0,"**Day 1**","");update(next.join("\n"));return
  }
  replace(at,at,["",...extra,heading,""]);
 }
 function move(a:ScheduleLine,b:ScheduleLine){
  replace(a.line,end(b),[...lines.slice(b.line,end(b)),...lines.slice(a.line,b.line)])
 }
 return <div className="it-work">
 {!onChange&&<textarea hidden readOnly name="description" value={value}/>}
 <div className="it-source">
 <div className="it-bar"><strong>Itinerary</strong><Button type="button" variant="outline" size="sm" onClick={()=>showRaw(!raw)}>{raw?"Timeline":"Edit full text"}</Button></div>
 {raw||!stops.length?<label>Program details<textarea aria-label="Program details" rows={11} readOnly={!edit} value={value} onChange={e=>update(e.target.value)}/></label>:
 <div className="it-list">{marks.map((m,index)=>{
 if(m.kind==="section")return null;
 if(m.kind==="day")return <input key={m.line} aria-label="Day heading" readOnly={!edit} defaultValue={lines[m.line].replaceAll("**","").replace(/^#+\s*/,"").trim()} onBlur={e=>{const name=e.target.value.trim();if(!/^(Day|วันที่)\s*\d+/i.test(name))e.target.value=e.target.defaultValue;else if(name!==e.target.defaultValue)replace(m.line,m.line+1,["**"+name+"**"])}}/>;
 const prev=marks[index-1],next=marks[index+1],at=m.line;
 const first=lines[at].trim(),match=/^(?:\*\*)?(\d{1,2}[.:]\d[\dQ](?:\s*[-–]\s*\d{1,2}[.:]\d[\dQ])?)(?:\*\*)?\s*(?:[—–|:-]\s*)?/i.exec(first);
 const name=first.slice(match?.[0].length||0).replace(/^\*\*|\*\*$/g,"");
 const details=lines.slice(at+1,end(m)).join("\n");
 const [start="",finish=""]=m.time?.split("–")||[];
 function header(from:string,to:string,title:string){
  const clock=from+(from&&to?"–"+to:"");
  replace(at,at+1,["**"+[clock,title].filter(Boolean).join(" ")+"**"])
 }
 return <details key={at} className="it-row"><summary><b>{m.time||"Any time"}</b> {name||"Activity"}</summary>
 <div className="it-fields">
 <label>Start<input type="time" value={start} readOnly={!edit} onChange={e=>header(e.target.value,finish,name)}/></label>
 <label>End<input type={finish==="24:00"?"text":"time"} value={finish} placeholder="Optional" disabled={!start} readOnly={!edit} onChange={e=>header(start,e.target.value,name)}/></label>
 </div>
 <label>Activity<input readOnly={!edit} value={name} onChange={e=>header(start,finish,e.target.value)}/></label>
 <label>Details<textarea rows={3} readOnly={!edit} value={details} onChange={e=>replace(at+1,end(m),e.target.value.split("\n"))}/></label>
 {edit&&<div className="it-actions"><Button type="button" variant="outline" size="sm" aria-label="Move activity up" disabled={prev?.kind!=="stop"} onClick={()=>move(prev,m)}><ChevronUp/></Button><Button type="button" variant="outline" size="sm" aria-label="Move activity down" disabled={next?.kind!=="stop"} onClick={()=>move(m,next)}><ChevronDown/></Button>
 <Button type="button" variant="ghost" size="sm" onClick={()=>{if(confirm("Remove this activity and its details?"))replace(at,end(m),[])}}><Trash2/>Remove</Button></div>}
 </details>
 })}</div>}
 {edit&&!raw&&<div className="it-actions"><Button type="button" variant="outline" onClick={()=>add()}><Plus/>Add activity</Button><Button type="button" variant="ghost" disabled={!stops.length} onClick={()=>add(true)}>Add day</Button></div>}
 </div><Guest value={value}/>
 </div>
}
