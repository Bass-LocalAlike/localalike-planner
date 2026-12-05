'use client';
import {useEffect,useState} from 'react';
import {Share2} from 'lucide-react';
import {collaborationRequest,type ShareContext,type ShareReference} from '@/lib/sharing/presentation';
import ShareDialog from './share-dialog';
import './sharing.css';
export default function ShareButton({records,label='Share'}:{records:ShareReference[];label?:string}){
 const [context,setContext]=useState<ShareContext|null>(null),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');const key=JSON.stringify(records);
 useEffect(()=>{const abort=new AbortController();setContext(null);if(records.length&&records.every(r=>r.id&&r.type))void collaborationRequest<ShareContext>('/api/sharing',{action:'describe',records},abort.signal).then(setContext).catch(()=>{});return()=>abort.abort();},[key]);
 if(!context)return null;
 return <><button type="button" className="universal-share-trigger" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{setContext(await collaborationRequest<ShareContext>('/api/sharing',{action:'describe',records}));setOpen(true);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><Share2 size={15}/>{busy?'Opening…':label}</button>{error&&<span className="share-inline-error" role="alert">{error}</span>}{open&&<ShareDialog context={context} onClose={()=>setOpen(false)}/>}</>;
}
