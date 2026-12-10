'use client';
import {useEffect,useRef} from 'react';
import {normalizeSharedView,type SharedViewSettings} from '@/lib/sharing/view-settings.mjs';
import type {ShareReference} from '@/lib/sharing/presentation';
export type ShareViewCapture={view:Partial<SharedViewSettings>;records?:ShareReference[]};
export function useShareView(settings:Partial<SharedViewSettings>,records?:ShareReference[],enabled=true){
 const current=useRef({settings,records,enabled});current.current={settings,records,enabled};
 useEffect(()=>{const capture=(event:Event)=>{const value=current.current;if(!value.enabled)return;const detail=(event as CustomEvent<ShareViewCapture>).detail;Object.assign(detail.view,value.settings);if(value.records)detail.records=value.records;};window.addEventListener('la-share-view',capture);return()=>window.removeEventListener('la-share-view',capture);},[]);
}
export function captureShareView(){const detail:ShareViewCapture={view:{}};window.dispatchEvent(new CustomEvent('la-share-view',{detail}));return {...detail,view:normalizeSharedView(detail.view)};}
