'use client';
import {useEffect,useState} from 'react';
import type {RequestContext} from '@/lib/assignments/request-context';
import NewRequestDialog,{type ComposeStart} from './new-request-dialog';
import {loadWorkspace} from './request-api';

/** Event every "Assign work" control fires: the request popup opens over the page you are on. */
export const ASSIGN_WORK_EVENT='la-assign-work';
export function openAssignWork(start:ComposeStart={}){window.dispatchEvent(new CustomEvent<ComposeStart>(ASSIGN_WORK_EVENT,{detail:start}));}
/** The popup's starting point from an /assign-work?compose=1&sourceSystem=…&sourceKind=…&sourceId=… link. */
export function startFromSearch(search:string):ComposeStart{
 const p=new URLSearchParams(search),sys=p.get('sourceSystem'),kind=p.get('sourceKind'),id=p.get('sourceId'),title=p.get('title');
 return {...(sys&&kind&&id?{source:{system:sys,kind,id}}:{}),...(title?{title:title.slice(0,200)}:{})};
}

/** One shared Assign work popup, mounted once by the app shell. */
export default function AssignWorkPopup({actorEmail}:{actorEmail:string}){
 const [start,setStart]=useState<ComposeStart|null>(null),[context,setContext]=useState<RequestContext|null>(null),[toast,setToast]=useState('');
 useEffect(()=>{const open=(e:Event)=>{setToast('');setStart((e as CustomEvent<ComposeStart>).detail||{});};window.addEventListener(ASSIGN_WORK_EVENT,open);return()=>window.removeEventListener(ASSIGN_WORK_EVENT,open);},[]);
 // Routing (department heads, who can receive) is read when the popup opens, so it is never stale.
 useEffect(()=>{if(!start)return;const controller=new AbortController();setContext(null);void loadWorkspace(controller.signal).then(w=>{if(!controller.signal.aborted)setContext(w.context);}).catch(()=>{});return()=>controller.abort();},[start]);
 useEffect(()=>{if(!toast)return;const t=window.setTimeout(()=>setToast(''),5000);return()=>window.clearTimeout(t);},[toast]);
 return <>
  {start&&actorEmail&&<NewRequestDialog actorEmail={actorEmail.trim().toLowerCase()} context={context} start={start} onClose={()=>setStart(null)} onSaved={(_id,sent)=>{setStart(null);setToast(sent?'Request sent. Track it in My Work.':'Draft saved. Only you can see it.');window.dispatchEvent(new Event('la-work-change'));}}/>}
  {toast&&<p className="assign-work-toast" role="status">{toast}</p>}
 </>;
}
