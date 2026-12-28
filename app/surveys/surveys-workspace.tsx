'use client';
import {DateInput} from '@/components/ui/date-input';
import {useCallback,useEffect,useMemo,useState,type ReactNode} from 'react';
import {RefreshCw,QrCode,Download,Copy,Plus,GripVertical,Trash2,Eye,Star,ShieldCheck,TriangleAlert,Smartphone,Monitor,X} from 'lucide-react';
import {DialogTitle,DialogDescription} from '@/components/ui/dialog';
import RecordPopup,{RecordPopupHeader} from '@/app/studio/record-popup';
import {drawQr,qrSvg,QR_DEFAULT,QR_LOGO_PATH} from '@/lib/links/qr';
import type {Question,Template} from '@/lib/surveys/model';
import './surveys.css';

type Caps={view:boolean;marketing:boolean;editMarketing:boolean;operations:boolean;editOperations:boolean;sales:boolean;editSales?:boolean;owner:boolean};
// The same rule as the server (lib/surveys/access.ts canEditCase): Marketing editors any case, Operations and Sales editors their own departments.
const mayEditCase=(can:Caps,department:string)=>can.editMarketing||can.editOperations&&['operations','projects'].includes(department)||!!can.editSales&&['sales','local-aroi','local-alot'].includes(department);
type Metrics={responses:number;partial:number;identified:number;anonymous:number;overall:{n:number;average:number|null;csat:number|null};nps:{n:number;score:number|null;promoters:number;passives:number;detractors:number};categories:{id:string;n:number;average:number|null;na:number}[];community:{id:string;n:number;average:number|null}[];small:boolean};
type Case={id:string;responseId:string;category:string;priority:string;department:string;reason:string;status:string;owner:string;due:string;contactOk:boolean;requestId:string;resolution:string;history:{at:string;actor:string;action:string;note?:string}[];revision:number;createdAt:string;tripTitle?:string;startDate?:string};
type Review={id:string;tripTitle:string;tripSlug:string;community:string;text:string;displayName:string;name:string;location:string;rating:number|null;showRating:boolean;media:{id:string;kind:string;type:string}[];approvedMedia:string[];status:string;versionHash:string;approvedHash:string;approvedBy:string;approvedAt:string;publishedAt:string;featured:boolean;placements:string[];revision:number;createdAt:string;consents:{type:string;wordingVersion:string;grantedAt:string;withdrawnAt:string}[]};
type Departure={id:string;templateId:string;version:number;tripSlug:string;tripTitle:string;community:string;startDate:string;endDate:string;shareToken:string;manual:string;cancelled:boolean;templateOverride:boolean;state:string;opensOn:string;closesAfter:string;responses:number;identified:number;eligible:number;average:number|null};
type Response={id:string;instanceId:string;templateId:string;version:number;identified:boolean;answers:Record<string,unknown>;submittedAt:string;language:string;source:string;tripTitle:string;startDate:string;community?:string};
type Meta={categories:{id:string;text:{en:string};department:string}[];issues:{id:string;text:{en:string}}[];standard:Question[];placements:readonly string[]};
type Tpl=Template&{revision:number};
const TABS=['Overview','Surveys','Responses','Performance','Feedback & Issues','Public Reviews','Templates'] as const;type Tab=typeof TABS[number];
const MARKETING_ONLY:Tab[]=['Overview','Responses','Performance','Public Reviews','Templates'];
async function call<T>(url:string):Promise<T>{const r=await fetch(url,{cache:'no-store'});const j=await r.json().catch(()=>({})) as {error?:string};if(!r.ok)throw new Error(j.error||'Unavailable. Try again.');return j as T;}
async function post<T>(body:unknown):Promise<T>{const r=await fetch('/api/surveys',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json().catch(()=>({})) as {error?:string};if(!r.ok)throw new Error(j.error||'Could not save. Try again.');return j as T;}
const fmt=(v:number|null|undefined,d=1)=>v==null?'—':Number(v).toFixed(d).replace(/\.0$/,'');
const day=(d:string)=>d?new Date(d.length===10?d+'T00:00:00Z':d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:d.length===10?'UTC':'Asia/Bangkok'}):'';
const STATE_LABEL:Record<string,string>={hidden:'Opens on trip date',active:'Collecting',closed:'Closed',disabled:'Cancelled'};
const REVIEW_LABEL:Record<string,string>={pending:'Pending approval','needs-review':'Needs review',approved:'Approved',published:'Published',rejected:'Rejected',withdrawn:'Withdrawn',archived:'Archived'};
const CASE_LABEL:Record<string,string>={new:'New',assigned:'Assigned','in-progress':'In progress',resolved:'Resolved',verified:'Verified',closed:'Closed'};
const DEPT=['sales','operations','projects','marketing','executive','local-aroi','local-alot','central','finance'];
const deptLabel=(d:string)=>({sales:'Sales',operations:'Operations',projects:'Project Teams',marketing:'Marketing',executive:'Management','local-aroi':'Local Aroi','local-alot':'Local Alot',central:'Central',finance:'Finance'} as Record<string,string>)[d]||d;

export default function SurveysWorkspace(){
 const [tab,setTab]=useState<Tab>(()=>{if(typeof window==='undefined')return 'Overview';const t=new URLSearchParams(location.search).get('tab');return (TABS as readonly string[]).includes(t||'')?t as Tab:'Overview';});
 const [can,setCan]=useState<Caps|null>(null),[error,setError]=useState(''),[toast,setToast]=useState('');
 useEffect(()=>{void call<{can:Caps}>('/api/surveys?view=cases').then(r=>{setCan(r.can);if(!r.can.marketing)setTab(t=>MARKETING_ONLY.includes(t)?'Surveys':t);}).catch(e=>setError(e.message));},[]);
 useEffect(()=>{const u=new URL(location.href);u.searchParams.set('tab',tab);history.replaceState(null,'',u);},[tab]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),3500);return ()=>clearTimeout(t);},[toast]);
 const tabs=TABS.filter(t=>can?.marketing||!MARKETING_ONLY.includes(t));
 return <div className="si">
  <nav className="si-tabs" aria-label="Surveys & Insights">{tabs.map(t=><button key={t} type="button" aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</nav>
  {error&&<p className="si-error" role="alert">{error}</p>}
  {can&&<>{tab==='Overview'&&<OverviewTab go={setTab}/>}{tab==='Surveys'&&<DeparturesTab can={can} toast={setToast}/>}{tab==='Responses'&&<ResponsesTab can={can}/>}{tab==='Performance'&&<PerformanceTab/>}{tab==='Feedback & Issues'&&<CasesTab can={can} toast={setToast}/>}{tab==='Public Reviews'&&<ReviewsTab can={can} toast={setToast}/>}{tab==='Templates'&&<TemplatesTab can={can} toast={setToast}/>}</>}
  {!can&&!error&&<p className="si-muted">Loading…</p>}
  {toast&&<div className="si-toast" role="status">{toast}</div>}
 </div>;
}
function useLoad<T>(url:string){const [data,setData]=useState<T|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(true);
 const load=useCallback(async()=>{setBusy(true);try{setData(await call<T>(url));setError('');}catch(e){setError(e instanceof Error?e.message:'Unavailable.');}finally{setBusy(false);}},[url]);
 useEffect(()=>{void load();},[load]);return {data,error,busy,load,setData};}
const Err=({error,retry}:{error:string;retry:()=>void})=>error?<p className="si-error" role="alert">{error}<button type="button" className="si-btn" onClick={retry}><RefreshCw size={14}/>Try again</button></p>:null;
function Kpi({label,value,note,tone}:{label:string;value:ReactNode;note?:ReactNode;tone?:'warn'|'good'}){return <div className={'si-kpi'+(tone?' is-'+tone:'')}><span>{label}</span><strong>{value}</strong>{note&&<small>{note}</small>}</div>;}
function Sample({m}:{m:Metrics}){return m.small?<p className="si-note"><TriangleAlert size={15}/>Small sample: {m.responses} completed responses. Treat averages as indicative.</p>:null;}

function OverviewTab({go}:{go:(t:Tab)=>void}){
 const [range,setRange]=useState('90');const from=useMemo(()=>range==='all'?'':new Date(Date.now()-Number(range)*86400000).toISOString().slice(0,10),[range]);
 const {data,error,load}=useLoad<{metrics:Metrics;completion:{verified:number;eligible:number;rate:number|null};trend:{day:string;n:number;average:number|null}[];trips:{title:string;n:number;average:number|null;csat:number|null;nps:number|null}[];openCases:number;resolvedCases:number;urgent:Case[];pendingReviews:number;publishedReviews:number}>('/api/surveys?view=overview'+(from?'&from='+from:''));
 const m=data?.metrics;const max=Math.max(1,...(data?.trend||[]).map(t=>t.n));
 return <section className="si-section">
  <div className="si-bar"><div className="si-seg" role="group" aria-label="Period">{[['30','30 days'],['90','90 days'],['365','12 months'],['all','All time']].map(([k,l])=><button key={k} type="button" aria-pressed={range===k} onClick={()=>setRange(k)}>{l}</button>)}</div></div>
  <Err error={error} retry={load}/>
  {m&&data&&<>
   <div className="si-kpis">
    <Kpi label="Responses" value={m.responses} note={`${m.identified} identified · ${m.anonymous} anonymous`}/>
    <Kpi label="Verified completion" value={data.completion.rate==null?'—':data.completion.rate+'%'} note={`${data.completion.verified} of ${data.completion.eligible} invited travellers`}/>
    <Kpi label="Average satisfaction" value={fmt(m.overall.average)+' / 5'} note={`n = ${m.overall.n}`}/>
    <Kpi label="CSAT" value={m.overall.csat==null?'—':m.overall.csat+'%'} note="Share rating 4 or 5"/>
    <Kpi label="NPS" value={m.nps.score==null?'—':m.nps.score} note={`${m.nps.promoters} promoters · ${m.nps.detractors} detractors`}/>
    <Kpi label="Open feedback cases" value={data.openCases} note={`${data.resolvedCases} resolved`} tone={data.openCases?'warn':undefined}/>
    <Kpi label="Reviews awaiting approval" value={data.pendingReviews} note={`${data.publishedReviews} published`}/>
   </div>
   <Sample m={m}/>
   <div className="si-grid2">
    <div className="si-card"><h3>Responses over time</h3>{data.trend.length?<div className="si-trend" role="img" aria-label="Responses per day">{data.trend.slice(-30).map(t=><div key={t.day} className="si-trend-col" title={`${day(t.day)}: ${t.n} responses, average ${fmt(t.average)}`}><em>{t.n}</em><span style={{height:Math.max(6,t.n/max*100)+'%'}}/><small>{day(t.day).replace(/ \d{4}$/,'')}</small></div>)}</div>:<p className="si-muted">No responses in this period.</p>}</div>
    <div className="si-card"><h3>Experience ratings</h3><Bars rows={m.categories.filter(c=>c.n)} empty="No category ratings yet."/></div>
    <div className="si-card"><h3>By trip</h3>{data.trips.length?<ul className="si-rows">{data.trips.slice(0,8).map(t=><li key={t.title}><span>{t.title}</span><span className="si-num">{fmt(t.average)} ★</span><small>n {t.n}</small></li>)}</ul>:<p className="si-muted">No trips yet.</p>}</div>
    <div className="si-card"><h3>Needs attention</h3>{data.urgent.length?<ul className="si-rows">{data.urgent.map(c=><li key={c.id}><span className={'si-pill is-'+c.priority}>{c.priority}</span><span>{c.reason}</span><small>{deptLabel(c.department)}</small></li>)}</ul>:<p className="si-muted">No urgent or high-priority cases.</p>}<button type="button" className="si-btn" onClick={()=>go('Feedback & Issues')}>Open feedback cases</button></div>
   </div>
  </>}
 </section>;
}
function Bars({rows,empty}:{rows:{id:string;n:number;average:number|null;na?:number}[];empty:string}){const label=(id:string)=>({booking:'Booking & communication',pretrip:'Pre-trip information',guide:'Guide / coordinator',hospitality:'Community hospitality',activities:'Activities',food:'Food',transport:'Transport',accommodation:'Accommodation',cleanliness:'Cleanliness & comfort',value:'Value for money',welcomed:'Felt welcomed',learning:'Learned about local life',benefit:'Benefits the community',respect:'Respectful & responsible'} as Record<string,string>)[id]||id;
 return rows.length?<ul className="si-bars">{rows.map(r=><li key={r.id}><span>{label(r.id)}</span><span className="si-track"><span style={{width:((r.average||0)/5*100)+'%'}} className={(r.average||0)<3?'is-low':''}/></span><span className="si-num">{fmt(r.average)}</span><small>n {r.n}{r.na?` · ${r.na} N/A`:''}</small></li>)}</ul>:<p className="si-muted">{empty}</p>;}

function QrDialog({d,onClose}:{d:Departure;onClose:()=>void}){
 const url=`${location.origin.includes('office.')?'https://planner.localalike.com/site':location.origin+'/site'}/survey/s/${d.shareToken}`;
 const svg=useMemo(()=>qrSvg(drawQr(url,QR_DEFAULT),QR_LOGO_PATH,1200),[url]);
 const download=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));a.download=`survey-${d.tripSlug}-${d.startDate}.svg`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
 const [copied,setCopied]=useState(false);
 return <RecordPopup onClose={onClose} className="si-popup si-qrpop"><RecordPopupHeader><DialogTitle>{d.tripTitle}</DialogTitle><DialogDescription>{day(d.startDate)} · group survey, anonymous</DialogDescription></RecordPopupHeader>
  <div className="si-qr" dangerouslySetInnerHTML={{__html:svg}}/>
  <p className="si-muted si-center">Travellers scan this to answer. The link carries no booking or personal details.</p>
  <div className="si-actions"><button type="button" className="si-btn is-primary" onClick={download}><Download size={15}/>Download QR</button><button type="button" className="si-btn" onClick={()=>{void navigator.clipboard.writeText(url).then(()=>setCopied(true));}}><Copy size={15}/>{copied?'Copied':'Copy link'}</button></div>
 </RecordPopup>;
}
function DeparturesTab({can,toast}:{can:Caps;toast:(s:string)=>void}){
 const {data,error,load,setData}=useLoad<{departures:Departure[];templates:{id:string;name:string;current:number}[]}>('/api/surveys?view=departures');
 const [q,setQ]=useState(''),[filter,setFilter]=useState('all'),[qr,setQr]=useState<Departure|null>(null),[adding,setAdding]=useState(false);
 const list=(data?.departures||[]).filter(d=>(filter==='all'||d.state===filter)&&(!q||(d.tripTitle+' '+d.community).toLowerCase().includes(q.toLowerCase())));
 const change=async(d:Departure,c:Record<string,unknown>,msg:string)=>{try{await post({action:'update-departure',id:d.id,change:c});toast(msg);await load();}catch(e){toast(e instanceof Error?e.message:'Could not save.');}};
 const counts=(s:string)=>(data?.departures||[]).filter(d=>s==='all'||d.state===s).length;
 return <section className="si-section">
  <div className="si-bar"><div className="si-seg" role="group" aria-label="Status">{[['all','All'],['active','Collecting'],['hidden','Upcoming'],['closed','Closed'],['disabled','Cancelled']].map(([k,l])=><button key={k} type="button" aria-pressed={filter===k} onClick={()=>setFilter(k)}>{l} <span>{counts(k)}</span></button>)}</div>
   <input className="si-input" type="search" placeholder="Search trips" aria-label="Search trips" value={q} onChange={e=>setQ(e.target.value)}/>
   {can.editOperations&&<button type="button" className="si-btn is-primary" onClick={()=>setAdding(true)}><Plus size={15}/>Add departure</button>}</div>
  <p className="si-muted">A survey opens at 00:00 Bangkok time on the trip date and stays open for the template&apos;s collection period after the last day. Bookings create their departure survey automatically.</p>
  <Err error={error} retry={load}/>
  {data&&!list.length&&<p className="si-empty">No departure surveys match.</p>}
  <ul className="si-list">{list.map(d=><li key={d.id} className="si-item">
   <div className="si-item-main"><strong>{d.tripTitle}</strong><span>{day(d.startDate)}{d.endDate!==d.startDate?' – '+day(d.endDate):''}{d.community?' · '+d.community:''}</span><small>{d.state==='hidden'?'Opens '+day(d.opensOn):d.state==='active'?'Open until '+day(d.closesAfter):d.manual?'Closed manually':STATE_LABEL[d.state]}{d.templateOverride?' · template set by Marketing':''}</small></div>
   <span className={'si-pill is-'+d.state}>{STATE_LABEL[d.state]}</span>
   <div className="si-stat"><strong>{d.responses}</strong><small>{d.identified} identified{d.eligible?` of ${d.eligible}`:''}</small></div>
   <div className="si-stat"><strong>{fmt(d.average)}</strong><small>average</small></div>
   <div className="si-actions">
    {d.shareToken&&<button type="button" className="si-btn" onClick={()=>setQr(d)}><QrCode size={15}/>Show QR</button>}
    {can.editOperations&&!d.cancelled&&(d.state==='active'?<button type="button" className="si-btn" onClick={()=>void change(d,{manual:'closed'},'Survey closed')}>Close</button>:d.manual?<button type="button" className="si-btn" onClick={()=>void change(d,{manual:''},'Survey follows trip dates again')}>Use trip dates</button>:<button type="button" className="si-btn" onClick={()=>void change(d,{manual:'open'},'Survey opened')}>Open now</button>)}
    {can.editMarketing&&data?.templates.length?<select className="si-input" aria-label="Survey template" value={d.templateId} onChange={e=>void change(d,{templateId:e.target.value},'Template changed for new responses')}>{data.templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>:null}
   </div></li>)}</ul>
  {qr&&<QrDialog d={qr} onClose={()=>setQr(null)}/>}
  {adding&&<AddDeparture onClose={()=>setAdding(false)} onSaved={d=>{setAdding(false);toast('Departure survey ready');setData(x=>x);void load();setQr(null);void d;}}/>}
 </section>;
}
function AddDeparture({onClose,onSaved}:{onClose:()=>void;onSaved:(d:Departure)=>void}){
 const [f,setF]=useState({tripTitle:'',tripSlug:'',startDate:'',endDate:'',community:'',kind:'private-tour'}),[err,setErr]=useState('');
 const slug=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);
 return <RecordPopup onClose={onClose} className="si-popup"><RecordPopupHeader><DialogTitle>Add departure survey</DialogTitle><DialogDescription>For private, corporate or event groups without a website booking.</DialogDescription></RecordPopupHeader>
  <form className="si-form" onSubmit={async e=>{e.preventDefault();try{const r=await post<{departure:Departure}>({action:'create-departure',...f,tripSlug:f.tripSlug||slug(f.tripTitle)});onSaved(r.departure);}catch(x){setErr(x instanceof Error?x.message:'Could not save.');}}}>
   <label><span>Trip or group name</span><input className="si-input" required value={f.tripTitle} onChange={e=>setF({...f,tripTitle:e.target.value})}/></label>
   <div className="si-two"><label><span>First day</span><DateInput className="si-input" type="date" required value={f.startDate} onChange={e=>setF({...f,startDate:e.target.value})}/></label><label><span>Last day</span><DateInput className="si-input" type="date" value={f.endDate} onChange={e=>setF({...f,endDate:e.target.value})}/></label></div>
   <label><span>Community</span><input className="si-input" value={f.community} onChange={e=>setF({...f,community:e.target.value})}/></label>
   <label><span>Type</span><select className="si-input" value={f.kind} onChange={e=>setF({...f,kind:e.target.value})}><option value="join-tour">Join tour</option><option value="private-tour">Private tour</option><option value="corporate-csr">Corporate & CSR</option><option value="community">Community experience</option><option value="event">Event & exhibition</option></select></label>
   {err&&<p className="si-error" role="alert">{err}</p>}
   <div className="si-actions"><button type="button" className="si-btn" onClick={onClose}>Cancel</button><button className="si-btn is-primary">Create survey</button></div>
  </form></RecordPopup>;
}

function useFilters(){const [f,setF]=useState({from:'',to:'',template:'',language:'',source:'',by:'trip'});const qs=Object.entries(f).filter(([,v])=>v).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');return {f,setF,qs};}
function Filters({f,setF,templates,groupBy}:{f:ReturnType<typeof useFilters>['f'];setF:(v:ReturnType<typeof useFilters>['f'])=>void;templates?:Tpl[];groupBy?:boolean}){
 return <div className="si-filters">
  <label><span>From</span><DateInput className="si-input" type="date" value={f.from} onChange={e=>setF({...f,from:e.target.value})}/></label>
  <label><span>To</span><DateInput className="si-input" type="date" value={f.to} onChange={e=>setF({...f,to:e.target.value})}/></label>
  {templates&&<label><span>Template</span><select className="si-input" value={f.template} onChange={e=>setF({...f,template:e.target.value})}><option value="">All templates</option>{templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
  <label><span>Language</span><select className="si-input" value={f.language} onChange={e=>setF({...f,language:e.target.value})}><option value="">All</option><option value="en">English</option><option value="th">Thai</option></select></label>
  <label><span>Source</span><select className="si-input" value={f.source} onChange={e=>setF({...f,source:e.target.value})}><option value="">All</option><option value="personal">Personal link</option><option value="group">Group QR / link</option></select></label>
  {groupBy&&<label><span>Compare by</span><select className="si-input" value={f.by} onChange={e=>setF({...f,by:e.target.value})}><option value="trip">Tour</option><option value="departure">Departure</option><option value="community">Community</option><option value="template">Template version</option><option value="language">Language</option><option value="source">Source</option></select></label>}
 </div>;
}
function ResponsesTab({can}:{can:Caps}){
 const {f,setF,qs}=useFilters();const {data,error,load}=useLoad<{responses:Response[];templates:Tpl[]}>('/api/surveys?view=responses&'+qs);
 const [open,setOpen]=useState<Response|null>(null);
 return <section className="si-section">
  <Filters f={f} setF={setF} templates={data?.templates}/>
  <div className="si-bar"><span className="si-muted">{data?`${data.responses.length} responses`:''}</span>{can.editMarketing&&<a className="si-btn" href={'/api/surveys?view=export&'+qs}><Download size={15}/>Export CSV</a>}</div>
  <Err error={error} retry={load}/>
  {data&&!data.responses.length&&<p className="si-empty">No responses for these filters.</p>}
  <ul className="si-list">{data?.responses.map(r=><li key={r.id}><button type="button" className="si-item is-button" onClick={()=>setOpen(r)}>
   <div className="si-item-main"><strong>{r.tripTitle}</strong><span>{day(r.startDate)} · {r.identified?'Identified traveller':'Anonymous (group)'} · {r.language.toUpperCase()}</span><small>Submitted {day(r.submittedAt)}</small></div>
   <div className="si-stat"><strong>{String(r.answers.overall??'—')}</strong><small>overall</small></div><div className="si-stat"><strong>{String(r.answers.nps??'—')}</strong><small>NPS</small></div></button></li>)}</ul>
  {open&&<RecordPopup onClose={()=>setOpen(null)} className="si-popup"><RecordPopupHeader><DialogTitle>{open.tripTitle}</DialogTitle><DialogDescription>{day(open.startDate)} · {open.templateId} v{open.version} · {open.identified?'identified':'anonymous'}</DialogDescription></RecordPopupHeader>
   <dl className="si-answers">{Object.entries(open.answers).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{typeof v==='object'?Object.entries(v as Record<string,unknown>).map(([a,b])=>`${a}: ${b==='na'?'N/A':b}`).join(' · ')||'—':String(v)}</dd></div>)}</dl>
  </RecordPopup>}
 </section>;
}
function PerformanceTab(){
 const {f,setF,qs}=useFilters();const {data,error,load}=useLoad<{metrics:Metrics;groups:({name:string}&Metrics)[];versions:string[];mixed:boolean}>('/api/surveys?view=performance&'+qs);
 const m=data?.metrics;
 return <section className="si-section">
  <Filters f={f} setF={setF} groupBy/>
  <Err error={error} retry={load}/>
  {m&&data&&<>
   <div className="si-kpis"><Kpi label="Completed responses" value={m.responses} note={m.partial?`${m.partial} partial, not counted`:undefined}/><Kpi label="Average satisfaction" value={fmt(m.overall.average)} note={`n = ${m.overall.n}`}/><Kpi label="CSAT" value={m.overall.csat==null?'—':m.overall.csat+'%'}/><Kpi label="NPS" value={m.nps.score==null?'—':m.nps.score} note={`n = ${m.nps.n}`}/></div>
   <Sample m={m}/>{data.mixed&&<p className="si-note"><TriangleAlert size={15}/>These responses come from {data.versions.length} template versions. Standard questions are comparable; filter by template to compare custom questions.</p>}
   <div className="si-grid2"><div className="si-card"><h3>Experience ratings</h3><Bars rows={m.categories.filter(c=>c.n)} empty="No ratings yet."/></div><div className="si-card"><h3>Community perceptions</h3><p className="si-muted">Traveller perceptions, not measured impact.</p><Bars rows={m.community.filter(c=>c.n)} empty="No answers yet."/></div></div>
   <div className="si-card"><h3>Comparison</h3><div className="si-table" role="table"><div role="row" className="si-th"><span role="columnheader">Name</span><span role="columnheader">Responses</span><span role="columnheader">Average</span><span role="columnheader">CSAT</span><span role="columnheader">NPS</span></div>{data.groups.map(g=><div role="row" key={g.name}><span role="cell">{g.name}{g.small&&<em className="si-small"> small sample</em>}</span><span role="cell">{g.responses}</span><span role="cell">{fmt(g.overall.average)}</span><span role="cell">{g.overall.csat==null?'—':g.overall.csat+'%'}</span><span role="cell">{g.nps.score??'—'}</span></div>)}</div></div>
  </>}
 </section>;
}

function CasesTab({can,toast}:{can:Caps;toast:(s:string)=>void}){
 const {data,error,load}=useLoad<{cases:Case[];routing:Record<string,string>;defaults:Record<string,string>;meta:Meta}>('/api/surveys?view=cases');
 const [status,setStatus]=useState('open'),[open,setOpen]=useState<Case|null>(null),[routing,setRouting]=useState(false);
 const groups:[string,string,(c:Case)=>boolean][]=[['open','Open',c=>!['resolved','verified','closed'].includes(c.status)],['urgent','Urgent & high',c=>c.priority!=='normal'&&!['resolved','verified','closed'].includes(c.status)],['resolved','Resolved',c=>['resolved','verified'].includes(c.status)],['closed','Closed',c=>c.status==='closed'],['all','All',()=>true]];
 const test=groups.find(g=>g[0]===status)![2];const list=(data?.cases||[]).filter(test);
 return <section className="si-section">
  <div className="si-bar"><div className="si-seg" role="group" aria-label="Status">{groups.map(([k,l,t])=><button key={k} type="button" aria-pressed={status===k} onClick={()=>setStatus(k)}>{l} <span>{(data?.cases||[]).filter(t).length}</span></button>)}</div>{can.editMarketing&&<button type="button" className="si-btn" onClick={()=>setRouting(true)}>Routing rules</button>}</div>
  <Err error={error} retry={load}/>
  {data&&!list.length&&<p className="si-empty">No feedback cases here.</p>}
  <ul className="si-list">{list.map(c=><li key={c.id}><button type="button" className="si-item is-button" onClick={()=>setOpen(c)}>
   <span className={'si-pill is-'+c.priority}>{c.priority}</span>
   <div className="si-item-main"><strong>{c.reason}</strong><span>{c.tripTitle} · {day(c.startDate||'')}</span><small>{deptLabel(c.department)}{c.owner?' · '+c.owner:''}{c.due?' · due '+day(c.due):''}{c.requestId?' · '+c.requestId:''}</small></div>
   <span className="si-pill">{CASE_LABEL[c.status]}</span></button></li>)}</ul>
  {open&&<CaseDialog can={can} c={open} onClose={()=>setOpen(null)} onSaved={async(msg)=>{toast(msg);setOpen(null);await load();}}/>}
  {routing&&data&&<RoutingDialog routing={data.routing} meta={data.meta} onClose={()=>setRouting(false)} onSaved={async()=>{toast('Routing saved');setRouting(false);await load();}}/>}
 </section>;
}
function CaseDialog({c,can,onClose,onSaved}:{c:Case;can:Caps;onClose:()=>void;onSaved:(m:string)=>void}){const mayEdit=mayEditCase(can,c.department);
 const [f,setF]=useState({status:c.status,owner:c.owner,due:c.due,priority:c.priority,department:c.department,resolution:c.resolution,note:''}),[err,setErr]=useState(''),[contact,setContact]=useState<Record<string,string>|null>(null);
 const save=async()=>{try{await post({action:'update-case',change:{id:c.id,expectedRevision:c.revision,...f,status:f.status!==c.status?f.status:undefined,department:f.department!==c.department?f.department:undefined}});onSaved('Case saved');}catch(e){setErr(e instanceof Error?e.message:'Could not save.');}};
 return <RecordPopup onClose={onClose} className="si-popup"><RecordPopupHeader><DialogTitle>{c.reason}</DialogTitle><DialogDescription>{c.tripTitle} · {day(c.startDate||'')} · from response {c.responseId}</DialogDescription></RecordPopupHeader>
  <div className="si-form">
   <div className="si-two"><label><span>Status</span><select className="si-input" value={f.status} onChange={e=>setF({...f,status:e.target.value})}>{Object.entries(CASE_LABEL).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><label><span>Priority</span><select className="si-input" value={f.priority} onChange={e=>setF({...f,priority:e.target.value})}><option value="urgent">Urgent</option><option value="high">High</option><option value="normal">Normal</option></select></label></div>
   <div className="si-two"><label><span>Owner (email)</span><input className="si-input" type="email" value={f.owner} onChange={e=>setF({...f,owner:e.target.value})}/></label><label><span>Deadline</span><DateInput className="si-input" type="date" value={f.due} onChange={e=>setF({...f,due:e.target.value})}/></label></div>
   <label><span>Department</span><select className="si-input" value={f.department} onChange={e=>setF({...f,department:e.target.value})}>{DEPT.map(d=><option key={d} value={d}>{deptLabel(d)}</option>)}</select></label>
   <label><span>Resolution summary</span><textarea className="si-input" rows={3} value={f.resolution} onChange={e=>setF({...f,resolution:e.target.value})}/></label>
   <label><span>Add note</span><textarea className="si-input" rows={2} value={f.note} onChange={e=>setF({...f,note:e.target.value})}/></label>
   <div className="si-contact">{c.contactOk?(contact?<p>{[contact.name,contact.email,contact.phone,contact.preferred&&'prefers '+contact.preferred].filter(Boolean).join(' · ')}</p>:<button type="button" className="si-btn" onClick={async()=>{try{setContact((await call<{contact:Record<string,string>}>('/api/surveys?view=case-contact&id='+c.id)).contact||{});}catch(e){setErr(e instanceof Error?e.message:'');}}}>Show contact details</button>):<p className="si-muted"><ShieldCheck size={14}/> The customer did not ask to be contacted. Do not contact them about this feedback.</p>}</div>
   {mayEdit&&!c.requestId&&<button type="button" className="si-btn" onClick={async()=>{try{const r=await post<{case:Case}>({action:'case-request',id:c.id});onSaved('Request '+r.case.requestId+' sent to '+deptLabel(c.department));}catch(e){setErr(e instanceof Error?e.message:'Could not create the request.');}}}>Send request to {deptLabel(c.department)}</button>}
   <ol className="si-history">{c.history.slice().reverse().map((h,i)=><li key={i}><strong>{h.action}</strong><span>{h.actor} · {day(h.at)}</span>{h.note&&<p>{h.note}</p>}</li>)}</ol>
   {err&&<p className="si-error" role="alert">{err}</p>}
   <div className="si-actions"><button type="button" className="si-btn" onClick={onClose}>Cancel</button>{mayEdit&&<button type="button" className="si-btn is-primary" onClick={()=>void save()}>Save case</button>}</div>
  </div></RecordPopup>;
}
function RoutingDialog({routing,meta,onClose,onSaved}:{routing:Record<string,string>;meta:Meta;onClose:()=>void;onSaved:()=>void}){
 const [r,setR]=useState(routing),[err,setErr]=useState('');const names:Record<string,string>={overall:'Overall dissatisfaction',contact:'Contact requested',...Object.fromEntries(meta.issues.map(i=>[i.id,i.text.en]))};
 return <RecordPopup onClose={onClose} className="si-popup"><RecordPopupHeader><DialogTitle>Feedback routing</DialogTitle><DialogDescription>Which department receives each kind of low rating or issue.</DialogDescription></RecordPopupHeader>
  <div className="si-form">{Object.keys(r).map(k=><label key={k} className="si-route"><span>{names[k]||k}</span><select className="si-input" value={r[k]} onChange={e=>setR({...r,[k]:e.target.value})}>{DEPT.map(d=><option key={d} value={d}>{deptLabel(d)}</option>)}</select></label>)}
   {err&&<p className="si-error" role="alert">{err}</p>}
   <div className="si-actions"><button type="button" className="si-btn" onClick={onClose}>Cancel</button><button type="button" className="si-btn is-primary" onClick={async()=>{try{await post({action:'save-routing',routing:r});onSaved();}catch(e){setErr(e instanceof Error?e.message:'');}}}>Save routing</button></div></div></RecordPopup>;
}

function ReviewsTab({can,toast}:{can:Caps;toast:(s:string)=>void}){
 const {data,error,load}=useLoad<{reviews:Review[];meta:Meta}>('/api/surveys?view=reviews');
 const [status,setStatus]=useState('pending'),[q,setQ]=useState(''),[open,setOpen]=useState<Review|null>(null);
 const states=['pending','needs-review','approved','published','rejected','withdrawn','archived'];
 const list=(data?.reviews||[]).filter(r=>r.status===status&&(!q||(r.text+' '+r.tripTitle+' '+r.name).toLowerCase().includes(q.toLowerCase())));
 return <section className="si-section">
  {!can.owner&&<p className="si-note"><ShieldCheck size={15}/>Only an Admin can approve or publish public reviews. You can prepare placements, flag reviews or reject them.</p>}
  <div className="si-bar"><div className="si-seg" role="group" aria-label="Review status">{states.map(s=><button key={s} type="button" aria-pressed={status===s} onClick={()=>setStatus(s)}>{REVIEW_LABEL[s]} <span>{(data?.reviews||[]).filter(r=>r.status===s).length}</span></button>)}</div><input className="si-input" type="search" placeholder="Search reviews" aria-label="Search reviews" value={q} onChange={e=>setQ(e.target.value)}/></div>
  <Err error={error} retry={load}/>
  {data&&!list.length&&<p className="si-empty">No reviews in {REVIEW_LABEL[status].toLowerCase()}.</p>}
  <ul className="si-cards">{list.map(r=><li key={r.id}><button type="button" className="si-review" onClick={()=>setOpen(r)}>
   {r.media[0]&&<span className="si-review-media">{r.media[0].kind==='image'?<img src={'/api/surveys?view=media&id='+r.media[0].id} alt="" loading="lazy"/>:<span className="si-video">▶ Video</span>}{r.media.length>1&&<em>+{r.media.length-1}</em>}</span>}
   <span className="si-review-body"><span className="si-stars">{r.rating?'★'.repeat(r.rating):''}</span><span className="si-quote">{r.text}</span><small>{r.displayName==='anonymous'?'Anonymous':r.name}{r.location?', '+r.location:''} · {r.tripTitle}</small></span></button></li>)}</ul>
  {open&&<ReviewDialog r={open} can={can} meta={data!.meta} onClose={()=>setOpen(null)} onSaved={async(m)=>{toast(m);setOpen(null);await load();}}/>}
 </section>;
}
function ReviewDialog({r,can,meta,onClose,onSaved}:{r:Review;can:Caps;meta:Meta;onClose:()=>void;onSaved:(m:string)=>void}){
 const live=r.consents.filter(c=>!c.withdrawnAt).map(c=>c.type);const mediaOk=live.includes('media')&&live.includes('rights');
 const [media,setMedia]=useState<string[]>(r.approvedMedia.length?r.approvedMedia:mediaOk?r.media.map(m=>m.id):[]),[places,setPlaces]=useState<string[]>(r.placements.length?r.placements:['trip']),[err,setErr]=useState(''),[history,setHistory]=useState<{at:string;actor:string;action:string}[]|null>(null),[preview,setPreview]=useState(false),[note,setNote]=useState('');
 const act=async(action:string,extra:Record<string,unknown>={},msg='Saved')=>{try{await post({action:'review',decision:{action,id:r.id,expectedRevision:r.revision,mediaIds:media,placements:places,note,...extra}});onSaved(msg);}catch(e){setErr(e instanceof Error?e.message:'Could not save.');}};
 const toggle=(list:string[],v:string)=>list.includes(v)?list.filter(x=>x!==v):[...list,v];
 const changed=r.approvedHash&&r.approvedHash!==r.versionHash;
 return <RecordPopup onClose={onClose} className="si-popup si-reviewpop"><RecordPopupHeader><DialogTitle>{r.displayName==='anonymous'?'Anonymous':r.name}{r.location?', '+r.location:''}</DialogTitle><DialogDescription>{r.tripTitle}{r.community?' · '+r.community:''} · submitted {day(r.createdAt)} · {REVIEW_LABEL[r.status]}</DialogDescription></RecordPopupHeader>
  <div className="si-form">
   {changed&&<p className="si-note"><TriangleAlert size={15}/>This review changed after approval. It is hidden until it is approved again.</p>}
   {r.rating!=null&&<p className="si-stars">{'★'.repeat(r.rating)}{'☆'.repeat(5-r.rating)} <small>{r.showRating?'customer allows showing the rating':'rating not to be shown'}</small></p>}
   <blockquote className="si-full">{r.text}</blockquote>
   {r.media.length>0&&<><h4>Media {mediaOk?'':'— no media consent, cannot be shown'}</h4><ul className="si-media">{r.media.map(m=><li key={m.id}><label>{m.kind==='image'?<img src={'/api/surveys?view=media&id='+m.id} alt=""/>:<video src={'/api/surveys?view=media&id='+m.id} controls preload="metadata"/>}<span><input type="checkbox" disabled={!mediaOk||!can.owner} checked={media.includes(m.id)} onChange={()=>setMedia(toggle(media,m.id))}/> Show</span></label></li>)}</ul></>}
   <h4>Where it may appear</h4><div className="si-chips">{meta.placements.map(p=><button key={p} type="button" aria-pressed={places.includes(p)} onClick={()=>setPlaces(toggle(places,p))}>{({trip:'Trip page',home:'Home page',stories:'Stories',community:'Community page',product:'Product page'} as Record<string,string>)[p]||p}</button>)}</div>
   <h4>Consent evidence</h4><ul className="si-consent">{r.consents.map((c,i)=><li key={i}><ShieldCheck size={14}/>{c.type} · wording {c.wordingVersion} · {day(c.grantedAt)}{c.withdrawnAt?' · withdrawn '+day(c.withdrawnAt):''}</li>)}</ul>
   {r.approvedBy&&<p className="si-muted">Approved by {r.approvedBy} on {day(r.approvedAt)}{r.publishedAt?' · published '+day(r.publishedAt):''}</p>}
   <button type="button" className="si-btn" onClick={()=>setPreview(!preview)}><Eye size={15}/>{preview?'Hide preview':'Preview on website'}</button>
   {preview&&<figure className="si-preview"><div className="si-preview-media">{r.media.filter(m=>media.includes(m.id)).map(m=>m.kind==='image'?<img key={m.id} src={'/api/surveys?view=media&id='+m.id} alt=""/>:<span key={m.id} className="si-video">▶</span>)}</div>{r.showRating&&r.rating?<span className="si-stars">{'★'.repeat(r.rating)}</span>:null}<blockquote>“{r.text.length>260?r.text.slice(0,260)+'… Read more':r.text}”</blockquote><figcaption>— {r.displayName==='anonymous'?'Anonymous traveller':r.name}{r.location?', '+r.location:''}</figcaption></figure>}
   <button type="button" className="si-link" onClick={async()=>setHistory((await call<{history:{at:string;actor:string;action:string}[]}>('/api/surveys?view=review-history&id='+r.id)).history)}>Show history</button>
   {history&&<ol className="si-history">{history.map((h,i)=><li key={i}><strong>{h.action.replace('review.','')}</strong><span>{h.actor} · {day(h.at)}</span></li>)}</ol>}
   <label><span>Internal note (never shown to the customer)</span><input className="si-input" value={note} onChange={e=>setNote(e.target.value)}/></label>
   {err&&<p className="si-error" role="alert">{err}</p>}
   {r.status!=='withdrawn'&&can.editMarketing&&<div className="si-actions si-wrap">
    {can.owner&&<><button type="button" className="si-btn is-primary" onClick={()=>void act('publish',{},'Approved and published')}>Approve & publish</button><button type="button" className="si-btn" onClick={()=>void act('approve',{},'Approved for later')}>Approve for later</button>{(r.status==='published'||r.status==='approved')&&<button type="button" className="si-btn" onClick={()=>void act('feature',{featured:!r.featured},r.featured?'No longer featured':'Featured')}><Star size={15}/>{r.featured?'Unfeature':'Feature'}</button>}</>}
    {r.status==='published'&&<button type="button" className="si-btn" onClick={()=>void act('unpublish',{},'Unpublished')}>Unpublish</button>}
    {!can.owner&&<button type="button" className="si-btn is-primary" onClick={()=>void act('organise',{},'Placements saved for an Admin')}>Save suggested placements</button>}
    {r.status!=='needs-review'&&<button type="button" className="si-btn" onClick={()=>void act('needs-review',{},'Marked for review')}>Needs review</button>}
    {r.status!=='rejected'&&<button type="button" className="si-btn" onClick={()=>void act('reject',{},'Rejected')}>Reject</button>}
    <button type="button" className="si-btn" onClick={()=>void act('archive',{},'Archived')}>Archive</button>
   </div>}
  </div></RecordPopup>;
}

function TemplatesTab({can,toast}:{can:Caps;toast:(s:string)=>void}){
 const {data,error,load}=useLoad<{templates:Tpl[];meta:Meta}>('/api/surveys?view=templates');
 const [open,setOpen]=useState<Tpl|null>(null),[archived,setArchived]=useState(false);
 const list=(data?.templates||[]).filter(t=>archived?t.status==='archived':t.status!=='archived');
 const dup=async(t:Tpl)=>{try{await post({action:'save-template',duplicateOf:t.id,expectedRevision:0});toast('Template duplicated');await load();}catch(e){toast(e instanceof Error?e.message:'');}};
 return <section className="si-section">
  <div className="si-bar"><div className="si-seg" role="group" aria-label="Templates"><button type="button" aria-pressed={!archived} onClick={()=>setArchived(false)}>Active</button><button type="button" aria-pressed={archived} onClick={()=>setArchived(true)}>Archived</button></div></div>
  <p className="si-muted">Standard questions keep the same wording, ids and scales across every template so results stay comparable. Add custom questions for each project; they are reported separately.</p>
  <Err error={error} retry={load}/>
  <ul className="si-cards">{list.map(t=>{const v=t.versions.find(x=>x.version===t.current)!;const custom=v.questions.filter(q=>!q.standard).length;return <li key={t.id} className="si-tpl"><div><strong>{t.name}{t.master&&<span className="si-pill is-active">Master</span>}</strong><small>Version {t.current} · {v.questions.length} questions · {custom} custom · collects {v.collectDays} days{v.publicReviews?' · public reviews':''}</small></div><div className="si-actions"><button type="button" className="si-btn" onClick={()=>setOpen(t)}>{can.editMarketing?'Edit':'View'}</button>{can.editMarketing&&<button type="button" className="si-btn" onClick={()=>void dup(t)}><Copy size={15}/>Duplicate</button>}</div></li>;})}</ul>
  {open&&data&&<Builder t={open} meta={data.meta} can={can} onClose={()=>setOpen(null)} onSaved={async(m)=>{toast(m);setOpen(null);await load();}}/>}
 </section>;
}
const TYPE_LABEL:Record<string,string>={emoji5:'Emoji scale',rating5:'Star rating',agree5:'Agreement',nps:'Recommendation 0–10',group:'Rating group',single:'Single choice',multi:'Multiple choice',short:'Short answer',long:'Long answer',date:'Date',section:'Section heading'};
function Builder({t,meta,can,onClose,onSaved}:{t:Tpl;meta:Meta;can:Caps;onClose:()=>void;onSaved:(m:string)=>void}){
 const v=t.versions.find(x=>x.version===t.current)!;
 const [name,setName]=useState(t.name),[qs,setQs]=useState<Question[]>(v.questions),[days,setDays]=useState(v.collectDays),[reviews,setReviews]=useState(v.publicReviews),[err,setErr]=useState(''),[device,setDevice]=useState<'mobile'|'desktop'>('mobile'),[lang,setLang]=useState<'en'|'th'>('en'),[drag,setDrag]=useState<number|null>(null),[addCustom,setAddCustom]=useState(false);
 const ro=!can.editMarketing;
 const unused=meta.standard.filter(s=>!qs.some(q=>q.id===s.id));
 const move=(from:number,to:number)=>{const n=[...qs];const [x]=n.splice(from,1);n.splice(to,0,x);setQs(n);};
 const save=async(extra:Record<string,unknown>={},msg='Template saved as a new version')=>{try{await post({action:'save-template',id:t.id,expectedRevision:t.revision,name,questions:qs,collectDays:days,publicReviews:reviews,...extra});onSaved(msg);}catch(e){setErr(e instanceof Error?e.message:'Could not save.');}};
 return <RecordPopup onClose={onClose} className="si-popup si-builder"><RecordPopupHeader><DialogTitle>{t.name}</DialogTitle><DialogDescription>Version {t.current} · edited {day(t.updatedAt)} by {t.updatedBy}. Saving creates a new version; earlier responses keep theirs.</DialogDescription></RecordPopupHeader>
  <div className="si-build">
   <div className="si-build-edit">
    <div className="si-two"><label><span>Name</span><input className="si-input" disabled={ro} value={name} onChange={e=>setName(e.target.value)}/></label><label><span>Collect for (days after the last trip day)</span><input className="si-input" type="number" min={1} max={60} disabled={ro} value={days} onChange={e=>setDays(Number(e.target.value))}/></label></div>
    <label className="si-checkrow"><input type="checkbox" disabled={ro} checked={reviews} onChange={e=>setReviews(e.target.checked)}/> Offer the optional public review step after the survey</label>
    <ol className="si-qlist">{qs.map((q,i)=><li key={q.id} draggable={!ro} onDragStart={()=>setDrag(i)} onDragOver={e=>e.preventDefault()} onDrop={()=>{if(drag!=null)move(drag,i);setDrag(null);}} className={q.standard?'is-standard':''}>
     {!ro&&<GripVertical size={16} aria-hidden className="si-grip"/>}
     <div className="si-q"><strong>{q.text.en}</strong><small>{TYPE_LABEL[q.type]}{q.standard?' · standard':' · custom'}{q.required?' · required':''}{q.when?' · conditional':''}{q.sensitive?' · sensitive':''}</small>
      {q.type==='group'&&q.standard&&!ro&&<div className="si-chips">{(meta.standard.find(s=>s.id===q.id)?.items||[]).map(it=><button key={it.id} type="button" aria-pressed={!!q.items?.some(x=>x.id===it.id)} onClick={()=>setQs(qs.map(x=>x.id!==q.id?x:{...x,items:x.items?.some(y=>y.id===it.id)?x.items.filter(y=>y.id!==it.id):[...(x.items||[]),it]}))}>{it.text.en}</button>)}</div>}</div>
     {!ro&&<div className="si-qact">{i>0&&<button type="button" className="si-icon" aria-label="Move up" onClick={()=>move(i,i-1)}>↑</button>}<label className="si-mini"><input type="checkbox" checked={!!q.required} onChange={e=>setQs(qs.map(x=>x.id===q.id?{...x,required:e.target.checked}:x))}/>Required</label><button type="button" className="si-icon" aria-label={'Remove '+q.text.en} onClick={()=>setQs(qs.filter(x=>x.id!==q.id))}><Trash2 size={15}/></button></div>}
    </li>)}</ol>
    {!ro&&<div className="si-actions si-wrap">{unused.length>0&&<select className="si-input" aria-label="Add a standard question" value="" onChange={e=>{const s=meta.standard.find(x=>x.id===e.target.value);if(s)setQs([...qs,s]);}}><option value="">+ Add standard question</option>{unused.map(s=><option key={s.id} value={s.id}>{s.text.en}</option>)}</select>}<button type="button" className="si-btn" onClick={()=>setAddCustom(true)}><Plus size={15}/>Custom question</button></div>}
    {addCustom&&<CustomQuestion onAdd={q=>{setQs([...qs,q]);setAddCustom(false);}} onCancel={()=>setAddCustom(false)} taken={qs.map(q=>q.id)}/>}
    <details className="si-versions"><summary>Version history ({t.versions.length})</summary><ul>{t.versions.slice().reverse().map(x=><li key={x.version}>Version {x.version} · {x.questions.length} questions · {day(x.createdAt)} · {x.createdBy}</li>)}</ul></details>
   </div>
   <div className="si-build-preview"><div className="si-bar"><div className="si-seg" role="group" aria-label="Preview size"><button type="button" aria-pressed={device==='mobile'} onClick={()=>setDevice('mobile')}><Smartphone size={14}/>Mobile</button><button type="button" aria-pressed={device==='desktop'} onClick={()=>setDevice('desktop')}><Monitor size={14}/>Desktop</button></div><div className="si-seg" role="group" aria-label="Preview language"><button type="button" aria-pressed={lang==='en'} onClick={()=>setLang('en')}>EN</button><button type="button" aria-pressed={lang==='th'} onClick={()=>setLang('th')}>TH</button></div></div>
    <div className={'si-device is-'+device}>{qs.map((q,i)=><div key={q.id} className="si-pq"><small>{i+1} of {qs.length}</small><p>{lang==='th'&&q.text.th?q.text.th:q.text.en}{q.required&&' *'}</p>{['emoji5','rating5','agree5'].includes(q.type)?<div className="si-pscale">{(q.type==='emoji5'?['😞','🙁','😐','🙂','😄']:['1','2','3','4','5']).map(x=><span key={x}>{x}</span>)}</div>:q.type==='nps'?<div className="si-pscale is-nps">{Array.from({length:11},(_,n)=><span key={n}>{n}</span>)}</div>:q.items?<div className="si-pchips">{q.items.slice(0,12).map(it=><span key={it.id}>{lang==='th'&&it.text.th?it.text.th:it.text.en}</span>)}</div>:<div className="si-pfield"/>}</div>)}</div></div>
  </div>
  {err&&<p className="si-error" role="alert">{err}</p>}
  {!ro&&<div className="si-actions"><button type="button" className="si-btn" onClick={()=>void save({status:t.status==='archived'?'active':'archived'},t.status==='archived'?'Template restored':'Template archived')} disabled={!!t.master}>{t.status==='archived'?'Restore':'Archive'}</button><button type="button" className="si-btn" onClick={onClose}>Cancel</button><button type="button" className="si-btn is-primary" onClick={()=>void save()}>Save new version</button></div>}
 </RecordPopup>;
}
function CustomQuestion({onAdd,onCancel,taken}:{onAdd:(q:Question)=>void;onCancel:()=>void;taken:string[]}){
 const [type,setType]=useState<Question['type']>('single'),[en,setEn]=useState(''),[th,setTh]=useState(''),[opts,setOpts]=useState(''),[required,setRequired]=useState(false);
 const choice=['single','multi','group'].includes(type);
 const add=()=>{if(!en.trim())return;let id='c_'+en.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,30)||'c_q';while(taken.includes(id))id+='_2';onAdd({id,type,text:{en:en.trim(),th:th.trim()||undefined} as never,required,standard:false,...(choice?{items:opts.split('\n').map(s=>s.trim()).filter(Boolean).slice(0,20).map((s,i)=>({id:'o'+(i+1),text:{en:s}}))}:{})} as Question);};
 return <div className="si-card si-custom"><div className="si-two"><label><span>Question type</span><select className="si-input" value={type} onChange={e=>setType(e.target.value as Question['type'])}>{Object.entries(TYPE_LABEL).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><label className="si-checkrow"><input type="checkbox" checked={required} onChange={e=>setRequired(e.target.checked)}/>Required</label></div>
  <label><span>Question (English)</span><input className="si-input" value={en} onChange={e=>setEn(e.target.value)}/></label><label><span>Question (Thai)</span><input className="si-input" value={th} onChange={e=>setTh(e.target.value)}/></label>
  {choice&&<label><span>Options, one per line</span><textarea className="si-input" rows={4} value={opts} onChange={e=>setOpts(e.target.value)}/></label>}
  <div className="si-actions"><button type="button" className="si-btn" onClick={onCancel}><X size={15}/>Cancel</button><button type="button" className="si-btn is-primary" onClick={add}>Add question</button></div></div>;
}
