'use client';
import {useEffect,useState} from 'react';
import JourneyBoard from './journey-board';
import WebsiteBookings from '../website/website-bookings';
import WebsiteRequests from '../pipeline/website-requests';
import '../website/website.css';
import './journey-board.css';
import './sales-desk.css';

/** New trips & requests, Bookings and Proposals & quotations are one page with three tabs. Each tab keeps its own menu item and address. */
export const DESK_TABS=[['Sales Pipeline','New trips & requests'],['Bookings','Bookings'],['Proposals & Quotations','Proposals & quotations']] as const;
export type DeskPage=typeof DESK_TABS[number][0];
export const isDeskPage=(page:string):page is DeskPage=>DESK_TABS.some(([id])=>id===page);
const PATH_TAB:Record<string,DeskPage>={'/pipeline':'Sales Pipeline','/bookings':'Bookings','/quotations':'Proposals & Quotations'};
const orderOf=()=>typeof window==='undefined'?'':new URLSearchParams(location.search).get('order')||'';

export default function SalesDesk({page,canView,onNavigate,onTourOperation}:{page:DeskPage;canView:(page:string)=>boolean;onNavigate:(page:DeskPage,search?:string)=>void;onTourOperation?:()=>void}){
 const [order,setOrder]=useState(orderOf);
 // Back and forward keep the open booking in step with the address.
 useEffect(()=>{const sync=()=>setOrder(orderOf());window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync);},[]);
 /** A row's link opens its tab here, and a booking opens in a popup over the list: no page change. */
 function open(href:string){
  const next=new URL(href,location.origin),tab=PATH_TAB[next.pathname];
  if(!tab){window.location.assign(href);return;}
  const id=next.searchParams.get('order')||'';
  onNavigate(tab,id?'?order='+encodeURIComponent(id):'');setOrder(id);
 }
 return <section className="website-manager sales-desk">
  <div className="wm-tabs sales-desk-tabs" role="tablist" aria-label="Customers and trips">{DESK_TABS.filter(([id])=>canView(id)).map(([id,label])=><button key={id} role="tab" aria-selected={page===id} className={page===id?'active':''} onClick={()=>{if(page!==id){setOrder('');onNavigate(id);}}}>{label}</button>)}</div>
  {page==='Sales Pipeline'&&<JourneyBoard key="requests" stage="requests" onOpen={open}/>}
  {page==='Bookings'&&<>
   <JourneyBoard key="bookings" stage="bookings" onOpen={open}/>
   {onTourOperation&&<p className="wm-hint sales-desk-next">Paid trips are prepared in <button type="button" className="sales-desk-link" onClick={onTourOperation}>Tour Operation</button>.</p>}
   <WebsiteBookings sales popupOnly order={order||undefined} onClose={()=>setOrder('')}/>
  </>}
  {page==='Proposals & Quotations'&&<WebsiteRequests key="quotes" expanded refresh={()=>{}}/>}
 </section>;
}
