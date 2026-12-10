'use client';
import {useEffect,useState} from 'react';
import {Share2} from 'lucide-react';
import {collaborationRequest,type ShareContext,type ShareReference} from '@/lib/sharing/presentation';
import {captureShareView} from './view-context';
import type {SharedViewSettings} from '@/lib/sharing/view-settings.mjs';
import ShareDialog from './share-dialog';
import './sharing.css';
export default function ShareButton({records,label='Share'}:{records:ShareReference[];label?:string}){
 const [view,setView]=useState<SharedViewSettings>();
 const [context,setContext]=useState<ShareContext|null>(null),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');const key=JSON.stringify(records);
 useEffect(()=>{const abort=new AbortController();setContext(null);if(records.length&&records.every(r=>r.id&&r.type))void collaborationRequest<ShareContext>('/api/sharing',{action:'describe',records:records.slice(0,1)},abort.signal).then(setContext).catch(()=>{});return()=>abort.abort();},[key]);
 if(!context)return null;
 return <><button type="button" className="universal-share-trigger" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{const captured=captureShareView();setView(captured.view);const scope=captured.view.tab==='KPIs'&&records.every(r=>r.type.startsWith('marketing.Project'))&&captured.records?captured.records:records;if(!scope.length)throw Error('There are no records in the current view to share.');if(scope.length>30)throw Error('Narrow the current filters to 30 records or fewer before sharing.');setContext(await collaborationRequest<ShareContext>('/api/sharing',{action:'describe',records:scope}));setOpen(true);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><Share2 size={15}/>{busy?'Opening…':label}</button>{error&&<span className="share-inline-error" role="alert">{error}</span>}{open&&<ShareDialog viewSettings={view} context={context} onClose={()=>setOpen(false)}/>}</>;
}
