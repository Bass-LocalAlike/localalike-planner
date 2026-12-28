'use client';
import {DateInput} from '@/components/ui/date-input';
import {useRef,useState} from 'react';
import {DialogTitle,DialogDescription} from '@/components/ui/dialog';
import RecordPopup,{RecordPopupHeader} from '@/app/studio/record-popup';
import {ScanBarcode} from 'lucide-react';
import {LOCATIONS,LOCATION_LABEL,MOVE_KINDS,MOVE_LABEL,brand as brandOf,type MoveKind} from '@/lib/commerce/model';
import {post,mutation,type Row,type BalanceRow} from './commerce-api';
const REASONS:Record<MoveKind,string[]>={in:['Supplier delivery','Production received','Found in count','Other'],receive:['Supplier delivery'],out:['Sample or gift','Used for event','Internal use','Other'],adjust:['Correction','Other'],transfer:['Restock location','Prepare for departure','Event stock'],damage:['Damaged in storage','Damaged in transit','Quality issue'],expiry:['Past expiry date'],return:['Customer return, inspected and resaleable'],count:['Physical stock count']};
/** Quick stock change from the product list. The server re-checks every figure; nothing here is trusted. */
export default function StockDialog({product,variantId,balances,onClose,onSaved}:{product:Row;variantId:string;balances:BalanceRow[];onClose:()=>void;onSaved:()=>void}){
 const [variant,setVariant]=useState(variantId),[kind,setKind]=useState<MoveKind>('in'),[qty,setQty]=useState(''),[location,setLocation]=useState<string>('warehouse'),[to,setTo]=useState<string>('office'),[reason,setReason]=useState(REASONS.in[0]),[reference,setReference]=useState(''),[batch,setBatch]=useState(''),[expires,setExpires]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[scan,setScan]=useState('');
 const id=useRef(mutation()),food=brandOf(product.brand)?.batchTracking,v=product.variants.find(x=>x.id===variant)!;
 const here=balances.filter(b=>b.variantId===variant&&b.location===location&&(!food||b.batch===batch));const onHand=here.reduce((s,b)=>s+b.onHand,0),reserved=here.reduce((s,b)=>s+b.reserved,0);
 const q=Math.floor(Number(qty)||0),next=kind==='count'?q:['in','receive','return'].includes(kind)?onHand+q:kind==='adjust'?onHand+Number(qty||0):onHand-q;
 const batches=[...new Set(balances.filter(b=>b.variantId===variant&&b.location===location&&b.batch).map(b=>b.batch))];
 async function save(){if(busy)return;setBusy(true);setError('');try{await post({action:'move-stock',mutationId:id.current,variantId:variant,kind,quantity:kind==='adjust'?Number(qty):q,location,...(kind==='transfer'?{toLocation:to}:{}),batch:food?batch:'',...(food&&expires?{expiresOn:expires}:{}),reason,reference});onSaved();}catch(e){setError(e instanceof Error?e.message:'Not saved.');}finally{setBusy(false);}}
 /** Internal barcodes only pick the variant; a customer reorder QR is a web link and never changes stock. */
 function scanned(code:string){const c=code.trim();if(/^https?:\/\//i.test(c)){setError('That is a customer reorder QR code, not a stock barcode. It does not change stock.');return;}const match=product.variants.find(x=>x.barcode&&x.barcode===c||x.sku===c.toUpperCase());if(match){setVariant(match.id);setError('');}else setError('No variant of this product has barcode '+c+'.');}
 return <RecordPopup onClose={onClose} className="studio-task-editor cm-popup cm-stockdlg">
  <RecordPopupHeader><DialogTitle>Update stock</DialogTitle><DialogDescription>{product.name}</DialogDescription></RecordPopupHeader>
  <div className="studio-editor-scroll cm-form">
   <div className="cm-grid">
    <label>Variant<select value={variant} onChange={e=>setVariant(e.target.value)}>{product.variants.map(x=><option key={x.id} value={x.id}>{x.label} · {x.sku}</option>)}</select></label>
    <label>Scan or type barcode<span className="cm-scan"><ScanBarcode size={16}/><input inputMode="numeric" value={scan} placeholder="Internal barcode or SKU" onChange={e=>setScan(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();scanned(scan);}}} onBlur={()=>scan&&scanned(scan)}/></span></label>
    <label>Action<select value={kind} onChange={e=>{const k=e.target.value as MoveKind;setKind(k);setReason(REASONS[k][0]);}}>{MOVE_KINDS.map(k=><option key={k} value={k}>{MOVE_LABEL[k]}</option>)}</select></label>
    <label>{kind==='count'?'Counted quantity':kind==='adjust'?'Change (+ or −)':'Quantity'}<input type="number" inputMode="numeric" autoFocus value={qty} onChange={e=>setQty(e.target.value)} min={kind==='adjust'?undefined:0}/></label>
    <label>Location<select value={location} onChange={e=>setLocation(e.target.value)}>{LOCATIONS.map(l=><option key={l} value={l}>{LOCATION_LABEL[l]}</option>)}</select></label>
    {kind==='transfer'&&<label>To<select value={to} onChange={e=>setTo(e.target.value)}>{LOCATIONS.filter(l=>l!==location).map(l=><option key={l} value={l}>{LOCATION_LABEL[l]}</option>)}</select></label>}
    {food&&<label>Batch or lot<input list="cm-batches" value={batch} maxLength={60} onChange={e=>setBatch(e.target.value)} placeholder="e.g. LOT-2026-12"/><datalist id="cm-batches">{batches.map(b=><option key={b} value={b}/>)}</datalist></label>}
    {food&&['in','receive'].includes(kind)&&<label>Expiry date<DateInput type="date" value={expires} onChange={e=>setExpires(e.target.value)}/></label>}
    <label>Reason<select value={reason} onChange={e=>setReason(e.target.value)}>{REASONS[kind].map(r=><option key={r}>{r}</option>)}</select></label>
    <label>Reference<input value={reference} maxLength={120} placeholder="Optional: delivery note, order, count sheet" onChange={e=>setReference(e.target.value)}/></label>
   </div>
   <dl className="cm-balance"><div><dt>On hand here</dt><dd>{onHand}</dd></div><div><dt>Reserved</dt><dd>{reserved}</dd></div><div><dt>New balance</dt><dd className={next<reserved?'is-bad':''}>{qty===''?'—':next}</dd></div></dl>
   {qty!==''&&next<reserved&&<p className="cm-error">This would leave less than the {reserved} units held for orders. The server will refuse it.</p>}
   {v.sku&&<p className="cm-muted">SKU {v.sku}{v.barcode?' · Barcode '+v.barcode:''}. Customer reorder QR codes never change stock.</p>}
   {error&&<p className="cm-error" role="alert">{error}</p>}
  </div>
  <div className="studio-editor-actions cm-footer"><span className="cm-gap"/><button type="button" onClick={onClose} disabled={busy}>Cancel</button><button type="button" className="cm-primary" disabled={busy||qty===''||(kind!=='count'&&kind!=='adjust'&&q<=0)||(food&&['in','receive'].includes(kind)&&(!batch||!expires))} onClick={()=>void save()}>{busy?'Saving…':'Confirm update'}</button></div>
 </RecordPopup>;
}
