'use client';
import {useSyncExternalStore} from 'react';
const subscribe=(notify:()=>void)=>{window.addEventListener('popstate',notify);return()=>window.removeEventListener('popstate',notify);};
const snapshot=()=>window.location.search;
const serverSnapshot=()=>'';
export function useBookingContext(){const query=useSyncExternalStore(subscribe,snapshot,serverSnapshot),params=new URLSearchParams(query);return {bookingId:params.get('booking')||'',create:params.get('create')==='1'};}
