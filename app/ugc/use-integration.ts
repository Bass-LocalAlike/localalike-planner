'use client';
import {useEffect,useState,useCallback} from 'react';
import type {IntegrationIndex} from '@/lib/ugc/integration';
type State={data:IntegrationIndex|null;error:string;flight:Promise<void>|null;listeners:Set<()=>void>};
const state:State={data:null,error:'',flight:null,listeners:new Set()};
const emit=()=>state.listeners.forEach(f=>f());
async function load(){if(state.flight)return state.flight;state.flight=(async()=>{try{const r=await fetch('/api/ugc/links?mode=integration',{cache:'no-store'});const b=await r.json() as {data?:IntegrationIndex;error?:string};if(!r.ok||!b.data)throw Error(b.error||'Creator connections could not load.');state.data=b.data;state.error='';}catch(e){state.error=e instanceof Error?e.message:'Creator connections could not load.';}finally{state.flight=null;emit();}})();return state.flight;}
export function useIntegration(enabled=true){const [,render]=useState(0);useEffect(()=>{if(!enabled)return;const listener=()=>render(n=>n+1);state.listeners.add(listener);if(!state.data)void load();return()=>{state.listeners.delete(listener);};},[enabled]);return {data:state.data,error:state.error,refresh:useCallback(load,[])};}

if(typeof window!=='undefined'){window.addEventListener('la-save-complete',event=>{const job=(event as CustomEvent<{url?:string;payload?:{sheet?:string}}>).detail;if((['Planner','Project'].includes(job.payload?.sheet||'')||['/api/ugc/relationships','/api/ugc/generation'].includes(job.url||''))&&state.listeners.size)void load();});window.addEventListener('la-ugc-saved',()=>{if(state.listeners.size)void load();});}
