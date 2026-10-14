'use client';
import {useCallback,useEffect,useState} from 'react';
import type {Dataset,Source} from '@/lib/studio/model';
export type StudioData=Dataset&{permissions:Partial<Record<Source,{view:boolean;edit:boolean}>>};
export function useStudio(){const [data,setData]=useState<StudioData|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');const refresh=useCallback(async()=>{setLoading(true);setError('');try{const response=await fetch('/api/studio',{cache:'no-store'}),result=await response.json() as StudioData&{error?:string};if(!response.ok)throw new Error(result.error||'Could not refresh Studio');setData(result);}catch(reason){setError(reason instanceof Error?reason.message:'Studio is unavailable');}finally{setLoading(false);}},[]);useEffect(()=>{void refresh();},[refresh]);return {data,loading,error,refresh};}
