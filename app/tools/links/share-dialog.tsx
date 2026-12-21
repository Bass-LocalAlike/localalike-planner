'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {BarChart3,Check,Copy,Download,ImageDown,LoaderCircle,Pencil,RefreshCw,TriangleAlert} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import type {Category,ManagedLink} from '@/lib/links/model';
import {QR_DEFAULT,QR_INK,QR_PAPER,qrAllowed,qrFileName,validQr,type QrInk,type QrOptions,type QrPaper,type QrShape} from '@/lib/links/qr';
import {canCopyImage,copyImage,loadLogo,renderQr,saveBlob,svgFile,toPng,type QrResult} from './qr-client';
import {useWords} from './words';

const INKS:QrInk[]=['black','white','brand'],PAPERS:QrPaper[]=['white','dark','transparent'],SHAPES:QrShape[]=['rounded','square'];
const INK_LABEL={black:'Black',white:'White',brand:'Brand'} as const,PAPER_LABEL={white:'White',dark:'Dark',transparent:'Transparent'} as const,SHAPE_LABEL={rounded:'Rounded',square:'Square'} as const;
const PREFS='links:qr:v1';
const savedOptions=():QrOptions=>{try{const raw=JSON.parse(localStorage.getItem(PREFS)||'null');if(raw&&INKS.includes(raw.ink)&&PAPERS.includes(raw.paper)&&SHAPES.includes(raw.shape))return validQr({ink:raw.ink,paper:raw.paper,shape:raw.shape,logo:raw.logo!==false});}catch{/* use the default */}return QR_DEFAULT;};

export default function ShareLinkDialog({link,category,onClose,onEdit,onAnalytics}:{link:ManagedLink;category?:Category;onClose:()=>void;onEdit:()=>void;onAnalytics:()=>void}){
 const {t}=useWords();
 const [options,setOptions]=useState<QrOptions>(savedOptions),[result,setResult]=useState<QrResult|null>(null),[failed,setFailed]=useState(''),[drawing,setDrawing]=useState(true),[attempt,setAttempt]=useState(0),[copied,setCopied]=useState(false),[busy,setBusy]=useState('');
 const holder=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  // The preview is drawn here in the browser from the short link. A newer choice cancels an older drawing still in progress.
  let current=true;setDrawing(true);setFailed('');
  renderQr(link.shortUrl,options,720).then(next=>{if(!current)return;setResult(next);setDrawing(false);const box=holder.current;if(box){next.canvas.setAttribute('role','img');next.canvas.setAttribute('aria-label','QR code for '+link.name);box.replaceChildren(next.canvas);}})
   .catch(error=>{if(!current)return;setResult(null);setDrawing(false);setFailed(error instanceof Error?error.message:'The QR code could not be drawn.');});
  return ()=>{current=false;};
 },[link.shortUrl,link.name,options,attempt]);
 const choose=useCallback((change:Partial<QrOptions>)=>setOptions(current=>{
  // A pair that would not scan is never offered as a dead end: the other half follows the choice just made.
  const wanted={...current,...change};if(!qrAllowed(wanted.ink,wanted.paper)){if(change.paper)wanted.ink=change.paper==='dark'?'white':'black';else if(change.ink)wanted.paper=change.ink==='white'?'dark':'white';}
  const next=validQr(wanted);try{localStorage.setItem(PREFS,JSON.stringify(next));}catch{/* the choice still applies now */}return next;}),[]);
 async function copy(){try{await navigator.clipboard.writeText(link.shortUrl);setCopied(true);setTimeout(()=>setCopied(false),1800);}catch{toast.error('Could not copy. Select the link and copy it.');}}
 /** Every file is drawn again at its own size from the same choices, read back with a QR decoder, and only then saved. */
 async function file(kind:'png'|'big'|'svg'|'copy'){
  if(busy)return;setBusy(kind);
  try{
   const made=await renderQr(link.shortUrl,options,kind==='big'?2400:1200);
   if(!made.verified)throw new Error('This QR could not be read back. Choose another colour or background.');
   if(kind==='svg')saveBlob(svgFile(made),qrFileName(link.slug,made.options,'svg'));
   else{const blob=await toPng(made.canvas);if(kind==='copy'){await copyImage(blob);toast.success('QR image copied');}else saveBlob(blob,qrFileName(link.slug,made.options,'png',kind==='big'?'2400':''));}
  }catch(error){toast.error(error instanceof Error&&error.message?error.message:'Could not make the file. Try again.');}
  finally{setBusy('');}
 }
 const ready=!!result&&result.verified&&!drawing,unreadable=!!result&&!result.verified&&!drawing;
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="links-dialog links-share" aria-describedby="links-share-about">
  <header className="links-dialog-head"><div><DialogTitle>{link.name}</DialogTitle><DialogDescription id="links-share-about">{category?<span className="links-chip" style={{'--chip':category.color} as React.CSSProperties}>{category.name}</span>:t('Uncategorized')}{!link.active&&<span className="links-off">Public link is off</span>}</DialogDescription></div></header>
  <div className="links-dialog-body">
   <div className="links-copy"><input aria-label="Short link" readOnly value={link.shortUrl} onFocus={event=>event.currentTarget.select()}/><Button onClick={()=>void copy()}>{copied?<Check/>:<Copy/>}{copied?t('Copied'):t('Copy link')}</Button></div>
   <div className="links-share-grid">
    <div className={'links-qr'+(options.paper==='transparent'?' is-clear':'')+(options.paper==='transparent'&&options.ink==='white'?' is-clear-dark':'')} aria-busy={drawing}>
     <div ref={holder} className="links-qr-canvas"/>
     {drawing&&!result&&<LoaderCircle className="links-spin" aria-label="Drawing the QR code"/>}
     {failed&&<div className="links-qr-problem" role="alert"><TriangleAlert size={18}/><p>{failed}</p><Button size="sm" variant="outline" onClick={()=>setAttempt(value=>value+1)}><RefreshCw/>{t('Try again')}</Button></div>}
    </div>
    <div className="links-qr-options">
     <fieldset><legend>{t('QR color')}</legend><div className="links-seg">{INKS.map(ink=><button type="button" key={ink} aria-pressed={options.ink===ink} onClick={()=>choose({ink})}><i style={{background:QR_INK[ink]}}/>{t(INK_LABEL[ink])}</button>)}</div></fieldset>
     <fieldset><legend>{t('Background')}</legend><div className="links-seg">{PAPERS.map(paper=>{const ok=qrAllowed(options.ink,paper);return <button type="button" key={paper} aria-pressed={options.paper===paper} title={ok?undefined:'The QR colour changes with this background so the code still scans'} onClick={()=>choose({paper})}>{paper!=='transparent'&&<i style={{background:QR_PAPER[paper]}}/>}{t(PAPER_LABEL[paper])}</button>;})}</div></fieldset>
     <fieldset><legend>{t('Style')}</legend><div className="links-seg">{SHAPES.map(shape=><button type="button" key={shape} aria-pressed={options.shape===shape} onClick={()=>choose({shape})}>{t(SHAPE_LABEL[shape])}</button>)}</div></fieldset>
     <label className="links-check"><input type="checkbox" checked={options.logo} onChange={event=>choose({logo:event.target.checked})}/>{t('Local Alike logo')}</label>
     <div className="links-qr-notes" aria-live="polite">
      {options.paper==='transparent'&&<p><TriangleAlert size={14}/>{options.ink==='white'?'Transparent: place it on a dark, plain surface.':'Transparent: place it on a light, plain surface.'}</p>}
      {result?.logoMissing&&!drawing&&<p><TriangleAlert size={14}/>The logo could not be loaded, so this code has none. <button type="button" className="links-text-button" onClick={()=>{void loadLogo();setAttempt(value=>value+1);}}>Try the logo again</button></p>}
      {unreadable&&<p className="is-problem"><TriangleAlert size={14}/>This combination could not be read back. Choose another colour or background.</p>}
      {ready&&<p className="is-good"><Check size={14}/>Checked: scans to {link.shortUrl.replace('https://','')}</p>}
     </div>
    </div>
   </div>
   <div className="links-downloads"><Button disabled={!ready||!!busy} onClick={()=>void file('png')}>{busy==='png'?<LoaderCircle className="links-spin"/>:<Download/>}{t('Download PNG')}</Button><Button variant="outline" disabled={!ready||!!busy} onClick={()=>void file('big')}>{busy==='big'?<LoaderCircle className="links-spin"/>:<Download/>}{t('High-res PNG')}</Button><Button variant="outline" disabled={!ready||!!busy} onClick={()=>void file('svg')}>{busy==='svg'?<LoaderCircle className="links-spin"/>:<Download/>}SVG</Button>{canCopyImage()&&<Button variant="outline" disabled={!ready||!!busy} onClick={()=>void file('copy')}>{busy==='copy'?<LoaderCircle className="links-spin"/>:<ImageDown/>}{t('Copy image')}</Button>}</div>
   <p className="links-fine">PNG 1200 × 1200 · high-res 2400 × 2400 · SVG for print. Files are made on this device.</p>
  </div>
  <footer className="links-dialog-foot"><Button variant="ghost" onClick={onEdit}><Pencil/>{t('Edit link')}</Button><Button variant="ghost" onClick={onAnalytics}><BarChart3/>{t('View analytics')}</Button></footer>
 </DialogContent></Dialog>;
}
