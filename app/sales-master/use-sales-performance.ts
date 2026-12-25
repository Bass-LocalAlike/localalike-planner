'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {MasterTable} from '@/lib/sales-master/model';

/** Sales Performance from the website's D1 records, in the table shape the report already reads. */
export function useSalesPerformance(){
 const [tables,setTables]=useState<Record<string,MasterTable>>({}),[loading,setLoading]=useState(true),[error,setError]=useState(''),[editable,setEditable]=useState(false),[canManage,setCanManage]=useState(false),[updatedAt,setUpdatedAt]=useState<number|null>(null),[targetCount,setTargetCount]=useState(0);
 const active=useRef<AbortController|null>(null);
 const refresh=useCallback(async()=>{
  active.current?.abort();const abort=new AbortController();active.current=abort;setLoading(true);
  try{
   const r=await fetch('/api/sales-performance',{cache:'no-store',signal:AbortSignal.any([abort.signal,AbortSignal.timeout(45000)])});
   const b=await r.json().catch(()=>({})) as {tables?:Record<string,MasterTable>;canEdit?:boolean;canManage?:boolean;targetCount?:number;error?:string};
   if(!r.ok||!b.tables)throw new Error(b.error||'Sales Performance could not be loaded.');
   if(abort.signal.aborted)return;
   setTables(b.tables);setEditable(!!b.canEdit);setCanManage(!!b.canManage);setTargetCount(b.targetCount||0);setError('');setUpdatedAt(Date.now());
  }catch(e){if(!abort.signal.aborted)setError(e instanceof Error&&e.name!=='TimeoutError'?e.message:'The request timed out. Please retry.');}
  finally{if(active.current===abort){active.current=null;setLoading(false);}}
 },[]);
 useEffect(()=>{void refresh();const focus=()=>{if(!active.current)void refresh();};window.addEventListener('sales-performance-updated',focus);return()=>{active.current?.abort();window.removeEventListener('sales-performance-updated',focus);};},[refresh]);
 return {storageProvider:'d1',tables,loading,error,editable,canManage,updatedAt,targetCount,refresh};
}

export async function performanceWrite(payload:Record<string,unknown>){
 const r=await fetch('/api/sales-performance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(45000)});
 const b=await r.json().catch(()=>({})) as {error?:string;found?:number;added?:number;skipped?:number};
 if(!r.ok)throw new Error(b.error||'Not saved. Try again.');
 return b;
}
