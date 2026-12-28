'use client';
import {useEffect,useMemo,useState} from 'react';
import {Search} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {DateInput} from '@/components/ui/date-input';
import {ListPager} from '@/components/list-pager';
import {showDate} from '@/lib/date-text';
import {pageWindow} from '@/lib/list-pager';
import {CATEGORIES,type Category} from '@/lib/audit/routes';
import type {Outcome,Row} from '@/lib/audit/store';
import {language} from '../people/words';
import '../people/people.css';
import './audit-log.css';

type Data={rows:Row[];total:number;page:number;size:number;people:{email:string;name:string}[];departments:string[]};
type Filters={q:string;person:string;department:string;category:string;from:string;to:string};
const TH:Record<string,string>={
 'Search the log…':'ค้นหาในบันทึก…','Person':'บุคคล','All people':'ทุกคน','Department':'แผนก','All departments':'ทุกแผนก','Category':'หมวดหมู่','All categories':'ทุกหมวดหมู่',
 'From':'จาก','To':'ถึง','Clear filters':'ล้างตัวกรอง','Time':'เวลา','What was done':'การทำงาน','Record':'รายการ','Fields':'ช่องข้อมูล','Result':'ผลลัพธ์',
 'Done':'สำเร็จ','Refused':'ไม่อนุญาต','Failed':'ไม่สำเร็จ','Loading the log…':'กำลังโหลดบันทึก…','Nothing was recorded for these filters.':'ไม่พบบันทึกตามตัวกรองนี้','Try again':'ลองอีกครั้ง',
 'entries':'รายการ','Unassigned':'ยังไม่ระบุแผนก','Outside collaborators':'ผู้ร่วมงานภายนอก','The audit log could not be read. Try again.':'อ่านบันทึกไม่สำเร็จ กรุณาลองอีกครั้ง','more':'เพิ่มเติม',
};
const RESULT:Record<Outcome,[label:string,tone:string]>={ok:['Done','ok'],refused:['Refused','refused'],failed:['Failed','failed']};
const FIELDS_SHOWN=4;
/** A moment as Bangkok's clock shows it, written the way date-text.ts reads it. */
const bangkok=(at:number)=>new Date(at+7*3600e3).toISOString();
const recent=():Filters=>({q:'',person:'',department:'',category:'',from:bangkok(Date.now()-29*864e5).slice(0,10),to:bangkok(Date.now()).slice(0,10)});

/** Every change made in the back office, newest first. The server answers site Admins only; filtering and paging happen there. */
export default function AuditLog(){
 const [thai,setThai]=useState(false),[filters,setFilters]=useState(recent),[page,setPage]=useState(0),[again,setAgain]=useState(0);
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
 useEffect(()=>{const sync=()=>setThai(language()==='th');sync();window.addEventListener('la:lang',sync);window.addEventListener('storage',sync);return()=>{window.removeEventListener('la:lang',sync);window.removeEventListener('storage',sync);};},[]);
 const t=(text:string)=>thai?TH[text]||text:text;
 const address=useMemo(()=>'/api/audit-log?'+new URLSearchParams({...filters,page:String(page)}),[filters,page]);
 useEffect(()=>{
  const stop=new AbortController();setBusy(true);
  // A short wait gathers the letters of a search into one question.
  const timer=setTimeout(()=>{void fetch(address,{cache:'no-store',signal:stop.signal}).then(async response=>{const body=await response.json().catch(()=>({})) as Data&{error?:string};if(!response.ok)throw Error(body.error);setData(body);setError('');setBusy(false);}).catch((reason:unknown)=>{if(stop.signal.aborted)return;setError(reason instanceof Error&&reason.message||'The audit log could not be read. Try again.');setBusy(false);});},250);
  return()=>{clearTimeout(timer);stop.abort();};
 },[address,again]);
 const set=(key:keyof Filters,value:string)=>{setFilters(now=>({...now,[key]:value}));setPage(0);};
 const start=recent(),filtered=(Object.keys(start) as (keyof Filters)[]).some(key=>filters[key]!==start[key]);
 const pager=data?{total:data.total,...pageWindow(data.total,data.page,data.size),setPage}:null;

 return <section className="people-ws audit-log">
  <div className="people-toolbar">
   <label className="people-search"><Search size={15} aria-hidden/><input type="search" data-plain value={filters.q} placeholder={t('Search the log…')} aria-label={t('Search the log…')} onChange={event=>set('q',event.target.value)}/></label>
   <select aria-label={t('Person')} value={filters.person} onChange={event=>set('person',event.target.value)}><option value="">{t('All people')}</option>{data?.people.map(person=><option key={person.email} value={person.email}>{person.name}</option>)}</select>
   <select aria-label={t('Department')} value={filters.department} onChange={event=>set('department',event.target.value)}><option value="">{t('All departments')}</option>{data?.departments.map(name=><option key={name} value={name}>{t(name)}</option>)}</select>
   <select aria-label={t('Category')} value={filters.category} onChange={event=>set('category',event.target.value)}><option value="">{t('All categories')}</option>{(Object.keys(CATEGORIES) as Category[]).map(key=><option key={key} value={key}>{CATEGORIES[key][thai?1:0]}</option>)}</select>
   <label className="audit-date"><span>{t('From')}</span><DateInput type="date" value={filters.from} max={filters.to||undefined} onChange={event=>set('from',event.target.value)}/></label>
   <label className="audit-date"><span>{t('To')}</span><DateInput type="date" value={filters.to} min={filters.from||undefined} onChange={event=>set('to',event.target.value)}/></label>
   {filtered&&<button type="button" className="people-link" onClick={()=>{setFilters(recent());setPage(0);}}>{t('Clear filters')}</button>}
  </div>
  {error?<div className="people-empty" role="alert"><p>{t(error)}</p><Button variant="outline" onClick={()=>setAgain(now=>now+1)}>{t('Try again')}</Button></div>
  :!data?<p className="people-empty" role="status">{t('Loading the log…')}</p>
  :!data.rows.length?<p className="people-empty" role="status">{t('Nothing was recorded for these filters.')}</p>
  :<><div className="people-table-wrap" aria-busy={busy}><table className="people-table audit-table">
   <thead><tr>{['Time','Person','Category','What was done','Record','Fields','Result'].map(name=><th key={name} scope="col">{t(name)}</th>)}</tr></thead>
   <tbody>{data.rows.map(row=>{const [label,tone]=RESULT[row.outcome]||RESULT.failed,more=row.fields.length-FIELDS_SHOWN;return <tr key={row.id}>
    <td data-label={t('Time')} className="audit-time"><time dateTime={row.at}>{showDate(bangkok(Date.parse(row.at)),true)}</time></td>
    <td data-label={t('Person')}><span className="audit-pair"><strong title={row.email}>{row.name}</strong><small>{t(row.department)}</small></span></td>
    <td data-label={t('Category')}>{(CATEGORIES[row.category]||CATEGORIES.other)[thai?1:0]}</td>
    <td data-label={t('What was done')}><span className="audit-pair"><strong>{thai?row.labelTh:row.label}</strong><small>{row.method} {row.path}{row.action?' · '+row.action:''}</small></span></td>
    <td data-label={t('Record')}>{row.recordName||row.recordId?<span className="audit-pair">{row.recordName&&<span>{row.recordName}</span>}{row.recordId&&<small>{row.recordId}</small>}</span>:<em>—</em>}</td>
    <td data-label={t('Fields')}>{row.fields.length?more>0?<details className="audit-fields"><summary>{row.fields.slice(0,FIELDS_SHOWN).join(', ')} <b>+{more} {t('more')}</b></summary>{row.fields.slice(FIELDS_SHOWN).join(', ')}</details>:row.fields.join(', '):<em>—</em>}</td>
    <td data-label={t('Result')}><span className={'audit-result '+tone} title={String(row.status)}>{t(label)}</span></td>
   </tr>;})}</tbody>
  </table></div>{pager&&<ListPager pager={{...pager,busy}} label={t('entries')}/>}</>}
 </section>;
}
