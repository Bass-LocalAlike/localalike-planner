'use client';
import { askConfirm, askText } from '@/components/ui/ask';
import {useCallback,useEffect,useState} from 'react';
import {Download,RefreshCw,Users,X} from 'lucide-react';
import type {Affiliate,AffiliateSettings,Payout} from '@/lib/promotions/affiliates';

// Affiliates tab on the Promotions page. Marketing approves applications and sets each affiliate's commission. Commission
// is earned once the customer has travelled. Payout lists are prepared here; a person makes the transfers and marks them paid.
type Totals={clicks:number;bookings:number;pending:number;earned:number;paid:number};
type Row=Affiliate&{totals:Totals|null};
type Payable={sub:string;name:string;code:string;bookings:number;total:number;ready:boolean};
type Data={affiliates:Row[];settings:AffiliateSettings;payable:Payable[];payouts:Payout[];canEdit:boolean;contacts?:boolean};
const baht=(satang:number)=>'฿'+(satang/100).toLocaleString('en-US',{maximumFractionDigits:2});
const pct=(bp:number)=>(bp/100).toLocaleString('en-US',{maximumFractionDigits:2})+'%';
const day=(ms:number)=>ms?new Date(ms).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'';
const STATUS:Record<string,string>={applied:'Waiting for review',approved:'Approved',declined:'Declined',suspended:'Paused'};
async function api<T>(init?:RequestInit){const r=await fetch('/api/promotions/affiliates',{cache:'no-store',...init,headers:{'content-type':'application/json',...(init?.headers||{})}});const body=await r.json().catch(()=>({})) as {error?:string};if(!r.ok)throw new Error(body.error||'Affiliates are unavailable.');return body as T;}

export default function AffiliatesPanel(){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[toast,setToast]=useState(''),[busy,setBusy]=useState(false);
 const [form,setForm]=useState({rate:'',days:'',minimum:''});
 const load=useCallback(async()=>{try{const d=await api<Data>();setData(d);setForm({rate:String(d.settings.rate/100),days:String(d.settings.days),minimum:String(d.settings.minimum/100)});setError('');}catch(e){setError(e instanceof Error?e.message:'Affiliates are unavailable.');}},[]);
 useEffect(()=>{void load();},[load]);
 const post=async(body:Record<string,unknown>,done:string)=>{setBusy(true);try{await api({method:'POST',body:JSON.stringify(body)});setToast(done);await load();}catch(e){setError(e instanceof Error?e.message:'Could not update.');}finally{setBusy(false);}};
 const approve=async(a:Row)=>{const value=await askText({title:a.name,label:'Commission, in % of what the customer pays',value:String((a.rate||data!.settings.rate)/100),action:a.status==='approved'?'Save':'Approve',range:[0,50]});if(value===null)return;const n=Number(value);if(!(n>=0&&n<=50)){setError('The commission must be between 0% and 50%.');return;}void post({action:'approve',sub:a.sub,rate:Math.round(n*100)},`${a.name} approved at ${n}%.`);};
 const decline=async(a:Row)=>{const note=await askText({title:`Decline ${a.name}?`,label:'Reason shown to them (optional)',action:'Decline'});if(note===null)return;void post({action:'decline',sub:a.sub,note},`${a.name} declined.`);};
 const suspend=async(a:Row)=>{if(!await askConfirm(`Pause ${a.name}'s link? New clicks stop counting; commission already earned is still paid.`,'Pause link'))return;void post({action:'suspend',sub:a.sub},`${a.name} paused.`);};
 const paid=async(p:Payout)=>{const reference=await askText({title:`You've made the transfers for ${p.id} (${baht(p.total)})`,label:'Transfer reference or a note',action:'Mark paid',required:true});if(!reference)return;void post({action:'paid',id:p.id,reference},`${p.id} marked paid.`);};
 if(!data)return error?<p className="cm-error" role="alert">{error}<button type="button" onClick={()=>void load()}><RefreshCw size={14}/>Try again</button></p>:<div className="cm-skeleton"><span/><span/><span/></div>;
 const waiting=data.affiliates.filter(a=>a.status==='applied'),others=data.affiliates.filter(a=>a.status!=='applied');
 const due=data.payable.filter(p=>p.ready);
 return <div className="pr-aff">
  <div className="cm-bar"><p className="cm-muted">Affiliates earn commission on what the customer pays, once the trip has taken place. Cancelled bookings and an affiliate&apos;s own bookings never earn. Payment details are arranged with each affiliate directly; nothing here moves money.{data.contacts===false&&' Email and phone are shown to people who can edit this page.'}</p></div>
  {error&&<p className="cm-error" role="alert">{error}<button type="button" aria-label="Dismiss" onClick={()=>setError('')}><X size={14}/></button></p>}
  {toast&&<p className="cm-notice-bar" role="status">{toast}<button type="button" aria-label="Dismiss" onClick={()=>setToast('')}><X size={14}/></button></p>}
  <form className="pr-aff-settings" onSubmit={e=>{e.preventDefault();void post({action:'settings',settings:{rate:Math.round(Number(form.rate)*100),days:Number(form.days),minimum:Math.round(Number(form.minimum)*100)}},'Affiliate settings saved.');}}>
   <div className="cm-grid cm-grid-4">
    <label>Standard commission (%)<input type="number" min="0" max="50" step="0.1" value={form.rate} disabled={!data.canEdit} onChange={e=>setForm({...form,rate:e.target.value})}/></label>
    <label>A click counts for (days)<input type="number" min="1" max="90" value={form.days} disabled={!data.canEdit} onChange={e=>setForm({...form,days:e.target.value})}/></label>
    <label>Minimum payout (฿)<input type="number" min="0" step="1" value={form.minimum} disabled={!data.canEdit} onChange={e=>setForm({...form,minimum:e.target.value})}/></label>
    {data.canEdit&&<button type="submit" className="cm-tool pr-aff-save" disabled={busy}>Save settings</button>}
   </div>
  </form>
  {waiting.length>0&&<div className="pr-waiting"><strong>Applications waiting for review</strong>{waiting.map(a=><div key={a.sub} className="pr-waiting-row"><span><b>{a.name}</b>{a.email?' · '+a.email:''}{a.phone?' · '+a.phone:''} · <a href={/^https?:\/\//.test(a.channel)?a.channel:undefined} target="_blank" rel="noopener noreferrer">{a.channel}</a>{a.audience&&<small className="pr-aff-note">{a.audience}</small>}<small className="pr-aff-note">Applied {day(a.applied)}</small></span><span className="cm-gap"/>{data.canEdit&&<><button type="button" className="cm-tool" disabled={busy} onClick={()=>decline(a)}>Decline</button><button type="button" className="cm-primary" disabled={busy} onClick={()=>approve(a)}>Approve</button></>}</div>)}</div>}
  <h3 className="pr-h">Affiliates <small>{others.length}</small></h3>
  {others.length?<div className="cm-list-wrap"><table className="cm-table pr-table"><thead><tr><th>Affiliate</th><th>Code</th><th>Commission</th><th>Clicks (30 days)</th><th>Bookings</th><th>Waiting</th><th>Earned</th><th>Paid</th><th>Status</th><th/></tr></thead><tbody>{others.map(a=><tr key={a.sub}><td><b>{a.name}</b>{a.email&&<small>{a.email}</small>}</td><td><code>{a.code}</code></td><td>{pct(a.rate)}</td><td>{a.totals?.clicks??0}</td><td>{a.totals?.bookings??0}</td><td>{baht(a.totals?.pending||0)}</td><td>{baht(a.totals?.earned||0)}</td><td>{baht(a.totals?.paid||0)}</td><td><span className="cm-chip pr-approval" data-state={a.status==='approved'?'approved':a.status==='declined'?'declined':'requested'}>{STATUS[a.status]}</span>{a.decidedBy&&<small>by {a.decidedBy}</small>}</td><td className="pr-actions">{data.canEdit&&(a.status==='approved'?<><button type="button" className="cm-tool" disabled={busy} onClick={()=>approve(a)}>Change commission</button><button type="button" className="cm-tool" disabled={busy} onClick={()=>suspend(a)}>Pause</button></>:<button type="button" className="cm-tool" disabled={busy} onClick={()=>approve(a)}>{a.status==='suspended'?'Restore':'Approve'}</button>)}</td></tr>)}</tbody></table></div>
  :<div className="cm-empty"><Users size={22}/><strong>No affiliates yet</strong><p>People apply from Affiliate in their website account menu. Applications appear here for review.</p></div>}
  <h3 className="pr-h">Payouts <small>minimum {baht(data.settings.minimum)}</small></h3>
  <div className="pr-waiting-row pr-aff-due">{data.payable.length?<span>{data.payable.map(p=>`${p.name||p.code}: ${baht(p.total)} from ${p.bookings} booking${p.bookings===1?'':'s'}${p.ready?'':' (below minimum)'}`).join(' · ')}</span>:<span className="cm-muted">No earned commission waiting to be paid.</span>}<span className="cm-gap"/>{data.canEdit&&<button type="button" className="cm-primary" disabled={busy||!due.length} onClick={async()=>{if(await askConfirm(`Prepare a payout list for ${due.length} affiliate${due.length===1?'':'s'}, ${baht(due.reduce((n,p)=>n+p.total,0))} in total? Nothing is transferred; you make the transfers.`,'Prepare list'))void post({action:'prepare'},'Payout list prepared.');}}>Prepare payout list</button>}</div>
  {data.payouts.length>0&&<div className="cm-list-wrap"><table className="cm-table pr-table"><thead><tr><th>List</th><th>Prepared</th><th>Bookings</th><th>Total</th><th>Status</th><th/></tr></thead><tbody>{data.payouts.map(p=><tr key={p.id}><td><code>{p.id}</code></td><td>{day(p.created)}<small>by {p.by}</small></td><td>{p.lines}</td><td>{baht(p.total)}</td><td><span className="cm-chip pr-approval" data-state={p.state==='paid'?'approved':'requested'}>{p.state==='paid'?'Paid':'To transfer'}</span>{p.state==='paid'&&<small>{day(p.paidAt)} by {p.paidBy} · {p.reference}</small>}</td><td className="pr-actions"><a className="cm-tool" href={`/api/promotions/affiliates?payout=${encodeURIComponent(p.id)}`}><Download size={14}/>CSV</a>{data.canEdit&&p.state!=='paid'&&<button type="button" className="cm-tool" disabled={busy} onClick={()=>paid(p)}>Mark paid</button>}</td></tr>)}</tbody></table></div>}
 </div>;
}
