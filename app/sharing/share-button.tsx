'use client';
import {useEffect,useState} from 'react';
import {Share2} from 'lucide-react';
import {collaborationRequest,type ShareContext,type ShareReference} from '@/lib/sharing/presentation';
import {captureShareView} from './view-context';
import type {SharedViewSettings} from '@/lib/sharing/view-settings.mjs';
import {describeBatches} from './batches';
import ShareDialog from './share-dialog';
import './sharing.css';
export default function ShareButton({records,label='Share'}:{records:ShareReference[];label?:string}){
 const [view,setView]=useState<SharedViewSettings>(),[checking,setChecking]=useState(true),[probeError,setProbeError]=useState(''),[retry,setRetry]=useState(0);
 const [context,setContext]=useState<ShareContext|null>(null),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState('');const key=JSON.stringify(records);
 useEffect(()=>{const abort=new AbortController();setContext(null);setProbeError('');setChecking(true);if(records.length&&records.every(r=>r.id&&r.type))void collaborationRequest<ShareContext>('/api/sharing',{action:'describe',records:records.slice(0,1)},abort.signal).then(value=>{if(!abort.signal.aborted)setContext(value);}).catch(e=>{if(!abort.signal.aborted&&![403,404].includes(e.status))setProbeError(e.message);}).finally(()=>{if(!abort.signal.aborted)setChecking(false);});else setChecking(false);return()=>abort.abort();},[key,retry]);
 if(!context)return checking?<button type="button" className="universal-share-trigger" disabled><Share2 size={15}/>Checking sharing…</button>:probeError?<><button type="button" className="universal-share-trigger" onClick={()=>setRetry(v=>v+1)}><Share2 size={15}/>Retry Share</button><span className="share-inline-error" role="alert">{probeError}</span></>:null;
 return <><button type="button" className="universal-share-trigger" disabled={busy} onClick={async()=>{setBusy(true);setError('');setProgress('');try{const captured=captureShareView();const project=records.length===1&&records[0].type.startsWith('marketing.Project')?records[0]:null;setView(project?{...captured.view,popup:captured.view.popup||project,project:captured.view.project||project.id,tab:captured.view.tab||'Details'}:captured.view);const scope=records.every(r=>r.type.startsWith('marketing.Project'))&&captured.records?Array.from(new Map([...records,...captured.records].map(r=>[r.type+':'+r.id,r])).values()):records;if(captured.view.tab==='KPIs'&&captured.records&&!captured.records.length||!scope.length)throw Error('There are no records in the current view to share.');setContext(await describeBatches(scope,(done,total)=>setProgress(`Checking ${done} / ${total}…`)));setOpen(true);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><Share2 size={15}/>{busy?(progress||'Opening…'):label}</button>{error&&<span className="share-inline-error" role="alert">{error}</span>}{open&&<ShareDialog viewSettings={view} context={context} onClose={()=>setOpen(false)}/>}</>;
}
