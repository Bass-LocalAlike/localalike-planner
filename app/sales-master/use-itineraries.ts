'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {MasterTable} from '@/lib/sales-master/model';

type Workspace='salesItinerary'|'operationsItinerary';
/** Itinerary requests from D1, in the table shape the board already reads. */
export function useItineraries(workspace:Workspace){
 const [tables,setTables]=useState<Record<string,MasterTable>>({}),[loading,setLoading]=useState(true),[error,setError]=useState(''),[editable,setEditable]=useState(false),[count,setCount]=useState(0);
 const active=useRef<AbortController|null>(null);
 const refresh=useCallback(async()=>{
  active.current?.abort();const abort=new AbortController();active.current=abort;setLoading(true);
  try{
   const r=await fetch('/api/itineraries?module='+workspace,{cache:'no-store',signal:AbortSignal.any([abort.signal,AbortSignal.timeout(45000)])});
   const b=await r.json().catch(()=>({})) as {tables?:Record<string,MasterTable>;canEdit?:boolean;count?:number;error?:string};
   if(!r.ok||!b.tables)throw new Error(b.error||'Itineraries could not be loaded.');
   if(abort.signal.aborted)return;
   setTables(b.tables);setEditable(!!b.canEdit);setCount(b.count||0);setError('');
  }catch(e){if(!abort.signal.aborted)setError(e instanceof Error&&e.name!=='TimeoutError'?e.message:'The request timed out. Please retry.');}
  finally{if(active.current===abort){active.current=null;setLoading(false);}}
 },[workspace]);
 useEffect(()=>{void refresh();return()=>active.current?.abort();},[refresh]);
 return {tables,loading,error,editable,count,refresh};
}

export async function itineraryWrite(workspace:Workspace,payload:Record<string,unknown>){
 const r=await fetch('/api/itineraries?module='+workspace,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(45000)});
 const b=await r.json().catch(()=>({})) as Record<string,unknown>&{error?:string};
 if(!r.ok)throw new Error(b.error||'Not saved. Try again.');
 return b;
}
