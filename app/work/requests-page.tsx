'use client';
import {useEffect,useState} from 'react';
import StudioPage from '@/app/studio/studio-page';
import RequestWorkspace from '@/app/assignments/request-workspace';
// Requests I sent opens on the shared Studio list. Links that open one request, a tab (incoming, drafts…)
// or a new request keep using the full request workspace, so nothing it offers is lost.
export const classicRequestLink=(search:string)=>{const p=new URLSearchParams(search);return ['request','view','compose'].some(k=>p.has(k));};
export default function RequestsPage({actorEmail}:{actorEmail:string}){
 const [classic,setClassic]=useState<boolean|null>(null);
 useEffect(()=>{const sync=()=>setClassic(classicRequestLink(location.search));sync();window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync);},[]);
 if(classic===null)return null;
 return classic?<RequestWorkspace actorEmail={actorEmail}/>:<StudioPage workScope="requests"/>;
}
