'use client';
import {useEffect,useState} from 'react';
import {SalesNav} from './workspace-nav';
import {Plus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import JourneyBoard from './journey-board';
import WebsiteBookings from '../website/website-bookings';
import WebsiteRequests from '../pipeline/website-requests';
import RecordBooking from './record-booking';
import '../website/website.css';
import './journey-board.css';
import './sales-desk.css';

/** New trips & requests, Bookings and Proposals & quotations are one page with three tabs. Each tab keeps its own menu item and address. */
export const DESK_TABS=[['Sales Pipeline','New trips & requests'],['Bookings','Bookings'],['Proposals & Quotations','Proposals & quotations']] as const;
export type DeskPage=typeof DESK_TABS[number][0];
export const isDeskPage=(page:string):page is DeskPage=>DESK_TABS.some(([id])=>id===page);
const PATH_TAB:Record<string,DeskPage>={'/pipeline':'Sales Pipeline','/bookings':'Bookings','/quotations':'Proposals & Quotations'};
/** The booking to open: ?order=, or ?booking= when it names a website booking (older links used ?booking=). */
const orderOf=()=>{if(typeof window==='undefined')return '';const q=new URLSearchParams(location.search),booking=q.get('booking')||'';return q.get('order')||(/^LA-\d{6}-[0-9A-F]{8}$/.test(booking)?booking:'');};

export default function SalesDesk({account,page,canView,onNavigate,onTourOperation}:{account:string;page:DeskPage;canView:(page:string)=>boolean;onNavigate:(page:DeskPage,search?:string)=>void;onTourOperation?:()=>void}){
 const [order,setOrder]=useState(orderOf),[recording,setRecording]=useState(false),[turn,setTurn]=useState(0);
 /** A recorded booking opens on the Bookings tab, ready for its payment QR; the list reads again so it shows there. */
 function recorded(id:string){setRecording(false);setTurn(t=>t+1);onNavigate('Bookings','?order='+encodeURIComponent(id));setOrder(id);}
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
  <div className="sales-desk-head"><SalesNav page={page} account={account} allowed={canView} navigate={id=>{if(isDeskPage(id)){setOrder('');onNavigate(id)}}}/>
   <div className="sales-heading"><h2>{page==="Bookings"?"Bookings":page==="Sales Pipeline"?"Requests":"Quotations"}</h2>
   {page!=='Proposals & Quotations'&&canView('Bookings')&&<Button size="sm" onClick={()=>setRecording(true)}><Plus/> Record a booking</Button>}</div></div>
  {recording&&<RecordBooking onClose={()=>setRecording(false)} onRecorded={recorded}/>}
  {page!=='Proposals & Quotations'&&<JourneyBoard account={account} key={account+turn} stage={page==='Bookings'?'bookings':'requests'} onOpen={open}/>}
  {page==='Bookings'&&<>

   {onTourOperation&&<p className="wm-hint sales-desk-next">Paid trips are prepared in <button type="button" className="sales-desk-link" onClick={onTourOperation}>Tour Operation</button>.</p>}
   <WebsiteBookings sales popupOnly order={order||undefined} onClose={()=>setOrder('')}/>
  </>}
  {page==='Proposals & Quotations'&&<WebsiteRequests key="quotes" expanded refresh={()=>{}}/>}
 </section>;
}
