"use client";
import { askConfirm } from "@/components/ui/ask";
import {useState} from "react";
import {ChevronUp,ChevronDown} from "@/components/ui/chevron";
import {Plus,Trash2,Pencil} from "lucide-react";
import {parseProgram,type ScheduleLine} from "@/lib/website/trip-program";
import {stopHTML,formattedText} from "@/lib/website/program-html";
import {Button} from "@/components/ui/button";

const format = (text:string) => formattedText(text,(_,label)=>label);

export default function ItineraryEditor({initial,edit,onChange}:{initial:string;edit:boolean;onChange?:(s:string)=>void}){
 const [local,set]=useState(initial),[raw,showRaw]=useState(false);
 const value=onChange?initial:local;
 const lines=value.split("\n"),marks:ScheduleLine[]=[];
 const entries=parseProgram(value,m=>marks.push(m))?.days.flatMap(day=>day.stops)??[];
 const [active,select]=useState<number|null>(null);
 const stops=marks.filter(m=>m.kind==="stop");
 function update(s:string){if(edit){set(s);onChange?.(s)}}
 function end(m:ScheduleLine){return marks[marks.indexOf(m)+1]?.line??lines.length}
 function replace(start:number,until:number,part:string[]){
  update([...lines.slice(0,start),...part,...lines.slice(until)].join("\n"))
 }
 function add(day=false){
  select(day?null:stops.length);
  requestAnimationFrame(()=>document.querySelector(".pm-body .it-list > :last-child")?.scrollIntoView({block:"nearest"}));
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
  select(null);
  replace(a.line,end(b),[...lines.slice(b.line,end(b)),...lines.slice(a.line,b.line)])
 }
 return <div className="it-work">
 {!onChange&&<textarea hidden readOnly name="description" value={value}/>}
 <div className="it-source">
 <div className="it-bar"><strong>Itinerary</strong> {edit&&!raw&&<div className="it-actions"><Button type="button" variant="default" onClick={()=>add()}><Plus/>Add activity</Button><Button type="button" variant="outline" disabled={!stops.length} onClick={()=>add(true)}>Add day</Button></div>}<Button type="button" variant="outline" size="sm" onClick={()=>{select(null);showRaw(!raw)}}>{raw?"Timeline":"Edit full text"}</Button></div>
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
 const pos=stops.indexOf(m);
 const stop=entries[pos]??{time:m.time||"",title:name,text:[details]};
 if(!edit||active!==pos)return <button type="button" key={at} className="it-stop" disabled={!edit}
   aria-label={(edit?"Edit ":"")+stop.time+" "+stop.title} onClick={()=>select(pos)}>
   <span className="it-content" dangerouslySetInnerHTML={{__html:stopHTML(format,stop)}}/>
   {edit&&<Pencil size={16} aria-hidden/>}
 </button>;
 return <div key={at} className="it-row">
 <div className="it-fields">
 <label>Start<input type="time" value={start} readOnly={!edit} onChange={e=>header(e.target.value,finish,name)}/></label>
 <label>End<input type={finish==="24:00"?"text":"time"} value={finish} placeholder="Optional" disabled={!start} readOnly={!edit} onChange={e=>header(start,e.target.value,name)}/></label>
 </div>
 <label>Activity<textarea rows={1} readOnly={!edit} value={name} onChange={e=>header(start,finish,e.target.value.replace(/[\r\n]/g," "))}/></label>
 <label>Details<textarea rows={1} readOnly={!edit} value={details} onChange={e=>replace(at+1,end(m),e.target.value.split("\n"))}/></label>
 {edit&&<div className="it-actions"><Button type="button" variant="outline" size="sm" aria-label="Move activity up" disabled={prev?.kind!=="stop"} onClick={()=>move(prev,m)}><ChevronUp/></Button><Button type="button" variant="outline" size="sm" aria-label="Move activity down" disabled={next?.kind!=="stop"} onClick={()=>move(m,next)}><ChevronDown/></Button>
 <Button type="button" variant="ghost" size="sm" onClick={async()=>{if(await askConfirm("Remove this activity and its details?","Remove",true)){select(null);replace(at,end(m),[])}}}><Trash2/>Remove</Button><Button type="button" size="sm" className="ml-auto" onClick={()=>select(null)}>Done</Button></div>}
 </div>
 })}</div>}

 </div>
 </div>
}
