'use client';
import {useEffect,useState} from 'react';
import {directDestination,type Destination} from '@/lib/studio/destinations';
/** Load saved destination settings only while a content preview is open. */
export default function PostingMode({content,enabled}:{content:string;enabled:boolean}){
 const [mode,setMode]=useState('');
 useEffect(()=>{if(!enabled)return;const abort=new AbortController();fetch('/api/studio/destinations?content='+encodeURIComponent(content),{signal:abort.signal}).then(async response=>{if(!response.ok)throw Error();const body=await response.json() as {versions:Destination[]};const modes=new Set(body.versions.map(d=>directDestination(d)?'Auto-publish':'Manual posting'));setMode(modes.size>1?'Auto + manual':modes.values().next().value||'Manual posting');}).catch(()=>{if(!abort.signal.aborted)setMode('Posting mode unavailable');});return()=>abort.abort();},[content,enabled]);
 return <small className="studio-posting-mode">{mode||'Loading posting mode…'}</small>;
}
