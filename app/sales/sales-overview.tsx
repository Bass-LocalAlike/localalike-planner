'use client';
import {useEffect,useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import CommerceWorkspace from '../commerce/commerce-workspace';
import type {Journey} from '@/lib/website/journey-model';
import '../website/website.css';
import './sales-desk.css';

const money=(amount:number)=>(amount/100).toLocaleString('en-US',{maximumFractionDigits:0});

/** Sales at a glance: what waits on the team in each tab, this month's trip payments, then product sales. Read once on opening; Reload reads again. */
export default function SalesOverview({canView,onOpen}:{canView:(page:string)=>boolean;onOpen:(page:string)=>void}){
 const [data,setData]=useState<Journey|null>(null),[error,setError]=useState(''),[turn,setTurn]=useState(0);
 const trips=canView('Sales Pipeline')||canView('Bookings');
 useEffect(()=>{if(!trips)return;let live=true;fetch('/api/sales/journey',{cache:'no-store'}).then(async r=>{if(!r.ok)throw new Error(r.status===403?'You need Sales and Website bookings access to see trips.':'Trips could not be loaded.');return r.json() as Promise<Journey>;}).then(j=>{if(live){setData(j);setError('');}}).catch(e=>{if(live)setError(e instanceof Error?e.message:'Try again.');});return()=>{live=false;};},[turn,trips]);
 const open=(data?.rows||[]).filter(r=>!r.done);
 const tiles:[string,number|string,string][]=data?[
  ['New requests to take',open.filter(r=>!r.orderId&&(r.action==='take-request'||r.action==='take-order')).length,'Sales Pipeline'],
  ['Requests in progress',open.filter(r=>!r.orderId).length,'Sales Pipeline'],
  ['Bookings with a next step',open.filter(r=>!!r.orderId).length,'Bookings'],
  ['Travelling in 7 days',data.insight.startingSoon,'Operation'],
  ['Paid this month','THB '+money(data.insight.paidThisMonth),'Sales Payments'],
  ['Travellers paid this month',data.insight.travellersThisMonth,'Bookings'],
 ]:[];
 return <section className="website-manager sales-overview">
  {trips&&<>
   <div className="wm-bar"><h2 className="sales-overview-title">Trips</h2><div className="wm-bar-actions"><Button variant="outline" size="sm" onClick={()=>setTurn(t=>t+1)}><RefreshCw/> Reload</Button></div></div>
   {error&&<p className="wm-notice" role="alert">{error}</p>}
   {!data&&!error&&<div className="wm-empty" role="status">Loading trips…</div>}
   {data&&<ul className="sales-overview-tiles">{tiles.map(([label,value,page])=>{const body=<><span>{label}</span><strong>{value}</strong></>;return <li key={label}>{canView(page)?<button type="button" onClick={()=>onOpen(page)}>{body}</button>:<div>{body}</div>}</li>;})}</ul>}
  </>}
  <h2 className="sales-overview-title">Products</h2>
  <CommerceWorkspace page="Product Overview"/>
 </section>;
}
