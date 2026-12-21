'use client';
import {useEffect,useState} from 'react';
import {Clock3} from 'lucide-react';
import {Button} from '@/components/ui/button';
import CompanyWorkspace from '../company/company-workspace';
import {useWords} from './words';
import './people.css';

type Leave={id:string;title:string;status:string;createdBy:string;fields:{employee?:string;startDate?:string;endDate?:string}};
const OPEN=['Draft','Submitted','Changes requested'];
/**
 * HR Management is being rebuilt. The old leave form is closed to new and changed requests;
 * every saved request and its history stays, and requests still waiting can be decided by an Owner or Admin from here.
 */
export default function HrManagement(){
 const t=useWords();
 const [records,setRecords]=useState<Leave[]|null>(null),[manager,setManager]=useState(false),[actor,setActor]=useState(''),[review,setReview]=useState(false);
 useEffect(()=>{let live=true;void fetch('/api/company?module=leave',{cache:'no-store'}).then(async response=>{const body=await response.json() as {records?:Leave[];canApprove?:boolean;actor?:string};if(!live)return;setRecords(response.ok?body.records||[]:[]);setManager(!!body.canApprove);setActor(body.actor||'');if(response.ok&&body.canApprove&&new URLSearchParams(window.location.search).get('record'))setReview(true);}).catch(()=>{if(live)setRecords([]);});return()=>{live=false;};},[]);
 const waiting=(records||[]).filter(record=>OPEN.includes(record.status)),mine=waiting.filter(record=>record.createdBy===actor||record.fields.employee?.toLowerCase()===actor);
 const shown=manager?waiting:mine;
 return <section className="hr-updating">
  <div className="people-placeholder"><Clock3 aria-hidden/><h2>{t('HR Management')}</h2><p>{t('We\'re preparing a centralized workspace for HR services and employee management.')}</p><span className="hr-badge">{t('Updating')}</span></div>
  {shown.length>0&&<div className="hr-open" role="status">
   <h3>{manager?shown.length+' leave request'+(shown.length===1?'':'s')+' still waiting':'Your leave request'+(shown.length===1?' is':'s are')+' still on record'}</h3>
   <ul>{shown.slice(0,8).map(record=><li key={record.id}><span>{record.title}{record.fields.startDate?' · '+record.fields.startDate+(record.fields.endDate&&record.fields.endDate!==record.fields.startDate?' to '+record.fields.endDate:''):''}</span><b>{record.status}</b></li>)}</ul>
   {shown.length>8&&<p className="people-note">and {shown.length-8} more.</p>}
   {manager?<div><Button variant="outline" size="sm" onClick={()=>setReview(now=>!now)}>{review?'Hide the request records':'Review and decide these requests'}</Button></div>:<p className="people-note">New and changed requests are paused while this page is updated. An Owner or Admin can still decide the requests above.</p>}
  </div>}
  {manager&&review&&<CompanyWorkspace module="leave"/>}
  <div className="hr-ready"><h3>{t('Prepared for future development')}</h3><ul>
   <li>{t('Existing leave request records')} <small>{records===null?'':'· '+records.length+' on record, none removed'}</small></li>
   <li>{t('Existing approval history')} <small>· kept inside each request</small></li>
   <li>{t('Existing HR database structure')} <small>· unchanged</small></li>
  </ul></div>
 </section>;
}
