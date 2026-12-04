'use client';
import {hasStudioSaves,queueSubscribe,studioQueueOverlay,type SaveJob} from '@/lib/save-queue';
import {useCallback,useEffect,useState} from 'react';
import type {Dataset,Source} from '@/lib/studio/model';
export type StudioData=Dataset&{workFeed?:import('@/lib/work/model').WorkFeed;categoryPermissions?:Partial<Record<import('@/lib/studio/model').Category,{view:boolean;edit:boolean}>>;overview?:import('@/lib/studio/workspace-overview').WorkspaceOverview;currentUser?:{email:string;name?:string};assigneeNames?:string[];team?:Array<{name:string;email:string}>;permissions:Partial<Record<Source,{view:boolean;edit:boolean}>>};
type State={data:StudioData|null;loading:boolean;error:string;updated:number;flight:Promise<void>|null;listeners:Set<()=>void>};
// Only in-memory, scoped to the current authenticated browser document. No records persisted to disk.
const stores=new Map<string,State>();
function stateFor(url:string){let state=stores.get(url);if(!state){state={data:null,loading:false,error:'',updated:0,flight:null,listeners:new Set()};stores.set(url,state);}return state;}
const emit=(state:State)=>state.listeners.forEach(fn=>fn());
export async function loadStudio(url='/api/studio',force=false):Promise<StudioData|null>{
 const state=stateFor(url);
 if(state.flight){await state.flight;if(force)return loadStudio(url,true);return state.data;}
 if(!force&&state.data&&Date.now()-state.updated<60000)return state.data;
 const startedAt=Date.now();const run=(async()=>{state.loading=true;state.error='';emit(state);try{
  let result:StudioData|undefined;
  for(let attempt=0;attempt<2;attempt++){try{const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(45000)});const body=await response.json() as StudioData&{error?:string};if(!response.ok){if(response.status===401||response.status===403){state.data=null;throw new Error(response.status===401?'Your session ended. Please sign in again.':'Your account cannot access these records.');}throw new Error(body.error||'The sheet could not be refreshed.');}result=body;break;}catch(reason){if(attempt||String(reason).includes('session ended')||String(reason).includes('cannot access'))throw reason;}}
  if(!result)throw new Error('The sheet did not respond.');state.data=result;state.updated=startedAt;
 }catch(reason){state.error=reason instanceof Error?reason.message:'The sheet is temporarily unavailable. Try again.';}finally{state.loading=false;emit(state);}})();
 state.flight=run;try{await run;}finally{state.flight=null;}return state.data;
}
export function useStudio(url='/api/studio',enabled=true){
 const state=stateFor(url),[,render]=useState(0);
 useEffect(()=>{if(!enabled)return;const listener=()=>render(n=>n+1);state.listeners.add(listener);void loadStudio(url);const sync=()=>{if(document.visibilityState==='visible')void loadStudio(url);};const timer=window.setInterval(sync,60000);window.addEventListener('focus',sync);return()=>{state.listeners.delete(listener);clearInterval(timer);window.removeEventListener('focus',sync);};},[url,state,enabled]);
 useEffect(()=>queueSubscribe(()=>render(n=>n+1)),[]);
 const refresh=useCallback(async()=>{if(hasStudioSaves())return;await loadStudio(url,true);},[url]);
 return {data:state.data?studioQueueOverlay(state.data as StudioData & {tables:Record<string,any>},state.updated):null,loading:state.loading||!state.data&&!state.error,error:state.error,refresh};
}

// Apply confirmed responses immediately to every cached calendar/scope before refreshing in the background.
if(typeof window!=='undefined')window.addEventListener('la-save-complete',event=>{
 const job=(event as CustomEvent<SaveJob>).detail;if(!job.url.startsWith('/api/studio'))return;
 for(const [url,state]of stores){if(!state.data)continue;state.updated=0;emit(state);if(state.listeners.size)void loadStudio(url,true);}
});
