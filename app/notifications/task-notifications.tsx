'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {TaskNotice} from '@/lib/workforce/notices';
export function useTaskNotices(email:string,enabled:boolean,open:boolean){
 const [notices,setNotices]=useState<TaskNotice[]>([]),[seen,setSeen]=useState<string[]>([]),[error,setError]=useState(''),[owner,setOwner]=useState('');
 const refreshRef=useRef<()=>void>(()=>{}),key='la-task-notices-seen:'+email.trim().toLowerCase();
 const refresh=useCallback(()=>refreshRef.current(),[]);
 useEffect(()=>{
  setNotices([]);setError('');setOwner('');let active=true,request:AbortController|null=null;
  try{const saved=JSON.parse(localStorage.getItem(key)||'[]');setSeen(Array.isArray(saved)?saved.filter(v=>typeof v==='string'):[]);}catch{setSeen([]);}
  async function load(){if(!active||!enabled||!email||request)return;const controller=new AbortController();request=controller;
   try{const response=await fetch('/api/task-notifications',{cache:'no-store',signal:controller.signal}),data=await response.json() as {notices?:TaskNotice[];error?:string};if(!active||controller.signal.aborted)return;if(!response.ok){if(response.status===401||response.status===403){setNotices([]);setOwner('');}throw Error(data.error||'Task updates unavailable');}setOwner(email);setNotices(data.notices||[]);setError('');}
   catch{if(active&&!controller.signal.aborted)setError('Task updates could not be refreshed.');}finally{if(request===controller)request=null;}}
  const visible=()=>{if(!document.hidden)void load();};refreshRef.current=()=>void load();
  if(enabled&&email){void load();window.addEventListener('focus',visible);window.addEventListener('la-task-notices-change',visible);}
  const timer=window.setInterval(visible,5*60*1000);
  return()=>{active=false;request?.abort();window.clearInterval(timer);window.removeEventListener('focus',visible);window.removeEventListener('la-task-notices-change',visible);refreshRef.current=()=>{};};
 },[email,enabled,key]);
 useEffect(()=>{if(open)refresh();},[open,refresh]);
 useEffect(()=>{if(!open||!enabled||owner!==email)return;const ids=notices.map(n=>n.id);setSeen(ids);try{localStorage.setItem(key,JSON.stringify(ids));}catch{}},[open,enabled,notices,key,owner,email]);
 return {notices:enabled&&owner===email?notices:[],unread:enabled&&owner===email?notices.filter(n=>!seen.includes(n.id)).length:0,error:enabled?error:'',refresh};
}
