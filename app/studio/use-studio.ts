'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {Dataset,Source} from '@/lib/studio/model';
export type StudioData=Dataset&{currentUser?:{email:string;name?:string};assigneeNames?:string[];permissions:Partial<Record<Source,{view:boolean;edit:boolean}>>};
export function useStudio(){
 const [data,setData]=useState<StudioData|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const inFlight=useRef<Promise<void>|null>(null);
 const refresh=useCallback(async function refreshRecords(force=true):Promise<void>{
  if(inFlight.current){await inFlight.current;if(force)return refreshRecords(false);return;}
  const request=(async()=>{
   setLoading(true);setError('');
   try{const response=await fetch('/api/studio',{cache:'no-store'}),result=await response.json() as StudioData&{error?:string};if(!response.ok)throw new Error(result.error||'Could not refresh Studio');setData(result);}
   catch(reason){setError(reason instanceof Error?reason.message:'Studio is unavailable');}
   finally{setLoading(false);}
  })();
  inFlight.current=request;
  try{await request;}finally{if(inFlight.current===request)inFlight.current=null;}
 },[]);
 useEffect(()=>{void refresh();const sync=()=>{if(document.visibilityState==='visible')void refresh(false);};const timer=window.setInterval(sync,60000);window.addEventListener('focus',sync);return()=>{clearInterval(timer);window.removeEventListener('focus',sync);};},[refresh]);
 return {data,loading,error,refresh};
}
