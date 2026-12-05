import type {Metadata} from 'next';
import GuestClient from './guest-client';
export const metadata:Metadata={title:'Shared with you · Local Alike',description:'A secure Local Alike collaboration space.',robots:{index:false,follow:false},referrer:'no-referrer'};
export default function SharePage(){return <GuestClient/>;}
