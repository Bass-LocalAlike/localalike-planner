'use client';
import {usePathname} from 'next/navigation';
import {createContext,useContext,useMemo,useState,type ReactNode} from 'react';
import CoordinatorCommand from './coordinator-command';
import type {Assignment} from '@/lib/workforce/model';
const ChatContext=createContext<{commandLocked:boolean;setPageBusy:(busy:boolean)=>void}>({commandLocked:false,setPageBusy:()=>{}});
export const useCoordinatorChat=()=>useContext(ChatContext);
type ChatData={tasks:Array<{id:string;title:string;raw:string;assignment:Assignment}>;controlTaskId?:string;controls:{coordinator?:boolean};canEdit:boolean};
export default function CoordinatorChatProvider({children}:{children:ReactNode}){
 const pathname=usePathname();
 const [data,setData]=useState<ChatData|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[commandLocked,setCommandLocked]=useState(false),[pageBusy,setPageBusy]=useState(false);
 async function load(){setLoading(true);setError('');try{const response=await fetch('/api/workforce',{cache:'no-store'}),result=await response.json() as ChatData&{error?:string};if(!response.ok)throw Error(result.error||'Could not load Coordinator tasks.');setData(result);}catch(reason){setError(reason instanceof Error?reason.message:'Could not load Coordinator tasks.');}finally{setLoading(false);}}
 const value=useMemo(()=>({commandLocked,setPageBusy}),[commandLocked]);
 return <ChatContext.Provider value={value}>{children}<CoordinatorCommand suppressed={pathname==='/ai-workforce'||pathname==='/workforce'} tasks={data?.tasks||[]} controlTaskId={data?.controlTaskId} canEdit={!!data?.canEdit&&!loading&&!error} enabled={!!data?.controls.coordinator} locked={pageBusy} onLock={setCommandLocked} onRefresh={load} onOpen={()=>{if(!commandLocked)void load();}} loading={loading} loadError={error}/></ChatContext.Provider>;
}
