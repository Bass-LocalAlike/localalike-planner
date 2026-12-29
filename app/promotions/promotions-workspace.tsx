'use client';
import { askText } from '@/components/ui/ask';
import {DateInput} from '@/components/ui/date-input';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {DialogTitle,DialogDescription} from '@/components/ui/dialog';
import RecordPopup,{RecordPopupHeader} from '@/app/studio/record-popup';
import {Plus,RefreshCw,Tags,X} from 'lucide-react';
import {BRANDS} from '@/lib/commerce/model';
import {MISSION_TRIGGERS,POINTS_PER_BAHT_SPENT,TRAVEL_TYPES,needsApproval,type Promotion,type PromotionKind} from '@/lib/promotions/model';
import CommerceWorkspace from '@/app/commerce/commerce-workspace';
import ProgramOffers from './program-offers';
import AffiliatesPanel from './affiliates-panel';
import '@/app/commerce/commerce.css';
import './promotions.css';

// One Promotions page for Marketing: coupons, the points program, referrals, missions and bundles, with Sales' product
// deals (promotional prices, tour bundles, product sets) in the last tab. Discounts come out of Local Alike's margin.
type Tab='all'|PromotionKind|'affiliates'|'deals'|'programs';
const TABS:[Tab,string][]=[['all','All'],['programs','Program promotions'],['coupon','Coupons'],['points','Points'],['referral','Referrals'],['mission','Missions'],['bundle','Bundles'],['affiliates','Affiliates'],['deals','Product deals']];
const KIND_LABEL:Record<PromotionKind,string>={coupon:'Coupon',points:'Points program',referral:'Referral program',mission:'Mission',bundle:'Bundle'};
const TRAVEL_LABEL:Record<string,string>={standard:'Standard trips',join:'Join tours',private:'Private tours'};
const TRIGGER_LABEL:Record<string,string>={signup:'Signs in for the first time',profile:'Completes their profile','first-trip':'Takes their first trip',trip:'Takes a trip',review:'Reviews a trip',invite:'Invites a friend who travels','product-order':'Buys a product'};
const baht=(satang:number)=>'฿'+(satang/100).toLocaleString('en-US',{maximumFractionDigits:2});
const toSatang=(v:string)=>Math.round((Number(v)||0)*100);
const fromSatang=(n?:number)=>n?String(n/100):'';
type Data={promotions:Promotion[];canEdit:boolean;canApprove:boolean};
async function api<T>(init?:RequestInit){const r=await fetch('/api/promotions',{cache:'no-store',...init,headers:{'content-type':'application/json',...(init?.headers||{})}});const body=await r.json().catch(()=>({})) as {error?:string};if(!r.ok)throw new Error(body.error||'Promotions are unavailable.');return body as T;}

function summary(p:Promotion){
 if(p.kind==='coupon')return `${p.code} · ${p.discount?.type==='percent'?p.discount.value+'% off':baht(p.discount?.value||0)+' off'}`;
 if(p.kind==='points')return `${p.pointsPerBaht} points = ฿1 off`;
 if(p.kind==='referral')return `Friend ${p.friendPoints||0} pts · Inviter ${p.inviterPoints||0} pts`;
 if(p.kind==='mission')return `${TRIGGER_LABEL[p.mission?.trigger||'']||''} · ${p.mission?.points||0} pts`;
 return `${p.bundle?.items.length||0} items · ${baht(p.bundle?.price||0)}`;
}
const period=(p:Promotion)=>p.starts||p.ends?`${p.starts||'Now'} – ${p.ends||'no end'}`:'No end date';

export default function PromotionsWorkspace(){
 const [tab,setTab]=useState<Tab>('all'),[data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[editing,setEditing]=useState<Promotion|PromotionKind|null>(null),[toast,setToast]=useState('');
 const load=useCallback(async()=>{try{setData(await api<Data>());setError('');}catch(e){setError(e instanceof Error?e.message:'Promotions are unavailable.');}},[]);
 useEffect(()=>{void load();},[load]);
 const list=useMemo(()=>(data?.promotions||[]).filter(p=>tab==='all'||p.kind===tab),[data,tab]);
 const waiting=(data?.promotions||[]).filter(p=>p.approval.state==='requested');
 const act=async(id:string,action:string,note='')=>{try{await api({method:'POST',body:JSON.stringify({action,id,note})});setToast(action==='request'?'Sent for approval.':action==='approve'?'Approved.':action==='decline'?'Declined.':'Approval request withdrawn.');await load();}catch(e){setError(e instanceof Error?e.message:'Could not update.');}};
 const newKind:PromotionKind=tab==='all'||tab==='programs'||tab==='deals'||tab==='affiliates'?'coupon':tab;
 return <section className="cm pr" aria-label="Promotions">
  <nav className="pr-tabs" aria-label="Promotion types">{TABS.map(([k,l])=><button key={k} type="button" aria-pressed={tab===k} onClick={()=>setTab(k)}>{l}{k!=='programs'&&k!=='all'&&k!=='deals'&&k!=='affiliates'&&data?<small>{data.promotions.filter(p=>p.kind===k).length}</small>:null}</button>)}</nav>
  {tab==='programs'?<ProgramOffers/>:tab==='deals'?<CommerceWorkspace page="Promotions & Bundles"/>:tab==='affiliates'?<AffiliatesPanel/>:<>
  <div className="cm-bar"><p className="cm-muted">Customers earn {POINTS_PER_BAHT_SPENT*10} points for every ฿10 spent, after their trip. Every discount comes out of Local Alike&apos;s margin, never the community&apos;s share.</p><span className="cm-gap"/>{data?.canEdit&&<button type="button" className="cm-primary" onClick={()=>setEditing(newKind)}><Plus size={16}/>New {KIND_LABEL[newKind].toLowerCase()}</button>}</div>
  {error&&<p className="cm-error" role="alert">{error}<button type="button" onClick={()=>void load()}><RefreshCw size={14}/>Try again</button></p>}
  {toast&&<p className="cm-notice-bar" role="status">{toast}<button type="button" aria-label="Dismiss" onClick={()=>setToast('')}><X size={14}/></button></p>}
  {data?.canApprove&&waiting.length>0&&<div className="pr-waiting"><strong>Waiting for your approval</strong>{waiting.map(p=><div key={p.id} className="pr-waiting-row"><span><b>{p.name}</b> · {KIND_LABEL[p.kind]} · {summary(p)} · sent by {p.approval.by}</span><span className="cm-gap"/><button type="button" className="cm-tool" onClick={async()=>{const note=await askText({title:`Decline ${p.name}?`,label:'Reason (optional)',action:'Decline'});if(note!==null)void act(p.id,'decline',note);}}>Decline</button><button type="button" className="cm-primary" onClick={()=>void act(p.id,'approve')}>Approve</button></div>)}</div>}
  {!data&&!error?<div className="cm-skeleton"><span/><span/><span/></div>:data&&!list.length?<div className="cm-empty"><Tags size={22}/><strong>No {tab==='all'?'promotions':KIND_LABEL[tab as PromotionKind].toLowerCase()+'s'} yet</strong><p>{tab==='points'?'Points can only be spent while a points program is running. Set how many points take ฿1 off, the dates and what it covers.':tab==='referral'?'Set the points the invited friend gets (usable on their first booking) and the points the inviter gets after the friend travels.':'Create one to start. Nothing reaches customers until its status is Active, and a coupon also needs an Admin\'s approval.'}</p>{data.canEdit&&<button type="button" className="cm-primary" onClick={()=>setEditing(newKind)}><Plus size={15}/>New {KIND_LABEL[newKind].toLowerCase()}</button>}</div>
  :data&&<div className="cm-list-wrap"><table className="cm-table pr-table"><thead><tr><th>Promotion</th><th>Type</th><th>Offer</th><th>Dates</th><th>Status</th><th/></tr></thead><tbody>{list.map(p=><tr key={p.id}><td><button type="button" className="pr-name" onClick={()=>setEditing(p)}>{p.name}</button>{p.note&&<small>{p.note}</small>}</td><td>{KIND_LABEL[p.kind]}</td><td>{summary(p)}</td><td>{period(p)}</td><td><span className="cm-chip" data-status={p.status}>{p.status[0].toUpperCase()+p.status.slice(1)}</span>{p.approval.state!=='none'?<span className="cm-chip pr-approval" data-state={p.approval.state}>{p.approval.state==='requested'?'Waiting for approval':p.approval.state==='approved'?'Approved':'Declined'}</span>:needsApproval(p)&&<span className="cm-chip pr-approval" data-state="requested">Needs approval</span>}{needsApproval(p)&&<small>Customers can&apos;t use this code until an Admin approves it.</small>}</td><td className="pr-actions">{data.canEdit&&p.approval.state==='none'&&<button type="button" className="cm-tool" onClick={()=>void act(p.id,'request')}>Send for approval</button>}{data.canEdit&&p.approval.state==='requested'&&<button type="button" className="cm-tool" onClick={()=>void act(p.id,'withdraw')}>Withdraw</button>}</td></tr>)}</tbody></table></div>}
  </>}
  {editing&&<PromotionEditor initial={typeof editing==='string'?null:editing} kind={typeof editing==='string'?editing:editing.kind} canEdit={!!data?.canEdit} canApprove={!!data?.canApprove} onClose={()=>setEditing(null)} onSaved={async p=>{setEditing(null);setToast(needsApproval(p)?(p.approval.state==='requested'?`Saved ${p.name}. It was sent for approval; customers can't use the code until an Admin approves it.`:`Saved ${p.name}. Customers can't use the code until an Admin approves it.`):`Saved ${p.name}.`);await load();}}/>}
 </section>;
}

type Form={id:string;name:string;kind:PromotionKind;status:Promotion['status'];starts:string;ends:string;note:string;on:'all'|'trips'|'products';travelTypes:string[];trips:string;brands:string[];products:string;minSpend:string;maxShare:string;maxDiscount:string;perCustomer:string;totalUses:string;budget:string;code:string;discountType:'percent'|'amount';discountValue:string;pointsPerBaht:string;friendPoints:string;inviterPoints:string;trigger:string;missionPoints:string;times:string;description:string;items:string;price:string;showInRewards:boolean};
function toForm(p:Promotion|null,kind:PromotionKind):Form{return {id:p?.id||'',name:p?.name||'',kind,status:p?.status||'draft',starts:p?.starts||'',ends:p?.ends||'',note:p?.note||'',on:p?.scope.on||(kind==='points'||kind==='referral'?'trips':'all'),travelTypes:p?.scope.travelTypes||[],trips:(p?.scope.trips||[]).join(', '),brands:p?.scope.brands||[],products:(p?.scope.products||[]).join(', '),minSpend:fromSatang(p?.limits.minSpend),maxShare:p?.limits.maxShare?String(p.limits.maxShare):'',maxDiscount:fromSatang(p?.limits.maxDiscount),perCustomer:p?.limits.perCustomer?String(p.limits.perCustomer):'',totalUses:p?.limits.totalUses?String(p.limits.totalUses):'',budget:fromSatang(p?.limits.budget),code:p?.code||'',discountType:p?.discount?.type||'percent',discountValue:p?.discount?(p.discount.type==='amount'?String(p.discount.value/100):String(p.discount.value)):'',pointsPerBaht:p?.pointsPerBaht?String(p.pointsPerBaht):'',friendPoints:p?.friendPoints?String(p.friendPoints):'',inviterPoints:p?.inviterPoints?String(p.inviterPoints):'',trigger:p?.mission?.trigger||'review',missionPoints:p?.mission?.points?String(p.mission.points):'',times:p?.mission?.times?String(p.mission.times):'1',description:p?.mission?.description||'',items:(p?.bundle?.items||[]).join('\n'),price:fromSatang(p?.bundle?.price),showInRewards:!!p?.showInRewards};}
const csv=(s:string)=>s.split(',').map(x=>x.trim()).filter(Boolean);
function toPromotion(f:Form){
 const base:Record<string,unknown>={id:f.id||undefined,name:f.name,kind:f.kind,status:f.status,starts:f.starts,ends:f.ends,note:f.note,
  scope:{on:f.on,travelTypes:f.on==='products'?[]:f.travelTypes,trips:f.on==='products'?[]:csv(f.trips),brands:f.on==='trips'?[]:f.brands,categories:[],products:f.on==='trips'?[]:csv(f.products)},
  limits:{minSpend:toSatang(f.minSpend),maxShare:Number(f.maxShare)||0,maxDiscount:toSatang(f.maxDiscount),perCustomer:Number(f.perCustomer)||0,totalUses:Number(f.totalUses)||0,budget:toSatang(f.budget)}};
 if(f.kind==='coupon')Object.assign(base,{code:f.code,showInRewards:f.showInRewards,discount:{type:f.discountType,value:f.discountType==='amount'?toSatang(f.discountValue):Number(f.discountValue)||0}});
 if(f.kind==='points')base.pointsPerBaht=Number(f.pointsPerBaht)||0;
 if(f.kind==='referral')Object.assign(base,{friendPoints:Number(f.friendPoints)||0,inviterPoints:Number(f.inviterPoints)||0});
 if(f.kind==='mission')base.mission={trigger:f.trigger,points:Number(f.missionPoints)||0,times:Number(f.times)||1,description:f.description};
 if(f.kind==='bundle')base.bundle={items:f.items.split('\n').map(x=>x.trim()).filter(Boolean),price:toSatang(f.price)};
 return base;
}

function PromotionEditor({initial,kind,canEdit,canApprove,onClose,onSaved}:{initial:Promotion|null;kind:PromotionKind;canEdit:boolean;canApprove:boolean;onClose:()=>void;onSaved:(saved:Promotion)=>void}){
 const [form,setForm]=useState(()=>toForm(initial,kind)),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const set=<K extends keyof Form>(k:K,v:Form[K])=>setForm(f=>({...f,[k]:v}));
 const toggle=(k:'travelTypes'|'brands',v:string)=>setForm(f=>({...f,[k]:f[k].includes(v)?f[k].filter(x=>x!==v):[...f[k],v]}));
 const save=async()=>{setBusy(true);setError('');try{const {promotion}=await api<{promotion:Promotion}>({method:'POST',body:JSON.stringify({action:'save',promotion:toPromotion(form)})});onSaved(promotion);}catch(e){setError(e instanceof Error?e.message:'Could not save.');}finally{setBusy(false);}};
 const example=form.kind==='points'&&Number(form.pointsPerBaht)>0?`A customer with 1,000 points gets ฿${Math.floor(1000/Number(form.pointsPerBaht)).toLocaleString('en-US')} off. Spending ฿1,000 earns ${(1000*POINTS_PER_BAHT_SPENT).toLocaleString('en-US')} points.`:'';
 return <RecordPopup onClose={onClose} className="studio-task-editor cm-popup pr-editor">
  <RecordPopupHeader><DialogTitle>{initial?form.name||KIND_LABEL[kind]:'New '+KIND_LABEL[kind].toLowerCase()}</DialogTitle><DialogDescription className="cm-subtitle"><span className="cm-chip">{KIND_LABEL[kind]}</span>{initial&&<span className="cm-chip" data-status={form.status}>{form.status[0].toUpperCase()+form.status.slice(1)}</span>}{initial&&needsApproval(initial)&&<span className="cm-chip pr-approval" data-state="requested">{initial.approval.state==='requested'?'Waiting for approval':initial.approval.state==='declined'?'Declined':'Needs approval'}</span>}</DialogDescription></RecordPopupHeader>
  <div className="studio-editor-scroll cm-form"><fieldset disabled={!canEdit||busy} className="cm-fieldset">
   <div className="cm-grid">
    <label className="span-2">Name<input autoFocus={!initial} maxLength={120} value={form.name} placeholder={kind==='coupon'?'e.g. New Year 2027':kind==='points'?'e.g. Points in 2027':''} onChange={e=>set('name',e.target.value)}/></label>
    <label>Status<select value={form.status} onChange={e=>set('status',e.target.value as Form['status'])}><option value="draft">Draft</option><option value="active">Active</option><option value="paused">Paused</option><option value="ended">Ended</option></select></label>
    <span/>
    <label>Starts<DateInput type="date" value={form.starts} onChange={e=>set('starts',e.target.value)}/></label>
    <label>Ends<DateInput type="date" value={form.ends} onChange={e=>set('ends',e.target.value)}/></label>
   </div>
   {kind==='coupon'&&<><h4 className="pr-h">Offer</h4><div className="cm-grid">
    <label>Coupon code<input maxLength={24} value={form.code} placeholder="NEWYEAR27" onChange={e=>set('code',e.target.value.toUpperCase())}/></label>
    <label>Discount<span className="pr-inline"><select aria-label="Discount type" value={form.discountType} onChange={e=>set('discountType',e.target.value as Form['discountType'])}><option value="percent">% off</option><option value="amount">฿ off</option></select><input inputMode="decimal" aria-label="Discount value" value={form.discountValue} onChange={e=>set('discountValue',e.target.value)}/></span></label>
    <label className="cm-check span-2"><input type="checkbox" checked={form.showInRewards} onChange={e=>set('showInRewards',e.target.checked)}/>Show in signed-in customers&apos; My rewards (otherwise only people given the code can use it)</label>
    {!canApprove&&<p className="cm-muted pr-help span-2">A new coupon, or a change to its code, discount, dates, cover or limits, is sent to an Admin. Customers can&apos;t use the code until it is approved.</p>}
   </div></>}
   {kind==='points'&&<><h4 className="pr-h">Redemption rate</h4><div className="cm-grid">
    <label>Points for ฿1 off<input inputMode="numeric" value={form.pointsPerBaht} placeholder="e.g. 100" onChange={e=>set('pointsPerBaht',e.target.value)}/></label>
    <p className="cm-muted pr-help">{example||'Customers earn 100 points per ฿10. You choose what points are worth in this program.'}</p>
   </div></>}
   {kind==='referral'&&<><h4 className="pr-h">Invite points</h4><div className="cm-grid">
    <label>Invited friend gets<input inputMode="numeric" value={form.friendPoints} placeholder="points" onChange={e=>set('friendPoints',e.target.value)}/></label>
    <label>Inviter gets<input inputMode="numeric" value={form.inviterPoints} placeholder="points" onChange={e=>set('inviterPoints',e.target.value)}/></label>
    <p className="cm-muted pr-help span-2">The friend&apos;s points arrive when they sign in with the invite and can be used on the booking they are making. The inviter&apos;s arrive after the friend&apos;s first trip. Referrals pay points only, never money.</p>
   </div></>}
   {kind==='mission'&&<><h4 className="pr-h">Mission</h4><div className="cm-grid">
    <label>When the customer…<select value={form.trigger} onChange={e=>set('trigger',e.target.value)}>{MISSION_TRIGGERS.map(t=><option key={t} value={t}>{TRIGGER_LABEL[t]}</option>)}</select></label>
    <label>Points<input inputMode="numeric" value={form.missionPoints} onChange={e=>set('missionPoints',e.target.value)}/></label>
    <label>Times each customer can complete it<input inputMode="numeric" value={form.times} onChange={e=>set('times',e.target.value)}/></label>
    <label className="span-2">Shown to customers<input maxLength={300} value={form.description} placeholder="e.g. Review your trip and earn 500 points" onChange={e=>set('description',e.target.value)}/></label>
   </div></>}
   {kind==='bundle'&&<><h4 className="pr-h">Bundle</h4><div className="cm-grid">
    <label className="span-2">What&apos;s included (one per line)<textarea rows={4} value={form.items} onChange={e=>set('items',e.target.value)}/></label>
    <label>Bundle price (฿)<input inputMode="decimal" value={form.price} onChange={e=>set('price',e.target.value)}/></label>
   </div></>}
   {kind!=='referral'&&kind!=='mission'&&<><h4 className="pr-h">Covers</h4><div className="cm-grid">
    <label>Applies to<select value={form.on} onChange={e=>set('on',e.target.value as Form['on'])}><option value="all">Trips and products</option><option value="trips">Trips only</option><option value="products">Products only</option></select></label>
    <span/>
    {form.on!=='products'&&<><fieldset className="pr-checks span-2"><legend>Travel types (none ticked = all)</legend>{TRAVEL_TYPES.map(t=><label key={t} className="cm-check"><input type="checkbox" checked={form.travelTypes.includes(t)} onChange={()=>toggle('travelTypes',t)}/>{TRAVEL_LABEL[t]}</label>)}</fieldset>
     <label className="span-2">Only these programs (web addresses, comma separated; empty = all)<input value={form.trips} placeholder="e.g. chiang-mai-tea-trail, nan-weaving" onChange={e=>set('trips',e.target.value)}/></label></>}
    {form.on!=='trips'&&<><fieldset className="pr-checks span-2"><legend>Brands (none ticked = all)</legend>{BRANDS.map(b=><label key={b.id} className="cm-check"><input type="checkbox" checked={form.brands.includes(b.id)} onChange={()=>toggle('brands',b.id)}/>{b.name}</label>)}</fieldset>
     <label className="span-2">Only these products (ids, comma separated; empty = all)<input value={form.products} onChange={e=>set('products',e.target.value)}/></label></>}
   </div>
   <h4 className="pr-h">Limits <small>(empty = no limit)</small></h4><div className="cm-grid">
    <label>Minimum spend (฿)<input inputMode="decimal" value={form.minSpend} onChange={e=>set('minSpend',e.target.value)}/></label>
    <label>Largest share of a booking (%)<input inputMode="numeric" value={form.maxShare} onChange={e=>set('maxShare',e.target.value)}/></label>
    <label>Largest discount per booking (฿)<input inputMode="decimal" value={form.maxDiscount} onChange={e=>set('maxDiscount',e.target.value)}/></label>
    <label>Uses per customer<input inputMode="numeric" value={form.perCustomer} onChange={e=>set('perCustomer',e.target.value)}/></label>
    <label>Total uses<input inputMode="numeric" value={form.totalUses} onChange={e=>set('totalUses',e.target.value)}/></label>
    <label>Total budget (฿)<input inputMode="decimal" value={form.budget} onChange={e=>set('budget',e.target.value)}/></label>
   </div></>}
   <div className="cm-grid"><label className="span-2">Internal note<input maxLength={1000} value={form.note} onChange={e=>set('note',e.target.value)}/></label></div>
  </fieldset>{error&&<p className="cm-error" role="alert">{error}</p>}</div>
  <div className="studio-editor-actions cm-footer"><span className="cm-gap"/><button type="button" onClick={onClose} disabled={busy}>{canEdit?'Cancel':'Close'}</button>{canEdit&&<button type="button" className="cm-primary" disabled={busy||!form.name.trim()} onClick={()=>void save()}>{busy?'Saving…':'Save'}</button>}</div>
 </RecordPopup>;
}
