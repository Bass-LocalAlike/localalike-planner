'use client';
import { askConfirm } from '@/components/ui/ask';
import {useEffect,useMemo,useState} from 'react';
import {Copy,Download,QrCode,RefreshCw} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {drawQr,qrSvg,type QrOptions} from '@/lib/links/qr';
import {renderQr,saveBlob,toPng} from '@/app/tools/links/qr-client';

type Link={url:string;createdAt:string;createdBy:string};
type Payable={id:string;payment:string;handling:string;travelDate:string;amount:number;tripSlug?:string};
const QR:QrOptions={ink:'black',paper:'white',logo:false,shape:'rounded'};
const bangkokToday=()=>new Date(Date.now()+7*3600_000).toISOString().slice(0,10);
/** The same rules the server uses (lib/website/pay-links.ts notPayable), so the section shows only when a link can work. A trip Sales put together ("private") can be paid on any day. */
export const canTakePayment=(o:Payable)=>['pending','failed','expired'].includes(o.payment)&&o.handling!=='cancelled'&&(o.tripSlug==='private'||!!o.travelDate&&o.travelDate>=bangkokToday())&&o.amount>0;
const post=async(body:object)=>{const r=await fetch('/api/website/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const reply=await r.json().catch(()=>({})) as {payLink?:Link;error?:string};if(!r.ok||!reply.payLink)throw new Error(reply.error||'Try again.');return reply.payLink;};

/**
 * The customer pays before signing in: the team shows this QR code or sends the link themselves (nothing is sent from
 * here). The link opens the booking on the website with a Pay button; after paying the customer is asked to sign in with
 * Google, which moves the booking into their account. The link stays the same until paid; "New link" closes the old one.
 */
export default function PaymentLink({order,canEdit}:{order:Payable;canEdit:boolean}){
 const [link,setLink]=useState<Link|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 useEffect(()=>{const controller=new AbortController();setLoading(true);
  fetch('/api/website/orders?order='+encodeURIComponent(order.id),{cache:'no-store',signal:controller.signal}).then(r=>r.json() as Promise<{payLink?:Link|null}>).then(reply=>{if(!controller.signal.aborted)setLink(reply.payLink||null);}).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();},[order.id]);
 const svg=useMemo(()=>link?qrSvg(drawQr(link.url,QR),null,240):'',[link]);
 async function make(fresh:boolean){
  if(fresh&&!await askConfirm('Make a new link? The QR code and link shown before will stop working.','Make new link'))return;
  setBusy(true);try{setLink(await post({action:'pay-link',id:order.id,fresh}));if(fresh)toast.success('New payment link ready');}
  catch(problem){toast.error('Payment link not made',{description:problem instanceof Error?problem.message:'Try again.'});}finally{setBusy(false);}
 }
 async function copy(){if(!link)return;try{await navigator.clipboard.writeText(link.url);toast.success('Payment link copied');}catch{toast.error('Copy did not work',{description:'Select the link and copy it.'});}}
 async function download(){if(!link)return;try{const result=await renderQr(link.url,QR,1024);saveBlob(await toPng(result.canvas),'payment-'+order.id+'.png');}catch{toast.error('QR image not saved');}}
 return <section className="wm-pay-link" aria-labelledby={'pay-'+order.id}>
  <h3 id={'pay-'+order.id}>Payment link</h3>
  {loading?<p className="wm-hint">Checking for a payment link…</p>:link?<div className="wm-pay-body">
   <div className="wm-pay-qr" role="img" aria-label="QR code of the payment link" dangerouslySetInnerHTML={{__html:svg}}/>
   <div className="wm-pay-text">
    <p className="wm-hint">Show this QR code to the customer, or copy the link and send it yourself. It shows the trip, the total, who prepared it and the company. Stripe's page closes after 35 minutes; pressing Pay on the link opens a new one, as often as needed.</p>
    <code className="wm-pay-url">{link.url}</code>
    <div className="wm-pay-actions"><Button size="sm" variant="outline" onClick={()=>void copy()}><Copy/> Copy link</Button><Button size="sm" variant="outline" onClick={()=>void download()}><Download/> Save QR</Button>{canEdit&&<Button size="sm" variant="ghost" disabled={busy} onClick={()=>void make(true)}><RefreshCw/> New link</Button>}</div>
    <p className="wm-hint">Made by {link.createdBy} · it works until the booking is paid.</p>
   </div>
  </div>:canEdit?<div className="wm-pay-empty"><p className="wm-hint">The customer opens the link and pays on Stripe without signing in first. The same link works until the booking is paid.</p><Button size="sm" disabled={busy} onClick={()=>void make(false)}><QrCode/> {busy?'Making…':'Make payment link'}</Button></div>
  :<p className="wm-hint">No payment link yet. Someone who can edit bookings can make one.</p>}
 </section>;
}
