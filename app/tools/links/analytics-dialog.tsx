'use client';
import {DateInput} from '@/components/ui/date-input';
import {useEffect,useState} from 'react';
import {Pencil,QrCode,RefreshCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import type {ManagedLink} from '@/lib/links/model';
import {useWords} from './words';

type Report={link:ManagedLink;range:{range:string;from:string;to:string};clicks:number;visitors:number;daily:{date:string;clicks:number}[];sources:{name:string;clicks:number}[];described:number;devices:{name:string;clicks:number}[]|null;countries:{name:string;clicks:number}[]|null};
const RANGES=[['today','Today'],['7','Last 7 days'],['30','Last 30 days'],['custom','Custom range']] as const;
const DEVICE:Record<string,string>={mobile:'Phone',tablet:'Tablet',desktop:'Computer',bot:'Automated',unknown:'Unknown'};

function Share({title,rows,total,label}:{title:string;rows:{name:string;clicks:number}[]|null;total:number;label?:(name:string)=>string}){
 const {t}=useWords();
 return <section className="links-stat-list"><h4>{title}</h4>{rows===null?<p className="links-muted">{t('Unavailable')}</p>:!rows.length?<p className="links-muted">{t('No clicks in this period.')}</p>:rows.map(row=><div key={row.name}><span>{label?label(row.name):row.name}</span><i aria-hidden="true"><b style={{width:Math.max(3,Math.round(row.clicks/Math.max(1,total)*100))+'%'}}/></i><strong>{row.clicks.toLocaleString()}</strong></div>)}</section>;
}
/** Private analytics of one link. Loaded once when opened and again only when the range changes or the person asks. */
export default function AnalyticsDialog({link,onClose,onEdit,onShare}:{link:ManagedLink;onClose:()=>void;onEdit:()=>void;onShare:()=>void}){
 const {t,locale}=useWords();
 const [range,setRange]=useState('30'),[from,setFrom]=useState(''),[to,setTo]=useState(''),[report,setReport]=useState<Report|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[again,setAgain]=useState(0);
 const customReady=range!=='custom'||(!!from&&!!to&&from<=to);
 useEffect(()=>{
  if(!customReady)return;const controller=new AbortController();setLoading(true);setError('');
  const query=new URLSearchParams({range});if(range==='custom'){query.set('from',from);query.set('to',to);}
  fetch(`/api/links/${link.id}?${query}`,{cache:'no-store',signal:controller.signal}).then(async response=>{const data=await response.json() as Report&{error?:string};if(!response.ok)throw new Error(data.error||'Could not load analytics');setReport(data);})
   .catch(reason=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'Could not load analytics');}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[link.id,range,from,to,customReady,again]);
 const peak=Math.max(1,...(report?.daily.map(day=>day.clicks)||[1])),day=(value:string)=>new Date(value+'T00:00:00').toLocaleDateString(locale,{day:'numeric',month:'short'});
 const partial=!!report&&report.described>0&&report.described<report.clicks;
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="links-dialog links-analytics" aria-describedby="links-analytics-about" tabIndex={-1} onOpenAutoFocus={event=>{event.preventDefault();(event.currentTarget as HTMLElement).focus();}}>
  <header className="links-dialog-head"><div><DialogTitle>{link.name}</DialogTitle><DialogDescription id="links-analytics-about">{link.shortUrl.replace('https://','')} · only you can see these numbers</DialogDescription></div></header>
  <div className="links-dialog-body">
   <div className="links-range"><div className="links-seg" role="tablist" aria-label="Period">{RANGES.map(([value,label])=><button type="button" role="tab" key={value} aria-selected={range===value} className={range===value?'active':''} onClick={()=>setRange(value)}>{t(label)}</button>)}</div><button type="button" className="links-tool" aria-label="Refresh" title="Refresh" disabled={loading} onClick={()=>setAgain(value=>value+1)}><RefreshCw size={15} className={loading?'links-spin':''}/></button></div>
   {range==='custom'&&<div className="links-dates"><label>From<DateInput type="date" value={from} max={to||undefined} onChange={event=>setFrom(event.target.value)}/></label><label>To<DateInput type="date" value={to} min={from||undefined} onChange={event=>setTo(event.target.value)}/></label></div>}
   {error?<p className="links-empty" role="alert">{error}</p>:!report?<p className="links-empty">{customReady?'Loading…':'Choose both dates.'}</p>:<div className={loading?'is-loading':''}>
    <div className="links-stats"><article><span>{t('Total clicks')}</span><strong>{report.clicks.toLocaleString()}</strong><small>all time {link.totalClicks.toLocaleString()}</small></article><article><span>{t('Visitors')}</span><strong>{report.visitors.toLocaleString()}</strong><small>estimated, not individuals</small></article><article><span>{t('Last clicked')}</span><strong>{link.lastClicked?new Date(link.lastClicked).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'}):t('Never')}</strong><small>{link.lastClicked?new Date(link.lastClicked).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'}):'no clicks yet'}</small></article></div>
    <section className="links-trend"><h4>{t('Click trend')}<small>{day(report.range.from)} – {day(report.range.to)} · Bangkok time</small></h4>{report.clicks?<div className="links-bars" role="img" aria-label={`${report.clicks} clicks between ${report.range.from} and ${report.range.to}`}>{report.daily.map(item=><i key={item.date} title={`${day(item.date)}: ${item.clicks}`}><b style={{height:Math.round(item.clicks/peak*100)+'%'}}/></i>)}</div>:<p className="links-muted">{t('No clicks in this period.')}</p>}</section>
    <div className="links-stat-grid">
     <Share title={t('Traffic sources')} rows={report.sources} total={report.clicks}/>
     <section className="links-stat-list"><h4>UTM</h4>{[['Source',link.utmSource],['Medium',link.utmMedium],['Campaign',link.utmCampaign],['Content',link.utmContent],['Term',link.utmTerm]].filter(([,value])=>value).length?[['Source',link.utmSource],['Medium',link.utmMedium],['Campaign',link.utmCampaign],['Content',link.utmContent],['Term',link.utmTerm]].filter(([,value])=>value).map(([name,value])=><div key={name} className="is-pair"><span>{name}</span><strong>{value}</strong></div>):<p className="links-muted">This link adds no UTM values.</p>}</section>
     <Share title={t('Devices')} rows={report.devices} total={report.described} label={name=>DEVICE[name]||name}/>
     <Share title={t('Countries')} rows={report.countries} total={report.described}/>
    </div>
    <p className="links-fine">{report.devices===null?'Device and country were not recorded for clicks in this period, so they are shown as unavailable rather than estimated. ':partial?`Device and country cover ${report.described.toLocaleString()} of ${report.clicks.toLocaleString()} clicks; earlier clicks did not record them. `:''}QR scans and typed or tapped links are counted together: the short link cannot tell them apart.</p>
   </div>}
  </div>
  <footer className="links-dialog-foot"><Button variant="ghost" onClick={onEdit}><Pencil/>{t('Edit link')}</Button><Button variant="ghost" onClick={onShare}><QrCode/>{t('QR code')}</Button></footer>
 </DialogContent></Dialog>;
}
