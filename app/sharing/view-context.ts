'use client';
import {useEffect,useRef} from 'react';
import {normalizeSharedView,type SharedViewSettings} from '@/lib/sharing/view-settings.mjs';
import type {ShareReference} from '@/lib/sharing/presentation';
export type ShareViewCapture={view:Partial<SharedViewSettings>;records?:ShareReference[];priorities?:Record<string,number>};
export function useShareView(settings:Partial<SharedViewSettings>,records?:ShareReference[],enabled=true,priority=0){
 const current=useRef({settings,records,enabled,priority});current.current={settings,records,enabled,priority};
 useEffect(()=>{const capture=(event:Event)=>{const value=current.current;if(!value.enabled)return;const detail=(event as CustomEvent<ShareViewCapture>).detail;const priorities=detail.priorities??={};for(const [key,setting]of Object.entries(value.settings)){if(setting!==undefined&&value.priority>=(priorities[key]??-1)){Object.assign(detail.view,{[key]:setting});priorities[key]=value.priority;}}if(value.records&&value.priority>=(priorities.records??-1)){detail.records=value.records;priorities.records=value.priority;}};window.addEventListener('la-share-view',capture);return()=>window.removeEventListener('la-share-view',capture);},[]);
}
export function captureShareView(){const detail:ShareViewCapture={view:{}};window.dispatchEvent(new CustomEvent('la-share-view',{detail}));return {records:detail.records,view:normalizeSharedView(detail.view)};}
