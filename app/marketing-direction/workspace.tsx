'use client';
import { askConfirm, tell } from '@/components/ui/ask';
import {DateInput} from '@/components/ui/date-input';
import {lazy,Suspense} from 'react';
import {api as annualApi,type Home} from './studio/state';
import type {StudioItem} from './studio/blocks';
import {AnnualBriefs} from './annual';
import {withinPlan} from '@/lib/marketing-direction/model';
import {useCallback,useEffect,useMemo,useState,type ReactNode} from 'react';
import {Plus,Search,TriangleAlert,ArrowUp,ArrowDown,History,Link2,X,ExternalLink,Lightbulb,Info} from 'lucide-react';
import {DialogTitle,DialogDescription} from '@/components/ui/dialog';
import RecordPopup,{RecordPopupHeader} from '@/app/studio/record-popup';
import {entries,value,type Dataset} from '@/lib/studio/model';
import {attention,coverage,distribution,STATUS_LABEL,NEXT,NEEDS_APPROVER,type Audience,type ContentItem,type Decision,type Direction,type DirectionRecord,type Kind,type Kpi,type Link,type Milestone,type Pillar,type ProjectItem,type Review,type Settings,type Status,type Alert} from '@/lib/marketing-direction/model';
import './marketing-direction.css';

type Caps={view:boolean;edit:boolean;approve:boolean;kpi:boolean;budget:boolean;owner:boolean};
type Meta={counting:string;priorities:[string,string,string][];audiences:[string,string][];pillars:string[];questions:readonly (readonly [string,string])[];milestoneTypes:string[];audienceCategories:string[];brands:string[];colors:string[]};
type Payload={can:Caps;settings:Settings;links:Link[];records:DirectionRecord[];meta:Meta};
type Studio={content:ContentItem[];projects:ProjectItem[]}|{error:string};
const TABS=['Dashboard','Overview','Strategy','Audience','Content Pillars','Content Ideas','Roadmap','Performance'] as const;type Tab=typeof TABS[number];
const NEW:Record<Tab,[string,Kind]|null>={Dashboard:null,Overview:['New Direction','direction'],Strategy:['New Strategy','direction'],Audience:['New Audience','audience'],'Content Pillars':['New Pillar','pillar'],'Content Ideas':null,Roadmap:['New Milestone','milestone'],Performance:['New Review','review']};
// The annual workspace is its own download, so the other tabs stay as light as before.
const Annual=lazy(()=>import('./studio/studio'));
const TAB_LABEL:Partial<Record<Tab,string>>={Dashboard:'Annual plan'};
const PREFS='md-prefs-v1';
const QUARTERS=['All','Q1','Q2','Q3','Q4'] as const;
const day=(d:string)=>d?new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'';
const fmt=(n:number|null|undefined,unit='')=>n===null||n===undefined?'—':`${Number(n).toLocaleString('en-US')}${unit?' '+unit:''}`;
async function post<T>(body:unknown):Promise<T>{const r=await fetch('/api/marketing-direction',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json().catch(()=>({})) as {error?:string};if(!r.ok)throw new Error(j.error||'Could not save. Try again.');return j as T;}
function periodOf(year:number,q:string){if(q==='All')return [`${year}-01-01`,`${year}-12-31`];const n=Number(q.slice(1)),m=(n-1)*3+1,end=new Date(Date.UTC(year,m+2,0)).toISOString().slice(0,10);return [`${year}-${String(m).padStart(2,'0')}-01`,end];}
const overlaps=(s:string,e:string,from:string,to:string)=>!!s&&s<=to&&(e||s)>=from;
/** Studio records this person can already see, read through Studio's own endpoint and permissions. */
function studioItems(data:Dataset):{content:ContentItem[];projects:ProjectItem[]}{
 const list=entries(data),planner=data.tables.Planner,project=data.tables.Project;
 return {content:list.filter(e=>e.category==='Content').map(e=>({id:e.record.id,title:e.title,date:e.start,status:e.status,platforms:planner?value(planner,e.record,'Platform').split(/[,;\n]/).map(s=>s.trim()).filter(Boolean):[],posted:false})),
  projects:list.filter(e=>e.source==='Project').map(e=>({id:e.record.id,title:e.title,start:e.start,end:e.end,kind:e.category==='Join-Tour'?'Join tour':project?value(project,e.record,'Project Type')||'Project':'Project',owner:null}))};
}

export default function MarketingDirection(){
 const [tab,setTab]=useState<Tab>(()=>{if(typeof window==='undefined')return 'Overview';const t=new URLSearchParams(location.search).get('tab');return (TABS as readonly string[]).includes(t||'')?t as Tab:'Overview';});
 const [prefs,setPrefs]=useState<{year:number;quarter:string;brand:string}>(()=>{const base={year:new Date().getFullYear(),quarter:'All',brand:'All brands'};if(typeof window==='undefined')return base;let saved=base;try{saved={...base,...JSON.parse(localStorage.getItem(PREFS)||'{}')};}catch{}
 const year=new URLSearchParams(location.search).get('year');
 return year&&/^20[0-9]{2}$/.test(year)?{...saved,year:Number(year)}:saved;});
 const [data,setData]=useState<Payload|null>(null),[error,setError]=useState(''),[studio,setStudio]=useState<Studio|null>(null),[q,setQ]=useState(''),[toast,setToast]=useState('');
 const [open,setOpen]=useState<{kind:Kind;record?:DirectionRecord;seed?:Record<string,unknown>}|null>(null),[cell,setCell]=useState<{audience:string;pillar:string}|null>(null);
 const load=useCallback(async()=>{try{const r=await fetch('/api/marketing-direction',{cache:'no-store'});const j=await r.json() as Payload&{error?:string};if(!r.ok)throw new Error(j.error||'Unavailable.');setData(j);setError('');}catch(e){setError(e instanceof Error?e.message:'Unavailable.');}},[]);
 useEffect(()=>{void load();},[load]);
 // Studio is read once, only after this workspace opens; nothing here calls Meta or the sheets again on each click.
 useEffect(()=>{void fetch('/api/studio',{cache:'no-store'}).then(async r=>{const j=await r.json() as Dataset&{error?:string};if(!r.ok)throw new Error(j.error||'Studio is unavailable.');setStudio(studioItems(j as Dataset));}).catch(e=>setStudio({error:e instanceof Error?e.message:'Studio is unavailable.'}));},[]);
 const [home,setHome]=useState<Home|null>(null),[homeError,setHomeError]=useState('');
 const loadHome=useCallback(async()=>{try{setHome(await annualApi.get<Home>({view:'home'}));setHomeError('');}catch(e){setHomeError(e instanceof Error?e.message:'The annual plan is unavailable.');}},[]);
 useEffect(()=>{void loadHome();},[loadHome]);
 const annual=!!home&&(home.open||home.me.owner),linkable=useMemo<StudioItem[]|null>(()=>studio&&'projects' in studio?[...studio.projects.map(p=>({id:p.id,title:p.title,kind:'project' as const,start:p.start})),...studio.content.map(c=>({id:c.id,title:c.title,kind:'content' as const,start:c.date,status:c.status}))]:studio?[]:null,[studio]);
 useEffect(()=>{localStorage.setItem(PREFS,JSON.stringify(prefs));},[prefs]);
 useEffect(()=>{const u=new URL(location.href);u.searchParams.set('tab',tab);u.searchParams.set('year',String(prefs.year));history.replaceState(null,'',u);},[tab,prefs.year]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),3500);return ()=>clearTimeout(t);},[toast]);
 const [from,to]=periodOf(prefs.year,prefs.quarter);
 const brandOk=useCallback((b:string)=>prefs.brand==='All brands'||!b||b===prefs.brand,[prefs.brand]);
 const of=useCallback(<T,>(kind:Kind)=>(data?.records||[]).filter(r=>r.kind===kind) as DirectionRecord<T>[],[data]);
 const directions=of<Direction>('direction').filter(d=>brandOk(d.data.brand)),audiences=of<Audience>('audience'),pillars=of<Pillar>('pillar').filter(p=>brandOk(p.data.brand));
 const content=studio&&'content' in studio?studio.content:null,projects=studio&&'projects' in studio?studio.projects:null;
 const dist=useMemo(()=>data&&content?distribution(pillars,data.links,content,from,to):null,[data,content,pillars,from,to]);
 const cover=useMemo(()=>data&&content?coverage(audiences,pillars,data.links,content,data.settings.coverageMin,from,to):null,[data,content,audiences,pillars,from,to]);
 const alerts=useMemo(()=>data?attention({directions,pillars,audiences,links:data.links,content,projects,settings:data.settings,today:new Date(Date.now()+7*36e5).toISOString().slice(0,10),dist,cover}):[],[data,directions,pillars,audiences,content,projects,dist,cover]);
 const saved=(r:DirectionRecord)=>{setData(d=>d&&{...d,records:d.records.some(x=>x.id===r.id)?d.records.map(x=>x.id===r.id?r:x):[...d.records,r]});setToast('Saved');};
 const link=async(recordId:string,type:Link['type'],targetId:string,title:string,remove=false)=>{try{const r=await post<{links:Link[]}>({action:'link',recordId,type,targetId,title,remove});setData(d=>d&&{...d,links:r.links});}catch(e){setToast(e instanceof Error?e.message:'Could not save.');}};
 const scoped=directions.filter(d=>withinPlan(d.data,from,to));
 const visible=scoped.filter(d=>matchBrief(d.data));
 function matchBrief(d:Direction){return !q||[d.name,d.objective,d.description].join(' ').toLowerCase().includes(q.toLowerCase());}
 const defaults={start:from,end:to,brand:prefs.brand==='All brands'?'':prefs.brand};
 const years=Array.from(new Set([prefs.year,...Array.from({length:Math.max(0,new Date().getFullYear()-2025)},(_,i)=>2026+i),...[-1,0,1,2].map(n=>new Date().getFullYear()+n),...of<Direction>('direction').flatMap(r=>[r.data.start,r.data.end].filter(Boolean).map(v=>Number(v.slice(0,4))))])).sort((a,b)=>a-b);
 const go=(a:Alert)=>{setTab(a.target.tab as Tab);const r=data?.records.find(x=>x.id===a.target.id);if(r)setOpen({kind:r.kind,record:r});};
 const action=NEW[tab],can=data?.can;
 const match=(s:string)=>!q||s.toLowerCase().includes(q.toLowerCase());
 return <div className={'md'+(tab==='Dashboard'?' is-annual':'')}>
  <header className="md-head">
   {tab!=='Dashboard'&&<div className="md-filters">
    <select aria-label="Year" value={prefs.year} onChange={e=>setPrefs(p=>({...p,year:Number(e.target.value)}))}>{years.map(y=><option key={y}>{y}</option>)}</select>
    <select aria-label="Quarter"  value={prefs.quarter} onChange={e=>setPrefs(p=>({...p,quarter:e.target.value}))}>{QUARTERS.map(x=><option key={x} value={x}>{x==='All'?'Full year':x}</option>)}</select>
    <select aria-label="Brand" value={prefs.brand} onChange={e=>setPrefs(p=>({...p,brand:e.target.value}))}><option>All brands</option>{data?.meta.brands.map(b=><option key={b}>{b}</option>)}</select>
   </div>}
   <nav className="md-tabs" aria-label="Marketing Direction">{TABS.filter(t=>t!=='Dashboard'||annual).map(t=><button key={t} type="button" aria-pressed={tab===t} onClick={()=>setTab(t)}>{TAB_LABEL[t]||t}</button>)}</nav>
   {tab!=='Dashboard'&&<div className="md-tools">
    <label className="md-search"><Search size={16}/><input data-plain value={q} onChange={e=>setQ(e.target.value)} placeholder="Search…" aria-label="Search"/></label>
    {action&&can?.edit&&<button type="button" className="md-btn is-primary" onClick={()=>setOpen({kind:action[1],seed:action[1]==='direction'?defaults:undefined})}><Plus size={16}/>{action[0]}</button>}
   </div>}
  </header>
  {tab==='Dashboard'&&(homeError?<p className="md-error" role="alert">{homeError} <button type="button" className="md-link" onClick={()=>void loadHome()}>Try again</button></p>:!home?<p className="md-muted">Loading…</p>:annual?<Suspense fallback={<p className="md-muted">Loading…</p>}><Annual home={home} year={prefs.year} items={linkable} onYear={y=>setPrefs(p=>({...p,year:y}))} reload={loadHome}/></Suspense>:<p>The annual plan has not been shared with your account.</p>)}
  {error&&<p className="md-error" role="alert">{error}</p>}
  {!data&&!error&&<p className="md-muted">Loading…</p>}
  {data&&<>
   {tab==='Strategy'&&annual&&<button className="md-btn" onClick={()=>setTab('Dashboard')}>Open the {prefs.year} annual plan</button>}
   {(tab==='Strategy'||tab==='Overview')&&<AnnualBriefs rows={tab==='Strategy'?visible:visible.filter(r=>r.status==='active')}/> }
  {tab==='Overview'&&<Overview directions={directions} pillars={pillars} dist={dist} alerts={alerts} projects={projects} milestones={of<Milestone>('milestone')} from={from} to={to} can={data.can} studioError={studio&&'error' in studio?studio.error:''} onAlert={go} onOpen={r=>setOpen({kind:r.kind,record:r})} onTab={setTab}/>}
   {tab==='Strategy'&&<Strategy list={visible} meta={data.meta} can={data.can} existing={scoped.map(d=>d.data.priority)} onOpen={(r,seed)=>setOpen({kind:'direction',record:r,seed:{...defaults,...seed}})}/>}
   {tab==='Audience'&&<Audiences list={audiences.filter(a=>match(a.data.name+a.data.description))} links={data.links} meta={data.meta} can={data.can} onOpen={(r,seed)=>setOpen({kind:'audience',record:r,seed})}/>}
   {tab==='Content Pillars'&&<Pillars list={pillars} all={of<Pillar>('pillar')} audiences={audiences} dist={dist} cover={cover} content={content} links={data.links} meta={data.meta} can={data.can} from={from} to={to} studioError={studio&&'error' in studio?studio.error:''} onOpen={(r,seed)=>setOpen({kind:'pillar',record:r,seed})} onSaved={saved} onLink={link} onCell={setCell}/>}
   {tab==='Content Ideas'&&<Ideas records={data.records} q={q}/>}
   {tab==='Roadmap'&&<Roadmap year={prefs.year} from={from} to={to} milestones={of<Milestone>('milestone').filter(m=>match(m.data.title))} directions={directions} projects={projects} links={data.links} settings={data.settings} onOpen={r=>setOpen({kind:'milestone',record:r})}/>}
   {tab==='Performance'&&<Performance directions={directions} reviews={of<Review>('review')} decisions={of<Decision>('decision').filter(d=>match(d.data.decision+d.data.reason))} can={data.can} onOpen={(kind,r)=>setOpen({kind,record:r})}/>}
  </>}
  {open&&data&&<Editor key={open.record?.id||open.kind} kind={open.kind} record={open.record} seed={open.seed} payload={data} content={content} projects={projects} onLink={link} onClose={()=>setOpen(null)} onSaved={r=>{saved(r);setOpen(o=>o&&{...o,record:r});}}/>}
  {cell&&data&&<CellPopup cell={cell} payload={data} content={content} onClose={()=>setCell(null)}/>}
  {toast&&<div className="md-toast" role="status">{toast}</div>}
 </div>;
}

// ---------- Overview ----------
function Overview({directions,pillars,dist,alerts,projects,milestones,from,to,can,studioError,onAlert,onOpen,onTab}:{directions:DirectionRecord<Direction>[];pillars:DirectionRecord<Pillar>[];dist:ReturnType<typeof distribution>|null;alerts:Alert[];projects:ProjectItem[]|null;milestones:DirectionRecord<Milestone>[];from:string;to:string;can:Caps;studioError:string;onAlert:(a:Alert)=>void;onOpen:(r:DirectionRecord)=>void;onTab:(t:Tab)=>void}){
 const active=directions.filter(d=>d.status==='active'&&overlaps(d.data.start||from,d.data.end||to,from,to));
 const kpis=active.flatMap(d=>d.data.kpis.map(k=>({k,d}))).slice(0,4);
 const upcoming=[...milestones.filter(m=>overlaps(m.data.start,m.data.end,from,to)).map(m=>({id:m.id,title:m.data.title,start:m.data.start,kind:m.data.type,r:m as DirectionRecord})),...(projects||[]).filter(p=>overlaps(p.start,p.end,from,to)).map(p=>({id:p.id,title:p.title,start:p.start,kind:p.kind,r:undefined}))].filter(x=>x.start>=new Date().toISOString().slice(0,10)).sort((a,b)=>a.start.localeCompare(b.start)).slice(0,6);
 return <section className="md-overview">
  <article className="md-card md-current"><h3 className="md-current-title">Current direction</h3>
   {active.length?active.slice(0,2).map(d=><button key={d.id} type="button" className="md-current-item" onClick={()=>onOpen(d)}><strong>{d.data.name}</strong>{d.data.objective&&<span>{d.data.objective}</span>}</button>)
    :<p className="md-muted">No active direction for this period.{can.edit?' Prepare one in Strategy, then ask an approver to activate it.':''}</p>}
  </article>
  <div className="md-kpis">{can.kpi?kpis.length?kpis.map(({k,d})=><button key={d.id+k.id} type="button" className="md-kpi" onClick={()=>onOpen(d)}><span>{k.name}</span><strong>{fmt(k.actual,k.unit)}</strong><small>{k.target!==null?`Target ${fmt(k.target,k.unit)}`:'No target set'} · {k.source==='manual'?'Manual entry':k.source==='connected'?'Connected':'Not connected'}</small></button>)
   :<p className="md-muted md-kpis-empty">No KPIs on the active direction yet.</p>:<p className="md-muted md-kpis-empty">KPI figures need Marketing Performance access.</p>}</div>
  <div className="md-grid2">
   <article className="md-card"><h3>Strategic priorities</h3>{active.length?<ul className="md-bars">{active.map(d=>{const k=d.data.kpis.find(x=>x.target!==null&&x.actual!==null),pct=k&&k.target?Math.max(0,Math.min(100,Math.round((k.actual!/k.target)*100))):null;return <li key={d.id}><button type="button" onClick={()=>onOpen(d)}>{d.data.priority||d.data.name}</button><span className="md-track">{pct!==null&&<span style={{width:pct+'%'}}/>}</span><em>{pct!==null?pct+'%':'No data'}</em></li>;})}</ul>:<p className="md-muted">Nothing active.</p>}</article>
   <article className="md-card"><h3>Content distribution</h3>{studioError?<p className="md-muted">Studio not connected: {studioError}</p>:!dist?<p className="md-muted">Loading Studio content…</p>:!pillars.length?<p className="md-muted">Add content pillars to see the distribution.</p>:<><ul className="md-bars">{dist.rows.map(r=><li key={r.pillarId}><button type="button" onClick={()=>onTab('Content Pillars')}><i style={{background:r.color}}/>{r.name}</button><span className="md-track"><span style={{width:(r.share||0)+'%',background:r.color}}/></span><em>{r.share!==null?r.share+'%':'—'}</em></li>)}</ul><p className="md-muted">{dist.total} content records · {dist.unclassified} unclassified</p></>}</article>
   <article className="md-card"><h3>Upcoming focus</h3>{upcoming.length?<ul className="md-list">{upcoming.map(u=><li key={u.id}>{u.r?<button type="button" onClick={()=>onOpen(u.r!)}>{u.title}</button>:<span>{u.title}</span>}<small>{u.kind} · {day(u.start)}</small></li>)}</ul>:<p className="md-muted">No milestones or campaigns ahead in this period.</p>}</article>
   <article className="md-card"><h3>Needs attention {alerts.length>0&&<span className="md-count">{alerts.length}</span>}</h3>{alerts.length?<ul className="md-alerts">{alerts.slice(0,8).map(a=><li key={a.key} className={'is-'+a.tone}><TriangleAlert size={15}/><span>{a.text}</span><button type="button" className="md-link" onClick={()=>onAlert(a)}>{a.action}</button></li>)}</ul>:<p className="md-muted">Nothing needs attention from the records available.</p>}</article>
  </div>
 </section>;
}

// ---------- Strategy ----------
function Strategy({list,meta,can,existing,onOpen}:{list:DirectionRecord<Direction>[];meta:Meta;can:Caps;existing:string[];onOpen:(r?:DirectionRecord,seed?:Record<string,unknown>)=>void}){
 const groups:Status[]=['active','approved','review','draft','archived'];
 const unused=meta.priorities.filter(([p])=>!existing.includes(p));
 return <section className="md-section">
  {groups.map(s=>{const rows=list.filter(d=>d.status===s);return rows.length?<div key={s} className="md-group"><h3>{STATUS_LABEL[s]} <span className="md-muted">{rows.length}</span></h3><ul className="md-rows">{rows.map(d=><li key={d.id}><button type="button" onClick={()=>onOpen(d)}><strong>{d.data.name}</strong><span>{[d.data.priority,d.data.brand,d.data.start&&`${day(d.data.start)} – ${day(d.data.end)}`].filter(Boolean).join(' · ')}</span></button><span className={'md-pill is-'+d.status}>{STATUS_LABEL[d.status]}</span></li>)}</ul></div>:null;})}
  {!list.length&&<p className="md-empty">No directions yet.</p>}
  {can.edit&&unused.length>0&&<details className="md-starters"><summary>Start from a suggested priority</summary><p className="md-muted">Each one opens as a draft with no targets. Nothing is approved until an approver approves it.</p><div className="md-chips">{unused.map(([p,o,k])=><button key={p} type="button" onClick={()=>onOpen(undefined,{name:p,priority:p,objective:o,kpis:[{name:k,unit:'',method:'',baseline:null,target:null,actual:null,source:'not-connected',evidence:'',period:'',responsible:'',frequency:'Monthly',better:'up'}]})}><Plus size={14}/>{p}</button>)}</div></details>}
 </section>;
}

// ---------- Audiences ----------
function Audiences({list,links,meta,can,onOpen}:{list:DirectionRecord<Audience>[];links:Link[];meta:Meta;can:Caps;onOpen:(r?:DirectionRecord,seed?:Record<string,unknown>)=>void}){
 const [cat,setCat]=useState('All');const shown=list.filter(a=>a.status!=='archived'&&(cat==='All'||a.data.category===cat));const names=new Set(list.map(a=>a.data.name));
 return <section className="md-section">
  <div className="md-chips">{['All',...meta.audienceCategories].map(c=><button key={c} type="button" aria-pressed={cat===c} onClick={()=>setCat(c)}>{c}</button>)}</div>
  {shown.length?<div className="md-cards">{shown.map(a=><button key={a.id} type="button" className="md-card md-aud" onClick={()=>onOpen(a)}><span className="md-eyebrow">{a.data.category||'Audience'}</span><strong>{a.data.name}</strong>{a.data.needs&&<span className="md-clamp">{a.data.needs}</span>}<small>{links.filter(l=>l.recordId===a.id&&l.type==='project').length} campaigns · {links.filter(l=>l.recordId===a.id&&l.type==='content').length} content records · {a.data.evidence==='research'?'Research-based':'Assumption'}</small></button>)}</div>:<p className="md-empty">No audiences here yet.</p>}
  {can.edit&&<details className="md-starters"><summary>Add a suggested audience</summary><div className="md-chips">{meta.audiences.filter(([n])=>!names.has(n)).map(([n,c])=><button key={n} type="button" onClick={()=>onOpen(undefined,{name:n,category:c,evidence:'assumption'})}><Plus size={14}/>{n}</button>)}</div></details>}
 </section>;
}

// ---------- Pillars, distribution, coverage ----------
function Pillars({list,all,audiences,dist,cover,content,links,meta,can,from,to,studioError,onOpen,onSaved,onLink,onCell}:{list:DirectionRecord<Pillar>[];all:DirectionRecord<Pillar>[];audiences:DirectionRecord<Audience>[];dist:ReturnType<typeof distribution>|null;cover:ReturnType<typeof coverage>|null;content:ContentItem[]|null;links:Link[];meta:Meta;can:Caps;from:string;to:string;studioError:string;onOpen:(r?:DirectionRecord,seed?:Record<string,unknown>)=>void;onSaved:(r:DirectionRecord)=>void;onLink:(recordId:string,type:Link['type'],targetId:string,title:string,remove?:boolean)=>Promise<void>;onCell:(c:{audience:string;pillar:string})=>void}){
 const live=list.filter(p=>p.status!=='archived').sort((a,b)=>a.data.order-b.data.order),names=new Set(all.map(p=>p.data.name));
 const move=async(i:number,dir:number)=>{const a=live[i],b=live[i+dir];if(!a||!b)return;try{const ra=await post<{record:DirectionRecord}>({action:'save',kind:'pillar',id:a.id,expectedRevision:a.revision,data:{...a.data,order:b.data.order===a.data.order?a.data.order+dir:b.data.order}});const rb=await post<{record:DirectionRecord}>({action:'save',kind:'pillar',id:b.id,expectedRevision:b.revision,data:{...b.data,order:a.data.order}});onSaved(ra.record);onSaved(rb.record);}catch(e){void tell(e instanceof Error?e.message:'Could not reorder.');}};
 const items=(content||[]).filter(c=>c.date>=from&&c.date<=to);
 const [classify,setClassify]=useState(false);
 return <section className="md-section">
  <div className="md-grid2">
   <article className="md-card"><h3>Pillars</h3>{live.length?<ul className="md-rows">{live.map((p,i)=><li key={p.id}><button type="button" onClick={()=>onOpen(p)}><strong><i className="md-dot" style={{background:p.data.color}}/>{p.data.name}</strong><span>{p.data.target!==null?`Target ${p.data.target}%`:'No target'}{p.data.responsible?' · '+p.data.responsible:''}</span></button>{can.edit&&<span className="md-order"><button type="button" aria-label="Move up" disabled={!i} onClick={()=>void move(i,-1)}><ArrowUp size={14}/></button><button type="button" aria-label="Move down" disabled={i===live.length-1} onClick={()=>void move(i,1)}><ArrowDown size={14}/></button></span>}</li>)}</ul>:<p className="md-muted">No pillars yet.</p>}
    {can.edit&&<details className="md-starters"><summary>Add a suggested pillar</summary><div className="md-chips">{meta.pillars.filter(n=>!names.has(n)).map((n,i)=><button key={n} type="button" onClick={()=>onOpen(undefined,{name:n,color:meta.colors[(all.length+i)%meta.colors.length],order:all.length})}><Plus size={14}/>{n}</button>)}</div></details>}
   </article>
   <article className="md-card"><h3>Planned and actual</h3>{studioError?<p className="md-muted">Studio not connected: {studioError}</p>:!dist?<p className="md-muted">Loading Studio content…</p>:<>
    <table className="md-table"><thead><tr><th>Pillar</th><th>Planned</th><th>Actual</th><th>Gap</th><th title="Platform publications">Dest.</th></tr></thead><tbody>{dist.rows.map(r=><tr key={r.pillarId}><td><i className="md-dot" style={{background:r.color}}/>{r.name}</td><td>{r.planned!==null?r.planned+'%':'—'}</td><td>{r.share!==null?`${r.share}% (${r.concepts})`:'—'}</td><td className={r.gap!==null&&r.gap<0?'is-neg':''}>{r.gap!==null?(r.gap>0?'+':'')+r.gap:'—'}</td><td>{r.destinations}</td></tr>)}<tr className="md-unclass"><td>Unclassified</td><td/><td>{dist.unclassified}</td><td/><td/></tr></tbody></table>
    {dist.targetWarning&&<p className="md-note"><TriangleAlert size={15}/>{dist.targetWarning}</p>}
    <p className="md-muted md-method"><Info size={14}/>{meta.counting} {dist.total} concepts, {dist.destinations} destination publications in this period.</p>
    {can.edit&&<button type="button" className="md-btn" onClick={()=>setClassify(v=>!v)}>{classify?'Close classification':'Classify Studio content'}</button>}</>}
   </article>
  </div>
  {classify&&content&&<article className="md-card"><h3>Classify Studio content <span className="md-muted">{items.length} in this period</span></h3><p className="md-muted">Only what you choose here is classified. Studio records themselves are not changed.</p>
   <div className="md-classify">{items.slice(0,200).map(c=>{const mine=links.filter(l=>l.type==='content'&&l.targetId===c.id);return <div key={c.id} className="md-class-row"><span><strong>{c.title}</strong><small>{day(c.date)}{c.platforms.length?' · '+c.platforms.join(', '):''}</small></span>
    <div className="md-chips is-small">{live.map(p=>{const on=mine.some(l=>l.recordId===p.id);return <button key={p.id} type="button" aria-pressed={on} onClick={()=>void onLink(p.id,'content',c.id,c.title,on)}><i className="md-dot" style={{background:p.data.color}}/>{p.data.name}</button>;})}{audiences.filter(a=>a.status!=='archived').map(a=>{const on=mine.some(l=>l.recordId===a.id);return <button key={a.id} type="button" className="is-aud" aria-pressed={on} onClick={()=>void onLink(a.id,'content',c.id,c.title,on)}>{a.data.name}</button>;})}</div></div>;})}</div></article>}
  <article className="md-card"><h3>Audience coverage</h3>{!cover?<p className="md-muted">{studioError?'Studio not connected.':'Loading…'}</p>:!cover.rows.length||!cover.pillars.length?<p className="md-muted">Add audiences and pillars to compare coverage.</p>:<div className="md-matrix-wrap"><table className="md-matrix"><thead><tr><th/>{cover.pillars.map(p=><th key={p.id}><i className="md-dot" style={{background:p.color}}/>{p.name}</th>)}</tr></thead><tbody>{cover.rows.map(r=><tr key={r.id}><th>{r.name}</th>{r.cells.map(c=><td key={c.pillarId}><button type="button" className={'md-cell is-'+c.state} aria-label={`${r.name}, ${cover.pillars.find(p=>p.id===c.pillarId)?.name}: ${c.count} content, ${c.state}`} onClick={()=>onCell({audience:r.id,pillar:c.pillarId})}>{c.count}</button></td>)}</tr>)}</tbody></table>
   <p className="md-legend"><span className="md-cell is-met">●</span>Target met <span className="md-cell is-low">●</span>Below minimum <span className="md-cell is-gap">●</span>No content <span className="md-cell is-unknown">●</span>Not planned for this audience</p></div>}</article>
 </section>;
}
function CellPopup({cell,payload,content,onClose}:{cell:{audience:string;pillar:string};payload:Payload;content:ContentItem[]|null;onClose:()=>void}){
 const a=payload.records.find(r=>r.id===cell.audience) as DirectionRecord<Audience>|undefined,p=payload.records.find(r=>r.id===cell.pillar) as DirectionRecord<Pillar>|undefined;
 const tagged=(id:string)=>new Set(payload.links.filter(l=>l.recordId===id&&l.type==='content').map(l=>l.targetId));const both=[...tagged(cell.audience)].filter(x=>tagged(cell.pillar).has(x));
 const camps=payload.links.filter(l=>l.type==='project'&&(l.recordId===cell.audience||l.recordId===cell.pillar));
 return <RecordPopup onClose={onClose} className="md-popup"><RecordPopupHeader><DialogTitle>{a?.data.name} · {p?.data.name}</DialogTitle><DialogDescription>Content, campaigns and next steps for this audience and pillar.</DialogDescription></RecordPopupHeader>
  <div className="md-pop-body"><h4>Related content ({both.length})</h4>{both.length?<ul className="md-list">{both.map(id=>{const c=content?.find(x=>x.id===id);return <li key={id}><span>{c?.title||payload.links.find(l=>l.targetId===id)?.title||id}</span><small>{c?day(c.date):''}</small></li>;})}</ul>:<p className="md-muted">No content yet.</p>}
   <h4>Connected campaigns</h4>{camps.length?<ul className="md-list">{camps.map(l=><li key={l.recordId+l.targetId}><span>{l.title||l.targetId}</span></li>)}</ul>:<p className="md-muted">None linked.</p>}
   <div className="md-actions"><a className="md-btn" href="/ideation"><Lightbulb size={15}/>Brainstorm in Ideas</a><a className="md-btn is-primary" href="/studio"><ExternalLink size={15}/>Open Studio</a></div>
   <p className="md-muted">Ideas and Studio open in their own workspaces. Ideas on Marketing team boards can be planned for this audience and pillar; see Content Ideas.</p></div>
 </RecordPopup>;
}

// ---------- Content Ideas ----------
// Team ideas live on Marketing boards in the shared Ideas whiteboard. Nothing here reads anyone's personal board.
type IdeaRow={id:string;values:string[];updatedAt:string};
type TeamView={boards:{id:string;name:string;description:string;archived:boolean;ideas:number;edited:string}[];data:{headers:string[];schema:{fields:{name:string;options?:string[]}[]};rows:IdeaRow[]};team:{votes:Record<string,number>;mine:string[];plans:Record<string,{directionId:string;pillars:string[];audiences:string[]}>;shared:Record<string,string>};canEdit:boolean};
function Ideas({records,q}:{records:DirectionRecord[];q:string}){
 const [view,setView]=useState<TeamView|null>(null),[error,setError]=useState(''),[mode,setMode]=useState<'pipeline'|'list'|'boards'>('pipeline'),[dir,setDir]=useState(''),[pillar,setPillar]=useState(''),[busy,setBusy]=useState('');
 const load=useCallback(async()=>{try{const r=await fetch('/api/ideas?view=marketing',{cache:'no-store'});const j=await r.json() as TeamView&{error?:string};if(!r.ok)throw new Error(j.error||'Team ideas are unavailable.');setView(j);setError('');}catch(e){setError(e instanceof Error?e.message:'Team ideas are unavailable.');}},[]);
 useEffect(()=>{void load();},[load]);
 if(error)return <section className="md-section"><article className="md-card md-ideas"><Lightbulb size={22}/><h3>Team ideas are not available</h3><p>{error}</p><div className="md-actions"><a className="md-btn" href="/ideation"><Lightbulb size={15}/>Open my Ideas</a></div></article></section>;
 if(!view)return <p className="md-muted">Loading team ideas…</p>;
 const g=(row:IdeaRow,key:string)=>row.values[view.data.headers.indexOf(key)]||'';
 const name=(id:string)=>records.find(r=>r.id===id)?.data as {name?:string}|undefined;
 const boardName=(id:string)=>view.boards.find(b=>b.id===id)?.name||'Team board';
 const statuses=view.data.schema.fields.find(f=>f.name==='Evaluation Status')?.options||[];
 const rows=view.data.rows.filter(r=>{const p=view.team.plans[r.id];return (!q||(g(r,'Idea Title')+' '+g(r,'Description')).toLowerCase().includes(q.toLowerCase()))&&(!dir||p?.directionId===dir)&&(!pillar||p?.pillars.includes(pillar));});
 const stage=(r:IdeaRow)=>g(r,'Content ID')?'In Studio':g(r,'Evaluation Status')||'No status';
 const columns=[...new Set(['No status',...statuses,...rows.map(stage).filter(s=>s!=='In Studio'),'In Studio'])].filter(c=>c!=='No status'||rows.some(r=>stage(r)==='No status'));
 const vote=async(r:IdeaRow)=>{setBusy(r.id);try{const on=!view.team.mine.includes(r.id);const res=await fetch('/api/ideas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'idea.vote',id:r.id,on})});const j=await res.json() as {team?:TeamView['team'];error?:string};if(!res.ok)throw new Error(j.error||'Vote not saved.');await load();}catch(e){setError(e instanceof Error?e.message:'Vote not saved.');}finally{setBusy('');}};
 const card=(r:IdeaRow)=>{const p=view.team.plans[r.id],votes=view.team.votes[r.id]||0,mine=view.team.mine.includes(r.id);return <li key={r.id} className="md-idea">
  <a href={'/ideation?board='+encodeURIComponent(g(r,'Board ID'))}>{g(r,'Idea Title')||'Untitled idea'}</a>
  {g(r,'Description')&&<p>{g(r,'Description')}</p>}
  <div className="md-chips">{p?.directionId&&<span className="md-chip is-dir">{name(p.directionId)?.name||'Direction'}</span>}{p?.pillars.map(id=><span key={id} className="md-chip">{name(id)?.name||'Pillar'}</span>)}{p?.audiences.map(id=><span key={id} className="md-chip is-aud">{name(id)?.name||'Audience'}</span>)}</div>
  <footer><small>{boardName(g(r,'Board ID'))}{g(r,'Suggested By')&&' · '+g(r,'Suggested By')}</small><button type="button" className={'md-vote'+(mine?' is-on':'')} aria-pressed={mine} disabled={!view.canEdit||busy===r.id} onClick={()=>void vote(r)} aria-label={(mine?'Remove vote from ':'Vote for ')+(g(r,'Idea Title')||'idea')}>▲ {votes}</button></footer>
 </li>;};
 const directions=records.filter(r=>r.kind==='direction'&&r.status!=='archived'),pillars=records.filter(r=>r.kind==='pillar'&&r.status!=='archived');
 return <section className="md-section">
  <div className="md-row">
   <nav className="md-tabs is-small" aria-label="Idea views">{(['pipeline','list','boards'] as const).map(m=><button key={m} type="button" aria-pressed={mode===m} onClick={()=>setMode(m)}>{m==='pipeline'?'Pipeline':m==='list'?'List':'Boards'}</button>)}</nav>
   {mode!=='boards'&&<><select aria-label="Direction" value={dir} onChange={e=>setDir(e.target.value)}><option value="">All directions</option>{directions.map(d=><option key={d.id} value={d.id}>{(d.data as {name?:string}).name||d.id}</option>)}</select>
   <select aria-label="Pillar" value={pillar} onChange={e=>setPillar(e.target.value)}><option value="">All pillars</option>{pillars.map(d=><option key={d.id} value={d.id}>{(d.data as {name?:string}).name||d.id}</option>)}</select></>}
   <a className="md-btn" href="/ideation"><Lightbulb size={15}/>Open Ideas</a>
  </div>
  <p className="md-muted"><Info size={14}/> Ideas on Marketing team boards. Personal boards stay private: an idea arrives here only when its author shares a copy. Status comes from the idea itself; “In Studio” means content was created from it. Create content from the idea on its board, using the Studio editor. Nothing is scheduled or published automatically.</p>
  {!view.boards.length?<article className="md-card md-ideas"><Lightbulb size={22}/><h3>No Marketing team boards yet</h3><p>{view.canEdit?'Make one in Ideas under Marketing team, then share ideas to it from your own boards.':'Team boards appear here when someone with Ideation edit access makes one.'}</p><div className="md-actions"><a className="md-btn is-primary" href="/ideation"><Lightbulb size={15}/>Open Ideas</a></div></article>
  :mode==='boards'?<div className="md-grid">{view.boards.map(b=><a key={b.id} className="md-card md-board" href={'/ideation?board='+encodeURIComponent(b.id)}><strong>{b.name}</strong>{b.description&&<p>{b.description}</p>}<small>{b.ideas} idea{b.ideas===1?'':'s'}{b.archived?' · Archived':''}</small></a>)}</div>
  :mode==='pipeline'?<div className="md-pipeline">{columns.map(c=>{const list=rows.filter(r=>stage(r)===c).sort((a,b)=>(view.team.votes[b.id]||0)-(view.team.votes[a.id]||0));return <div key={c} className="md-col"><h4>{c} <small>{list.length}</small></h4><ul>{list.map(card)}</ul></div>;})}</div>
  :<ul className="md-idea-list">{[...rows].sort((a,b)=>(view.team.votes[b.id]||0)-(view.team.votes[a.id]||0)).map(card)}{!rows.length&&<li className="md-muted">No ideas match.</li>}</ul>}
 </section>;
}
// ---------- Roadmap ----------
function Roadmap({year,from,to,milestones,directions,projects,links,settings,onOpen}:{year:number;from:string;to:string;milestones:DirectionRecord<Milestone>[];directions:DirectionRecord<Direction>[];projects:ProjectItem[]|null;links:Link[];settings:Settings;onOpen:(r:DirectionRecord)=>void}){
 const [view,setView]=useState<'timeline'|'list'>('timeline');
 const months=Array.from({length:12},(_,i)=>`${year}-${String(i+1).padStart(2,'0')}`).filter(m=>m+'-31'>=from&&m+'-01'<=to);
 const span=months.length,first=months[0]+'-01',last=new Date(Date.UTC(year,Number(months.at(-1)!.slice(5)),0)).toISOString().slice(0,10),days=(Date.parse(last)-Date.parse(first))/864e5+1;
 const pos=(s:string,e:string)=>{const a=Math.max(0,(Date.parse((s<first?first:s)+'T00:00:00Z')-Date.parse(first+'T00:00:00Z'))/864e5),b=Math.min(days,(Date.parse(((e||s)>last?last:(e||s))+'T00:00:00Z')-Date.parse(first+'T00:00:00Z'))/864e5+1);return {left:a/days*100+'%',width:Math.max(0.8,(b-a)/days*100)+'%'};};
 const linked=new Set(links.filter(l=>l.type==='project').map(l=>l.targetId));
 const rows=[...directions.filter(d=>d.status!=='archived'&&d.data.start&&overlaps(d.data.start,d.data.end,first,last)).map(d=>({key:d.id,label:d.data.name,kind:'Direction',s:d.data.start,e:d.data.end,r:d as DirectionRecord,tone:'dir'})),
  ...milestones.filter(m=>overlaps(m.data.start,m.data.end,first,last)).map(m=>({key:m.id,label:m.data.title,kind:m.data.type,s:m.data.start,e:m.data.end,r:m as DirectionRecord,tone:'mil'})),
  ...(projects||[]).filter(p=>linked.has(p.id)&&overlaps(p.start,p.end,first,last)).map(p=>({key:p.id,label:p.title,kind:p.kind+' (Studio dates)',s:p.start,e:p.end,r:undefined,tone:'proj'}))].sort((a,b)=>a.s.localeCompare(b.s));
 return <section className="md-section">
  <div className="md-bar"><div className="md-chips"><button type="button" aria-pressed={view==='timeline'} onClick={()=>setView('timeline')}>Timeline</button><button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}>Milestone list</button></div><p className="md-muted">Campaign and project dates come from Studio and are not changed here.</p></div>
  {view==='timeline'?<article className="md-card md-road"><div className="md-road-head" style={{gridTemplateColumns:`repeat(${span},1fr)`}}>{months.map(m=><span key={m}>{new Date(m+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'})}</span>)}</div>
   {rows.length?rows.map(r=><div key={r.key} className="md-road-row"><span className="md-road-label">{r.r?<button type="button" onClick={()=>onOpen(r.r!)}>{r.label}</button>:r.label}<small>{r.kind}</small></span><span className="md-road-lane"><span className={'md-road-bar is-'+r.tone} style={pos(r.s,r.e)} title={`${day(r.s)} – ${day(r.e)}`}/></span></div>):<p className="md-muted">Nothing scheduled in this period. Add milestones, or link campaigns to a direction.</p>}</article>
  :<article className="md-card"><ul className="md-rows">{milestones.filter(m=>overlaps(m.data.start,m.data.end,from,to)).sort((a,b)=>a.data.start.localeCompare(b.data.start)).map(m=><li key={m.id}><button type="button" onClick={()=>onOpen(m)}><strong>{m.data.title}</strong><span>{m.data.type} · {day(m.data.start)}{m.data.end!==m.data.start?' – '+day(m.data.end):''}</span></button>{(m.data.type==='Campaign period'||m.data.type==='Product launch')&&<span className="md-lead">{settings.leadTimes.map(l=><small key={l.label}>{l.days?`${l.days}d`:'Day 0'}: {l.label} ({day(new Date(Date.parse(m.data.start+'T00:00:00Z')-l.days*864e5).toISOString().slice(0,10))})</small>)}</span>}</li>)}</ul></article>}
 </section>;
}

// ---------- Performance, reviews, decisions ----------
function Performance({directions,reviews,decisions,can,onOpen}:{directions:DirectionRecord<Direction>[];reviews:DirectionRecord<Review>[];decisions:DirectionRecord<Decision>[];can:Caps;onOpen:(kind:Kind,r?:DirectionRecord)=>void}){
 const rows=directions.filter(d=>d.status!=='archived').flatMap(d=>d.data.kpis.map(k=>({d,k})));
 return <section className="md-section">
  <article className="md-card"><h3>KPIs</h3>{!can.kpi?<p className="md-muted">KPI figures need Marketing Performance access.</p>:rows.length?<div className="md-matrix-wrap"><table className="md-table is-kpi"><thead><tr><th>KPI</th><th>Direction</th><th>Baseline</th><th>Target</th><th>Actual</th><th>Source</th></tr></thead><tbody>{rows.map(({d,k})=><tr key={d.id+k.id} onClick={()=>onOpen('direction',d)} className="is-click"><td>{k.name}</td><td>{d.data.name}</td><td>{fmt(k.baseline,k.unit)}</td><td>{fmt(k.target,k.unit)}</td><td className={k.target!==null&&k.actual!==null&&(k.better==='up'?k.actual<k.target:k.actual>k.target)?'is-neg':''}>{fmt(k.actual,k.unit)}</td><td><span className={'md-src is-'+k.source}>{k.source==='manual'?'Manual':k.source==='connected'?'Connected':'Not connected'}</span></td></tr>)}</tbody></table></div>:<p className="md-muted">No KPIs yet. Add them in a direction’s Performance tab.</p>}
   <p className="md-muted md-method"><Info size={14}/>Automatic results from advertising, website, bookings and surveys are not connected to KPIs yet; until they are, results are manual entries with evidence. Missing figures show as —, never as zero.</p></article>
  <div className="md-grid2">
   <article className="md-card"><div className="md-bar"><h3>Reviews</h3>{can.edit&&<button type="button" className="md-btn" onClick={()=>onOpen('review')}><Plus size={15}/>New review</button>}</div>{reviews.length?<ul className="md-rows">{[...reviews].reverse().map(r=><li key={r.id}><button type="button" onClick={()=>onOpen('review',r)}><strong>{r.data.title}</strong><span>{r.data.cadence==='quarterly'?'Quarterly':'Monthly'} · {r.data.period} · {r.data.actions.filter(a=>!a.done).length} open actions</span></button><span className={'md-pill '+(r.data.completed?'is-active':'is-draft')}>{r.data.completed?'Completed':'Draft'}</span></li>)}</ul>:<p className="md-muted">No reviews yet.</p>}</article>
   <article className="md-card"><div className="md-bar"><h3>Decision log</h3>{can.edit&&<button type="button" className="md-btn" onClick={()=>onOpen('decision')}><Plus size={15}/>Record decision</button>}</div>{decisions.length?<ul className="md-rows">{[...decisions].reverse().map(d=><li key={d.id}><button type="button" onClick={()=>onOpen('decision',d)}><strong>{d.data.decision}</strong><span>{[d.data.owner,day(d.data.date),d.data.effective].filter(Boolean).join(' · ')}</span></button></li>)}</ul>:<p className="md-muted">No decisions recorded.</p>}</article>
  </div>
 </section>;
}

// ---------- Shared editor ----------
const blank:Record<Kind,Record<string,unknown>>={direction:{name:'',objective:'',description:'',brand:'',priority:'',parent:'',owner:'',team:'Marketing',start:'',end:'',importance:'medium',audiences:[],pillars:[],needs:'',keyMessage:'',valueProposition:'',approach:'',channels:[],cta:'',products:'',kpis:[],budget:null},audience:{name:'',category:'',description:'',needs:'',motivations:'',painPoints:'',criteria:'',language:'',channels:[],journey:'',products:'',messages:'',pillars:[],ctas:'',research:'',evidence:'assumption'},pillar:{name:'',description:'',objective:'',brand:'',keyMessage:'',audiences:[],formats:'',platforms:'',target:null,color:'#f07b64',responsible:'',period:'',order:0},milestone:{title:'',type:'Marketing priority',start:'',end:'',direction:'',project:'',note:''},review:{title:'',period:'',cadence:'monthly',answers:{},actions:[],snapshot:'',completed:false},decision:{decision:'',reason:'',direction:'',evidence:'',owner:'',date:'',effective:'',actions:'',outcome:''},settings:{}};
const TITLES:Record<Kind,string>={direction:'Marketing direction',audience:'Audience',pillar:'Content pillar',milestone:'Roadmap milestone',review:'Marketing review',decision:'Decision',settings:'Settings'};
function Editor({kind,record,seed,payload,content,projects,onLink,onClose,onSaved}:{kind:Kind;record?:DirectionRecord;seed?:Record<string,unknown>;payload:Payload;content:ContentItem[]|null;projects:ProjectItem[]|null;onLink:(recordId:string,type:Link['type'],targetId:string,title:string,remove?:boolean)=>Promise<void>;onClose:()=>void;onSaved:(r:DirectionRecord)=>void}){
 const [v,setV]=useState<Record<string,unknown>>(()=>({...blank[kind],...(seed||{}),...((record?.data||{}) as Record<string,unknown>)}));
 const [section,setSection]=useState('Overview'),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[reason,setReason]=useState(''),[versions,setVersions]=useState<{revision:number;status:string;reason:string;actor:string;at:string}[]|null>(null);
 const can=payload.can,status=record?.status||'draft',locked=kind==='review'&&(record?.data as Review|undefined)?.completed===true;
 const set=(k:string,x:unknown)=>setV(o=>({...o,[k]:x}));
 const recs=(k:Kind)=>payload.records.filter(r=>r.kind===k&&r.status!=='archived');
 const save=async(nextStatus?:Status,extra?:Record<string,unknown>)=>{setBusy(true);setErr('');try{const r=await post<{record:DirectionRecord}>({action:'save',kind,id:record?.id,expectedRevision:record?.revision,data:{...v,...(extra||{})},status:nextStatus,reason});onSaved(r.record);setReason('');}catch(e){setErr(e instanceof Error?e.message:'Could not save.');}finally{setBusy(false);}};
 const sections=kind==='direction'?['Overview','Communication',...(can.kpi?['Performance']:[]),...(record?['Links','History']:[])]:kind==='audience'||kind==='pillar'?['Overview',...(record?['Links','History']:[])]:['Overview',...(record?['History']:[])];
 useEffect(()=>{if(section==='History'&&record&&!versions)void fetch('/api/marketing-direction?history='+record.id,{cache:'no-store'}).then(r=>r.json() as Promise<{versions?:{revision:number;status:string;reason:string;actor:string;at:string}[]}>).then(j=>setVersions(j.versions||[])).catch(()=>setVersions([]));},[section,record,versions]);
 const T=(k:string,label:string,area=false,ph='')=><label className="md-field"><span>{label}</span>{area?<textarea rows={3} value={String(v[k]??'')} placeholder={ph} disabled={locked||!can.edit} onChange={e=>set(k,e.target.value)}/>:<input value={String(v[k]??'')} placeholder={ph} disabled={locked||!can.edit} onChange={e=>set(k,e.target.value)}/>}</label>;
 const D=(k:string,label:string)=><label className="md-field"><span>{label}</span><DateInput type="date" value={String(v[k]??'')} disabled={locked||!can.edit} onChange={e=>set(k,e.target.value)}/></label>;
 const S=(k:string,label:string,opts:[string,string][])=><label className="md-field"><span>{label}</span><select value={String(v[k]??'')} disabled={locked||!can.edit} onChange={e=>set(k,e.target.value)}>{opts.map(([val,l])=><option key={val} value={val}>{l}</option>)}</select></label>;
 const M=(k:string,label:string,opts:[string,string][])=>{const cur=(v[k] as string[])||[];return <div className="md-field"><span>{label}</span><div className="md-chips is-small">{opts.length?opts.map(([val,l])=><button key={val} type="button" aria-pressed={cur.includes(val)} disabled={!can.edit||locked} onClick={()=>set(k,cur.includes(val)?cur.filter(x=>x!==val):[...cur,val])}>{l}</button>):<small className="md-muted">None yet</small>}</div></div>;};
 const brands:[string,string][]=[['','Any brand'],...payload.meta.brands.map(b=>[b,b] as [string,string])];
 const people=recs('audience').map(a=>[a.id,(a.data as Audience).name] as [string,string]),pillarOpts=recs('pillar').map(p=>[p.id,(p.data as Pillar).name] as [string,string]);
 const body=()=>{
  if(section==='History')return <div className="md-history">{versions===null?<p className="md-muted">Loading…</p>:versions.map(h=><div key={h.revision}><History size={14}/><span><strong>{h.reason}</strong><small>{STATUS_LABEL[h.status as Status]||h.status} · {h.actor} · {new Date(h.at).toLocaleString('en-GB',{timeZone:'Asia/Bangkok'})}</small></span></div>)}</div>;
  if(section==='Links'&&record)return <LinksPanel record={record} links={payload.links} content={content} projects={projects} can={can} onLink={onLink}/>;
  switch(kind){
   case 'direction':
    if(section==='Communication')return <div className="md-form">{M('audiences','Target audiences',people)}{M('pillars','Content pillars',pillarOpts)}{T('needs','Customer needs',true)}{T('keyMessage','Key message',true)}{T('valueProposition','Value proposition',true)}{T('approach','Communication approach',true)}{T('cta','Primary call to action')}{T('products','Related products, tours or communities',true)}</div>;
    if(section==='Performance')return <KpiEditor kpis={(v.kpis as Kpi[])||[]} onChange={k=>set('kpis',k)} disabled={!can.edit} budget={can.budget?v.budget as number|null:undefined} onBudget={b=>set('budget',b)}/>;
    return <div className="md-form">{T('name','Direction name')}{T('objective','Business objective',true)}{T('description','Description',true)}<small className="md-muted">Use one line per section. Try “Audience • Families”, “Journey • Discover → Book”, “Colour • Salmon #F9644E” or “Source | https://docs.google.com/…” for a visual brief.</small><div className="md-pair">{S('brand','Brand',brands)}{T('priority','Strategic priority')}</div><div className="md-pair">{S('parent','Parent direction',[['','None'],...recs('direction').filter(d=>d.id!==record?.id).map(d=>[d.id,(d.data as Direction).name] as [string,string])])}{S('importance','Priority',[['high','High'],['medium','Medium'],['low','Low']])}</div><div className="md-pair">{T('owner','Owner')}{T('team','Responsible team')}</div><div className="md-pair">{D('start','Start date')}{D('end','End date')}</div></div>;
   case 'audience':return <div className="md-form">{T('name','Audience name')}<div className="md-pair">{S('category','Category',[['','—'],...payload.meta.audienceCategories.map(c=>[c,c] as [string,string])])}{S('evidence','Based on',[['assumption','Working assumption'],['research','Verified research']])}</div>{T('description','Description',true)}{T('needs','Needs',true)}{T('motivations','Motivations',true)}{T('painPoints','Pain points',true)}{T('criteria','Decision criteria',true)}<div className="md-pair">{T('language','Preferred language')}{T('journey','Typical customer journey')}</div>{T('products','Recommended products and tours',true)}{T('messages','Key messages',true)}{M('pillars','Content pillars',pillarOpts)}{T('ctas','Suggested calls to action')}{T('research','Research references and survey insights',true,'Links or report names. No personal customer data.')}</div>;
   case 'pillar':return <div className="md-form">{T('name','Pillar name')}{T('description','Description',true)}{T('objective','Strategic objective')}<div className="md-pair">{S('brand','Brand',brands)}<label className="md-field"><span>Target share (%)</span><input type="number" min={0} max={100} value={v.target===null||v.target===undefined?'':String(v.target)} disabled={!can.edit} onChange={e=>set('target',e.target.value===''?null:Number(e.target.value))}/></label></div>{T('keyMessage','Key message')}{M('audiences','Target audiences',people)}<div className="md-pair">{T('formats','Recommended formats')}{T('platforms','Suggested platforms')}</div><div className="md-pair">{T('responsible','Responsible person')}{T('period','Applicable period')}</div><div className="md-field"><span>Colour</span><div className="md-swatches">{payload.meta.colors.map(c=><button key={c} type="button" aria-label={c} aria-pressed={v.color===c} style={{background:c}} disabled={!can.edit} onClick={()=>set('color',c)}/>)}</div></div></div>;
   case 'milestone':return <div className="md-form">{T('title','Title')}<div className="md-pair">{S('type','Type',payload.meta.milestoneTypes.map(t=>[t,t] as [string,string]))}{S('direction','Direction',[['','None'],...recs('direction').map(d=>[d.id,(d.data as Direction).name] as [string,string])])}</div><div className="md-pair">{D('start','Start')}{D('end','End')}</div>{S('project','Linked campaign or project',[['','None'],...(projects||[]).map(p=>[p.id,p.title] as [string,string])])}{T('note','Notes',true)}</div>;
   case 'review':{const ans=(v.answers||{}) as Record<string,string>,acts=(v.actions||[]) as Review['actions'];return <div className="md-form">{locked&&<p className="md-note"><Info size={15}/>Completed reviews are fixed so later data changes never rewrite them.</p>}<div className="md-pair">{T('title','Title',false,'Marketing review — January 2027')}{T('period','Period',false,'2027-01')}</div>{S('cadence','Cadence',[['monthly','Monthly'],['quarterly','Quarterly']])}
    {payload.meta.questions.map(([k,label])=><label key={k} className="md-field"><span>{label}</span><textarea rows={2} value={ans[k]||''} disabled={locked||!can.edit} onChange={e=>set('answers',{...ans,[k]:e.target.value})}/></label>)}
    <div className="md-field"><span>Follow-up actions</span>{acts.map((a,i)=><div key={i} className="md-action-row"><input type="checkbox" checked={a.done} disabled={!can.edit} aria-label="Done" onChange={e=>set('actions',acts.map((x,j)=>j===i?{...x,done:e.target.checked}:x))}/><input value={a.text} placeholder="Action" disabled={locked||!can.edit} onChange={e=>set('actions',acts.map((x,j)=>j===i?{...x,text:e.target.value}:x))}/><input value={a.owner} placeholder="Owner" disabled={locked||!can.edit} onChange={e=>set('actions',acts.map((x,j)=>j===i?{...x,owner:e.target.value}:x))}/><DateInput type="date" value={a.due} disabled={locked||!can.edit} onChange={e=>set('actions',acts.map((x,j)=>j===i?{...x,due:e.target.value}:x))}/>{!locked&&can.edit&&<button type="button" aria-label="Remove action" onClick={()=>set('actions',acts.filter((_,j)=>j!==i))}><X size={14}/></button>}</div>)}{!locked&&can.edit&&<button type="button" className="md-link" onClick={()=>set('actions',[...acts,{text:'',owner:'',due:'',done:false}])}>+ Add action</button>}</div>
    {String(v.snapshot||'')&&<details className="md-snapshot"><summary>Performance snapshot at completion</summary><pre>{String(v.snapshot)}</pre></details>}</div>;}
   case 'decision':return <div className="md-form">{T('decision','Decision',true)}{T('reason','Reason',true)}{S('direction','Related direction',[['','None'],...recs('direction').map(d=>[d.id,(d.data as Direction).name] as [string,string])])}{T('evidence','Supporting evidence',true)}<div className="md-pair">{T('owner','Owner')}{D('date','Date')}</div><div className="md-pair">{T('effective','Effective period')}{T('actions','Connected actions')}</div>{T('outcome','Outcome',true)}</div>;
   default:return null;
  }
 };
 const snapshot=()=>JSON.stringify(payload.records.filter(r=>r.kind==='direction'&&r.status==='active').map(r=>({direction:(r.data as Direction).name,kpis:(r.data as Direction).kpis.map(k=>({name:k.name,target:k.target,actual:k.actual,unit:k.unit,source:k.source}))})),null,1);
 const transitions=kind==='direction'&&record?NEXT[status].filter(s=>!NEEDS_APPROVER.includes(s)||can.approve):[];
 const approvedEdit=kind==='direction'&&(status==='approved'||status==='active');
 return <RecordPopup onClose={onClose} className="md-popup">
  <RecordPopupHeader><DialogTitle>{record?String((record.data as {name?:string;title?:string;decision?:string}).name||(record.data as {title?:string}).title||(record.data as {decision?:string}).decision||TITLES[kind]):`New ${TITLES[kind].toLowerCase()}`}</DialogTitle><DialogDescription>{TITLES[kind]}{record&&kind==='direction'?` · ${STATUS_LABEL[status]}`:''}</DialogDescription></RecordPopupHeader>
  {sections.length>1&&<nav className="md-tabs is-small" aria-label="Sections">{sections.map(s=><button key={s} type="button" aria-pressed={section===s} onClick={()=>setSection(s)}>{s}</button>)}</nav>}
  <div className="md-pop-body">{body()}</div>
  {err&&<p className="md-error" role="alert">{err}</p>}
  {can.edit&&!locked&&section!=='History'&&section!=='Links'&&<footer className="md-pop-foot">
   {approvedEdit&&<label className="md-field md-reason"><span>Reason for change (kept in history)</span><input value={reason} onChange={e=>setReason(e.target.value)}/></label>}
   <div className="md-actions">
    {transitions.map(s=><button key={s} type="button" className="md-btn" disabled={busy} onClick={()=>void save(s)}>{s==='review'?'Send to review':s==='approved'?'Approve':s==='active'?'Activate':s==='archived'?'Archive':'Back to draft'}</button>)}
    {kind!=='direction'&&record&&record.status!=='archived'&&kind!=='review'&&<button type="button" className="md-btn" disabled={busy} onClick={()=>void save('archived')}>Archive</button>}
    {kind==='review'&&record&&<button type="button" className="md-btn" disabled={busy} onClick={async()=>{if(await askConfirm('Complete this review? It becomes a fixed record with today’s KPI snapshot.','Complete review'))void save(undefined,{completed:true,snapshot:snapshot()});}}>Complete review</button>}
    <button type="button" className="md-btn is-primary" disabled={busy} onClick={()=>void save(approvedEdit&&!can.approve?'review':undefined)}>{busy?'Saving…':approvedEdit&&!can.approve?'Save and send to review':'Save'}</button>
   </div></footer>}
 </RecordPopup>;
}
function KpiEditor({kpis,onChange,disabled,budget,onBudget}:{kpis:Kpi[];onChange:(k:Kpi[])=>void;disabled:boolean;budget?:number|null;onBudget:(b:number|null)=>void}){
 const up=(i:number,patch:Partial<Kpi>)=>onChange(kpis.map((k,j)=>j===i?{...k,...patch}:k));
 const n=(s:string)=>s===''?null:Number(s);
 return <div className="md-form">{kpis.map((k,i)=><fieldset key={k.id||i} className="md-kpi-edit"><legend>{k.name||'New KPI'}</legend>
  <div className="md-pair"><label className="md-field"><span>KPI name</span><input value={k.name} disabled={disabled} onChange={e=>up(i,{name:e.target.value})}/></label><label className="md-field"><span>Unit</span><input value={k.unit} disabled={disabled} onChange={e=>up(i,{unit:e.target.value})}/></label></div>
  <label className="md-field"><span>Definition and calculation</span><input value={k.method} disabled={disabled} onChange={e=>up(i,{method:e.target.value})}/></label>
  <div className="md-triple">{(['baseline','target','actual'] as const).map(f=><label key={f} className="md-field"><span>{f[0].toUpperCase()+f.slice(1)}</span><input type="number" value={k[f]===null?'':String(k[f])} disabled={disabled} onChange={e=>up(i,{[f]:n(e.target.value)})}/></label>)}</div>
  <div className="md-pair"><label className="md-field"><span>Result source</span><select value={k.source} disabled={disabled} onChange={e=>up(i,{source:e.target.value as Kpi['source']})}><option value="not-connected">Not connected</option><option value="manual">Manual entry with evidence</option></select></label><label className="md-field"><span>Better when</span><select value={k.better} disabled={disabled} onChange={e=>up(i,{better:e.target.value as Kpi['better']})}><option value="up">Higher</option><option value="down">Lower</option></select></label></div>
  {k.source==='manual'&&<label className="md-field"><span>Evidence for the manual result</span><input value={k.evidence} placeholder="Report name or link" disabled={disabled} onChange={e=>up(i,{evidence:e.target.value})}/></label>}
  <div className="md-triple"><label className="md-field"><span>Period</span><input value={k.period} disabled={disabled} onChange={e=>up(i,{period:e.target.value})}/></label><label className="md-field"><span>Responsible</span><input value={k.responsible} disabled={disabled} onChange={e=>up(i,{responsible:e.target.value})}/></label><label className="md-field"><span>Review frequency</span><input value={k.frequency} disabled={disabled} onChange={e=>up(i,{frequency:e.target.value})}/></label></div>
  {!disabled&&<button type="button" className="md-link" onClick={()=>onChange(kpis.filter((_,j)=>j!==i))}>Remove KPI</button>}</fieldset>)}
  {!disabled&&<button type="button" className="md-btn" onClick={()=>onChange([...kpis,{id:'',name:'',unit:'',method:'',baseline:null,target:null,actual:null,source:'not-connected',evidence:'',period:'',responsible:'',frequency:'Monthly',better:'up'}])}><Plus size={15}/>Add KPI</button>}
  {budget!==undefined&&<label className="md-field"><span>Planned budget (THB, authorised viewers only)</span><input type="number" value={budget===null?'':String(budget)} disabled={disabled} onChange={e=>onBudget(n(e.target.value))}/></label>}
 </div>;
}
function LinksPanel({record,links,content,projects,can,onLink}:{record:DirectionRecord;links:Link[];content:ContentItem[]|null;projects:ProjectItem[]|null;can:Caps;onLink:(recordId:string,type:Link['type'],targetId:string,title:string,remove?:boolean)=>Promise<void>}){
 const [pick,setPick]=useState('');const mine=links.filter(l=>l.recordId===record.id);
 const section=(type:Link['type'],label:string,options:{id:string;title:string}[]|null)=><div className="md-field"><span><Link2 size={14}/> {label}</span>
  <ul className="md-list">{mine.filter(l=>l.type===type).map(l=><li key={l.targetId}><span>{options?.find(o=>o.id===l.targetId)?.title||l.title||l.targetId}</span>{can.edit&&<button type="button" className="md-link" onClick={()=>void onLink(record.id,type,l.targetId,l.title,true)}>Remove</button>}</li>)}</ul>
  {can.edit&&options&&<div className="md-pick"><select value={pick.startsWith(type+':')?pick.slice(type.length+1):''} onChange={e=>setPick(type+':'+e.target.value)}><option value="">Select…</option>{options.filter(o=>!mine.some(l=>l.type===type&&l.targetId===o.id)).map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select><button type="button" className="md-btn" disabled={!pick.startsWith(type+':')||pick===type+':'} onClick={()=>{const id=pick.slice(type.length+1),o=options.find(x=>x.id===id);if(o)void onLink(record.id,type,o.id,o.title).then(()=>setPick(''));}}>Link</button></div>}
  {!options&&<small className="md-muted">Studio records are not available.</small>}</div>;
 return <div className="md-form"><p className="md-muted">Links point to the original Studio records; nothing in Studio is copied or changed.</p>{section('project','Campaigns and projects',projects)}{section('content','Studio content',content?.map(c=>({id:c.id,title:c.title}))||null)}</div>;
}
