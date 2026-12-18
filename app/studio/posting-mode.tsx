'use client';
import {useEffect,useState} from 'react';
import {directDestination,type Destination} from '@/lib/studio/destinations';
import type {PublishingStatus} from '@/lib/studio/publishing/model';
import {scheduleStatus} from './schedule-status';

type Receipt={platform:string;pageId:string;status:PublishingStatus;scheduledAt?:number;publishedAt?:string};
export default function PostingMode({content,enabled}:{content:string;enabled:boolean}){
 const [mode,setMode]=useState('');
 useEffect(()=>{
  if(!enabled)return;
  const abort=new AbortController();
  fetch('/api/studio/destinations?schedule=1&content='+encodeURIComponent(content),{signal:abort.signal}).then(async response=>{
   if(!response.ok)throw Error();
   const body=await response.json() as {versions:Destination[];jobs:Receipt[]};
   setMode(body.versions.map(d=>{
    const j=body.jobs.find(item=>item.pageId===d.pageId&&item.platform===d.channel.toLowerCase());
    return d.channel+' · '+(j?scheduleStatus(j.status,j.scheduledAt,j.publishedAt):d.liveUrl||d.manualPosted?'Posted':d.plannedAt?'Planned · '+new Date(d.plannedAt).toLocaleString('en-GB',{timeZone:'Asia/Bangkok'}):directDestination(d)?'Not scheduled':'Manual');
   }).join(' / ')||'Manual posting');
  }).catch(()=>{if(!abort.signal.aborted)setMode('Schedule unavailable');});
  return()=>abort.abort();
 },[content,enabled]);
 return <small className="studio-posting-mode">{mode||'Checking schedule…'}</small>;
}
