'use client';
import ShareButton from '@/app/sharing/share-button';
import {useState} from 'react';
import {Check,Copy,Download,LoaderCircle} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {linkTitle,type LibraryLink} from '@/lib/link-library';
export default function ShareLinkDialog({link,created,onClose}:{link:LibraryLink;created:boolean;onClose:()=>void}){
 const [color,setColor]=useState<'black'|'white'>('black'),[background,setBackground]=useState<'solid'|'transparent'>('solid'),[copied,setCopied]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(false),[downloading,setDownloading]=useState(false);
 const url=`/api/tracked-links/${link.id}/qr?color=${color}&background=${background}`;
 async function copy(){try{await navigator.clipboard.writeText(link.trackingUrl);setCopied(true);}catch{toast.error('Could not copy. Select the URL and copy it.');}}
 async function download(){setDownloading(true);try{const response=await fetch(url+'&download=1',{cache:'no-store'});if(!response.ok)throw Error('Could not download QR code');const blob=await response.blob(),href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download=`${link.slug}-${color}${background==='transparent'?'-transparent':''}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);}catch{toast.error('Could not download QR code. Please try again.');}finally{setDownloading(false);}}
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="tracker-share-dialog"><DialogHeader><span className="tracker-dialog-kicker">{created?<><Check size={14}/>Link created</>:'Share link'}</span><DialogTitle>{linkTitle(link)}</DialogTitle><DialogDescription>{link.slug}</DialogDescription><ShareButton records={[{type:"tracking.link",id:String(link.id)}]} label="Share record"/></DialogHeader>
 <div className="tracker-copy-bar"><input aria-label="Tracking URL" readOnly value={link.trackingUrl} onFocus={event=>event.target.select()}/><Button onClick={()=>void copy()} variant="secondary">{copied?<Check/>:<Copy/>}{copied?'Copied':'Copy link'}</Button></div>
 <div className="tracker-share-grid"><div className={`tracker-qr-preview ${color} ${background}`} aria-busy={loading}>{loading&&<LoaderCircle className="tracker-qr-loading"/>}{/* The authenticated image is generated locally from this tracked URL. */}
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img key={url} src={url} alt={`QR code for ${linkTitle(link)}`} width={1200} height={1200} onLoad={()=>{setLoading(false);setError(false);}} onError={()=>{setLoading(false);setError(true);}}/>{error&&<p role="alert">QR preview unavailable. Reopen to retry.</p>}</div>
 <div className="tracker-qr-options"><fieldset><legend>QR color</legend><div className="tracker-segments">{(['black','white'] as const).map(value=><button key={value} aria-pressed={color===value} onClick={()=>{if(value!==color){setColor(value);setLoading(true);setError(false);}}}><i className={value}/>{value==='black'?'Black':'White'}</button>)}</div></fieldset><fieldset><legend>Background</legend><div className="tracker-segments">{(['solid','transparent'] as const).map(value=><button key={value} aria-pressed={background===value} onClick={()=>{if(value!==background){setBackground(value);setLoading(true);setError(false);}}}>{value==='transparent'?'Transparent':color==='white'?'Dark':'White'}</button>)}</div></fieldset><p>{color==='white'&&background==='transparent'?'Place on a dark background.':'Rounded QR with the Local Alike logo.'}<br/>PNG · 1200 × 1200</p><Button disabled={downloading||loading||error} onClick={()=>void download()}><Download/>{downloading?'Saving…':'Save PNG'}</Button></div></div></DialogContent></Dialog>;
}
