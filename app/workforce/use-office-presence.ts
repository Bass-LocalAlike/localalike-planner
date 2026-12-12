'use client';
import {OFFICE_PRESENCE_REFRESH_MS} from '@/lib/browser-read-budget';
import {useEffect,useRef,useState} from 'react';
import {OFFICE_ENTRY,PRESENCE_TTL,type OfficePerson} from '@/lib/workforce/presence';
export function useOfficePresence(active:boolean){
 const position=useRef({...OFFICE_ENTRY}),session=useRef(''),[people,setPeople]=useState<OfficePerson[]>([]),[available,setAvailable]=useState<boolean|null>(null);
 useEffect(()=>{if(!active)return;if(!session.current)session.current=crypto.randomUUID();let stopped=false,inflight=false,lastSuccess=0;const abort=new AbortController();
  async function heartbeat(){if(stopped||document.hidden||inflight)return;inflight=true;try{const response=await fetch('/api/workforce/presence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'heartbeat',session:session.current,position:position.current}),signal:AbortSignal.any([abort.signal,AbortSignal.timeout(10000)]),cache:'no-store'});if(!response.ok)throw Error();const result=await response.json() as {people:OfficePerson[];observedAt:number};if(!stopped){lastSuccess=Date.now();setAvailable(true);const offset=Date.now()-result.observedAt;setPeople(result.people.map(p=>({...p,joinedAt:p.joinedAt+offset,seenAt:p.seenAt+offset})));}}catch{if(!stopped){setAvailable(false);if(Date.now()-lastSuccess>PRESENCE_TTL)setPeople(previous=>previous.filter(p=>p.self));}}finally{inflight=false;}}
  function leave(){void fetch('/api/workforce/presence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'leave',session:session.current}),keepalive:true}).catch(()=>{});}
  function visibility(){if(document.hidden){leave();setPeople([]);}else void heartbeat();}
  document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',leave);void heartbeat();const timer=setInterval(()=>{setPeople(previous=>previous.filter(p=>p.self||Date.now()-p.seenAt<PRESENCE_TTL));void heartbeat();},OFFICE_PRESENCE_REFRESH_MS);
  return()=>{stopped=true;abort.abort();clearInterval(timer);leave();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',leave);};
 },[active]);
 return {people:active?people:[],available,position};
}
