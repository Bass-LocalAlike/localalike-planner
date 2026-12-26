"use client";
import {useEffect,useState,type ReactNode} from 'react';
import {toast} from 'sonner';
import {startSaveQueue,queueSubscribe,queueSnapshot,type SaveJob} from '@/lib/save-queue';
export default function SaveQueueProvider({email,children}:{email:string;children:ReactNode}){
 const [error,setError]=useState('');
 useEffect(()=>{try{startSaveQueue(email);}catch(e){setError(e instanceof Error?e.message:'Background saves are unavailable. Keep unsaved forms open.');}
  const seen=new Set(queueSnapshot().filter(j=>j.state==='failed').map(j=>j.id));const unsubscribe=queueSubscribe(()=>{for(const job of queueSnapshot())if(job.state==='failed'&&!seen.has(job.id)){seen.add(job.id);toast.error('A save needs attention',{description:job.label,action:{label:'Notifications',onClick:()=>window.dispatchEvent(new Event('la-open-notifications'))}});}});
  const accepted=()=>toast.message('Saving in background',{id:'background-save',description:'You can continue. Check Notifications for the result.'});
  const saved=(event:Event)=>{const job=(event as CustomEvent<SaveJob>).detail;
   // A cancelled project or content also cancels its open tasks in the same save: say how many, or which follow-up checks are still pending.
   const warning=typeof job.result?.cancelWarning==='string'?job.result.cancelWarning:'',cancelled=Array.isArray(job.result?.cancelledTaskIds)?job.result.cancelledTaskIds.length:0;
   if(warning){toast.warning('Cancelled, but some follow-up checks are still running',{id:'background-save',description:warning,duration:15000});return;}
   toast.success('Saved',{id:'background-save',description:cancelled?job.label+' · '+cancelled+' open task'+(cancelled===1?' was':'s were')+' cancelled too':job.label});};
  window.addEventListener('la-save-accepted',accepted);window.addEventListener('la-save-complete',saved);return()=>{unsubscribe();window.removeEventListener('la-save-accepted',accepted);window.removeEventListener('la-save-complete',saved);};
 },[email]);return <>{error&&<p role="alert" className="save-queue-error">{error}</p>}{children}</>;
}
