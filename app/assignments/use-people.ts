'use client';
import {useCallback,useMemo} from 'react';
import type {RequestContext} from '@/lib/assignments/request-context';
/** Display names from the people the server already shared with this page; otherwise a readable email prefix. */
export function usePeople(context:RequestContext|null){
 const map=useMemo(()=>{const m=new Map<string,string>();for(const group of [context?.directOwners,context?.owners])for(const people of Object.values(group||{}))for(const p of people||[])if(p.name&&p.name!==p.email)m.set(p.email.toLowerCase(),p.name);return m;},[context]);
 return useCallback((email:string)=>{const e=(email||'').trim().toLowerCase();if(!e)return '';return map.get(e)||e.split('@')[0].replace(/[._-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());},[map]);
}
