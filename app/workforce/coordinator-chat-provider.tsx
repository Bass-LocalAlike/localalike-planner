'use client';
import {createContext,useContext,useMemo,useState,type ReactNode} from 'react';
import CoordinatorCommand from './coordinator-command';
import type {Assignment} from '@/lib/workforce/model';
const ChatContext=createContext<{available:boolean;commandSaving:boolean;commandLocked:boolean;setPageBusy:(busy:boolean)=>void;setCoordinatorEnabled:(enabled:boolean)=>void;openChat:()=>void}>({available:false,commandSaving:false,commandLocked:false,setPageBusy:()=>{},setCoordinatorEnabled:()=>{},openChat:()=>{}});
export const useCoordinatorChat=()=>useContext(ChatContext);
type ChatData={tasks:Array<{id:string;title:string;raw:string;assignment:Assignment}>;controlTaskId?:string;controls:{coordinator?:boolean};canEdit:boolean};
export default function CoordinatorChatProvider({children}:{children:ReactNode}){
 const [data,setData]=useState<ChatData|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[commandLocked,setCommandLocked]=useState(false),[pageBusy,setPageBusy]=useState(false),[openSignal,setOpenSignal]=useState(0),[commandSaving,setCommandSaving]=useState(false),[availability,setAvailability]=useState<boolean|undefined>(undefined);
 async function load(){setLoading(true);setError('');try{const response=await fetch('/api/workforce',{cache:'no-store'}),result=await response.json() as ChatData&{error?:string};if(!response.ok)throw Error(result.error||'Could not load Coordinator tasks.');setData(result);setAvailability(!!result.controls.coordinator);}catch(reason){setError(reason instanceof Error?reason.message:'Could not load Coordinator tasks.');}finally{setLoading(false);}}
 const value=useMemo(()=>({available:true,commandSaving,commandLocked,setPageBusy,setCoordinatorEnabled:setAvailability,openChat:()=>setOpenSignal(n=>n+1)}),[commandLocked,commandSaving]);
 return <ChatContext.Provider value={value}>{children}<CoordinatorCommand openSignal={openSignal} tasks={data?.tasks||[]} controlTaskId={data?.controlTaskId} canEdit={!!data?.canEdit&&!loading&&!error} enabled={availability} locked={pageBusy} onLock={setCommandLocked} onSaving={setCommandSaving} onRefresh={load} onOpen={()=>{if(!commandLocked)void load();}} loading={loading} loadError={error}/></ChatContext.Provider>;
}
