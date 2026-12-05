import {redirect} from 'next/navigation';
import GuestClient from '../guest-client';
export default async function ShareTokenPage({params}:{params:Promise<{token:string}>}){const {token}=await params;if(/^[a-f0-9]{64}$/.test(token))redirect('/share#token='+encodeURIComponent(token));return <GuestClient invalidLink/>;}
