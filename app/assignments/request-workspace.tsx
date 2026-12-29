'use client';
import { askText } from '@/components/ui/ask';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Plus,Search,SlidersHorizontal,LayoutList,LayoutGrid,Paperclip,MessageSquare,AlertCircle,X,Bookmark,Inbox,RefreshCw} from 'lucide-react';
import {MyExternalRequests} from '@/app/sharing/reviews';
import CoordinatorAttention from '@/app/work/coordinator-attention';
import {WorkRecordDialog} from '@/app/work/record-dialog';
import type {WorkItem} from '@/lib/work/model';
import type {Department} from '@/lib/assignments/model';
import type {RequestContext} from '@/lib/assignments/request-context';
import {ACCEPTANCE_DEPARTMENTS} from '@/lib/assignments/head-policy';
import {REQUEST_TYPES,requestType} from '@/lib/assignments/request-types';
import {TABS,ATTENTION,inTab,attention,status,deadline,nextParty,relevance,latestUpdate,bangkokDay,refOf,type Tab,type Attention,type ViewRequest,type Viewer} from '@/lib/assignments/request-views';
import {loadWorkspace,loadCompleted,readJson,pendingSave,clearPending,saveRequest} from './request-api';
import NewRequestDialog,{deptLabel,type ComposeStart} from './new-request-dialog';
import RequestDetail,{dateText} from './request-detail';
import {usePeople} from './use-people';
import './request-workspace.css';

type Sort='relevance'|'updated'|'oldest'|'deadline';
type Filters={department:string;status:string;priority:string;due:string;type:string};
type ViewState={tab:Tab;attention:Attention|'';filters:Filters;sort:Sort;layout:'table'|'cards';q:string};
type SavedView={name:string;state:Omit<ViewState,'q'>};
const NO_FILTERS:Filters={department:'',status:'',priority:'',due:'',type:''};
const STATUS_GROUPS=[['open','Open'],['mine','Waiting on me'],['info','Needs info'],['progress','In progress'],['blocked','Blocked'],['review','Waiting approval']] as const;
const MAIN:Attention[]=['mine','new','waiting','overdue'],MAIN_LABEL:Record<string,string>={mine:'Needs attention',new:'Incoming',waiting:'Waiting',overdue:'Overdue'};
const short=(d:string)=>d?new Date(d+'T12:00:00+07:00').toLocaleDateString('en-GB',{timeZone:'Asia/Bangkok',day:'numeric',month:'short'}):'';
const ago=(iso:string)=>{const m=Math.round((Date.now()-Date.parse(iso))/60000);return m<60?Math.max(1,m)+'m':m<1440?Math.round(m/60)+'h':Math.round(m/1440)+'d';};

export default function RequestWorkspace({actorEmail,initialDepartment}:{actorEmail:string;initialDepartment?:Department}){
 const me=actorEmail.trim().toLowerCase(),viewKey='la-requests-view:'+me,seenKey='la-requests-seen:'+me,savedKey='la-requests-saved-views:'+me;
 const [items,setItems]=useState<ViewRequest[]>([]),[context,setContext]=useState<RequestContext|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[truncated,setTruncated]=useState(false);
 const [completed,setCompleted]=useState<ViewRequest[]>([]),[completedCursor,setCompletedCursor]=useState<{at:string;id:string}|null>(null),[completedLoaded,setCompletedLoaded]=useState(false),[completedBusy,setCompletedBusy]=useState(false);
 const [view,setView]=useState<ViewState>({tab:'sent',attention:'',filters:NO_FILTERS,sort:'relevance',layout:'table',q:''}),[filtersOpen,setFiltersOpen]=useState(false),[viewsOpen,setViewsOpen]=useState(false),[saved,setSaved]=useState<SavedView[]>([]),[seen,setSeen]=useState<Record<string,string>>({});
 const [selected,setSelected]=useState(''),[compose,setCompose]=useState<ComposeStart|null>(initialDepartment?{department:initialDepartment}:null),[toast,setToast]=useState(''),[pending,setPending]=useState(false),[older,setOlder]=useState(false);
 const [historicalItems,setHistoricalItems]=useState<WorkItem[]>([]),[historicalOpen,setHistoricalOpen]=useState(false),[historicalBusy,setHistoricalBusy]=useState(false),[historicalError,setHistoricalError]=useState(''),[historicalTarget,setHistoricalTarget]=useState<WorkItem|null>(null);
 const lastLoad=useRef(0),names=usePeople(context);
 const viewer:Viewer=useMemo(()=>({email:me,leads:context?.incomingDepartments||[]}),[me,context]);
 const refresh=useCallback(async(signal?:AbortSignal)=>{lastLoad.current=Date.now();try{const w=await loadWorkspace(signal);if(signal?.aborted)return;setItems(w.requests);setContext(w.context);setTruncated(w.truncated);setError('');}catch(e){if(!signal?.aborted)setError(e instanceof Error?e.message:'Requests could not be loaded.');}finally{if(!signal?.aborted)setLoading(false);}},[]);
 const refreshCompleted=useCallback(async(more=false)=>{setCompletedBusy(true);try{const b=await loadCompleted(more?completedCursor||undefined:undefined);setCompleted(old=>more?[...old,...b.requests.filter(n=>!old.some(o=>o.id===n.id))]:b.requests);setCompletedCursor(b.nextCursor);setCompletedLoaded(true);}catch(e){setError(e instanceof Error?e.message:'Completed requests could not be loaded.');}finally{setCompletedBusy(false);}},[completedCursor]);
 // Restore the last view, then honour links: ?request= opens that request; ?view=incoming; ?compose=1 with a source record.
 useEffect(()=>{try{const v=JSON.parse(sessionStorage.getItem(viewKey)||'null');if(v)setView(x=>({...x,...v}));}catch{}try{setSaved(JSON.parse(localStorage.getItem(savedKey)||'[]'));setSeen(JSON.parse(localStorage.getItem(seenKey)||'{}'));}catch{}
  const p=new URLSearchParams(location.search);if(p.get('request'))setSelected(p.get('request')!);if(p.get('view')==='incoming')setView(x=>({...x,tab:'incoming',attention:''}));
  if(!initialDepartment&&p.get('compose')==='1'){const sys=p.get('sourceSystem'),kind=p.get('sourceKind'),id=p.get('sourceId');setCompose({...(sys&&kind&&id?{source:{system:sys,kind,id}}:{}),...(p.get('department')&&ACCEPTANCE_DEPARTMENTS.some(d=>d.id===p.get('department'))?{department:p.get('department') as Department}:{}),...(p.get('title')?{title:p.get('title')!.slice(0,200)}:{})});}
  setPending(!!pendingSave(me));
  const pop=()=>{const id=new URLSearchParams(location.search).get('request');setSelected(id||'');};window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);
 },[]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{const c=new AbortController();void refresh(c.signal);return()=>c.abort();},[refresh]);
 useEffect(()=>{try{const {q:_q,...rest}=view;sessionStorage.setItem(viewKey,JSON.stringify(rest));}catch{}},[view,viewKey]);
 useEffect(()=>{if(view.tab==='completed'&&!completedLoaded&&!completedBusy)void refreshCompleted();},[view.tab,completedLoaded,completedBusy,refreshCompleted]);
 // No polling: refresh when the person comes back to the tab (at most once a minute) or when other work changes.
 useEffect(()=>{const back=()=>{if(!document.hidden&&Date.now()-lastLoad.current>60000&&!compose)void refresh();};const changed=()=>void refresh();document.addEventListener('visibilitychange',back);window.addEventListener('focus',back);window.addEventListener('la-work-change',changed);return()=>{document.removeEventListener('visibilitychange',back);window.removeEventListener('focus',back);window.removeEventListener('la-work-change',changed);};},[refresh,compose]);
 function setUrl(id:string){const u=new URL(location.href);if(id)u.searchParams.set('request',id);else u.searchParams.delete('request');history.replaceState(history.state,'',u);}
 function openRequest(r:ViewRequest){setSelected(r.id);setUrl(r.id);const next={...seen,[r.id]:r.updatedAt};setSeen(next);try{localStorage.setItem(seenKey,JSON.stringify(next));}catch{}}
 const today=bangkokDay(),all=items;
 const counts=useMemo(()=>{const c:Record<string,number>={};for(const r of all)for(const a of attention(r,viewer,today))c[a]=(c[a]||0)+1;return c;},[all,viewer,today]);
 const tabCounts=useMemo(()=>Object.fromEntries((['sent','incoming','assigned','approvals','drafts'] as Tab[]).map(t=>[t,all.filter(r=>inTab(r,t,viewer)).length])),[all,viewer]);
 const visibleTabs=TABS.filter(t=>t.id==='incoming'?viewer.leads.length>0||tabCounts.incoming>0:t.id==='approvals'?viewer.leads.length>0||tabCounts.approvals>0:true);
 const source=view.tab==='completed'&&!view.attention?completed:all;
 const list=useMemo(()=>{const q=view.q.trim().toLowerCase(),f=view.filters;
  const rows=source.filter(r=>{
   if(view.attention?!attention(r,viewer,today).has(view.attention):!inTab(r,view.tab,viewer))return false;
   if(f.department&&r.origin.receivingDepartment!==f.department&&r.origin.senderDepartment!==f.department)return false;
   if(f.priority&&(r.brief.work?.priority||'Normal')!==f.priority)return false;if(f.type&&r.brief.requestType!==f.type)return false;
   const d=deadline(r,today);if(f.due==='overdue'&&d.state!=='overdue'||f.due==='today'&&d.state!=='today'||f.due==='week'&&!(d.gap!==null&&d.gap>=0&&d.gap<=7)||f.due==='none'&&d.date)return false;
   const st=r.currentTask?.status;if(f.status==='mine'&&nextParty(r,viewer).party!=='me'||f.status==='info'&&r.state!=='clarifying'||f.status==='progress'&&st!=='In progress'||f.status==='blocked'&&st!=='Blocked'||f.status==='review'&&st!=='Submitted for review'||f.status==='open'&&['Done','Cancelled'].includes(st||''))return false;
   if(q&&![r.brief.outcome,r.id,refOf(r.id),r.origin.submittedBy,names(r.origin.submittedBy),r.brief.deliverables,deptLabel(r.origin.receivingDepartment),requestType(r.brief.requestType)?.label||'',r.currentTask?.ownerEmail||'',r.origin.source?.id||''].some(v=>v.toLowerCase().includes(q)))return false;return true;});
  return rows.sort((a,b)=>view.sort==='updated'?b.updatedAt.localeCompare(a.updatedAt):view.sort==='oldest'?a.createdAt.localeCompare(b.createdAt):view.sort==='deadline'?(deadline(a,today).date||'9999').localeCompare(deadline(b,today).date||'9999'):relevance(a,b,viewer,today));
 },[source,view,viewer,today,names]);
 const filterCount=Object.values(view.filters).filter(Boolean).length;
 function pickTab(tab:Tab){setView(v=>({...v,tab,attention:''}));}
 function pickAttention(a:Attention){setView(v=>({...v,attention:v.attention===a?'':a}));}
 async function saveView(){const name=await askText({title:'Save this view',label:'Name',value:(view.attention?MAIN_LABEL[view.attention]||ATTENTION.find(x=>x.id===view.attention)?.label:TABS.find(t=>t.id===view.tab)?.label)||'My view'});if(!name)return;const {q:_q,...state}=view;const next=[...saved.filter(s=>s.name!==name),{name:name.slice(0,40),state}].slice(-12);setSaved(next);try{localStorage.setItem(savedKey,JSON.stringify(next));}catch{}setViewsOpen(false);}
 function removeView(name:string){const next=saved.filter(s=>s.name!==name);setSaved(next);try{localStorage.setItem(savedKey,JSON.stringify(next));}catch{}}
 async function retryPending(){const body=pendingSave(me);if(!body){setPending(false);return;}try{await saveRequest(me,body);setPending(false);setToast('The unconfirmed save is now confirmed.');void refresh();}catch(e){setToast(e instanceof Error?e.message:'Still not confirmed.');}}
 async function loadHistorical(){setHistoricalOpen(true);setHistoricalBusy(true);setHistoricalError('');try{const r=await fetch('/api/work/ownership?view=sent',{cache:'no-store',signal:AbortSignal.timeout(45000)}),b=await readJson<{items:WorkItem[]}>(r);if(!r.ok)throw Error(b.error);setHistoricalItems(b.items||[]);}catch(e){setHistoricalError(e instanceof Error?e.message:'Historical source unavailable.');}finally{setHistoricalBusy(false);}}
 const unread=(r:ViewRequest)=>r.origin.submittedBy!==me||r.state!=='draft'?(seen[r.id]?r.updatedAt>seen[r.id]:Date.now()-Date.parse(r.updatedAt)<3*86400000&&r.origin.submittedBy!==me):false;
 const col=view.attention?'mixed':view.tab;
 const who=(r:ViewRequest)=>{const o=r.currentTask?.ownerEmail||r.acceptance?.ownerEmail||r.brief.work?.recipientEmail||r.directOwner;return o?names(o):'Team queue';};
 const party=(r:ViewRequest)=>{const n=nextParty(r,viewer);return n.party==='me'?'You':n.party==='requester'?names(n.who):n.party==='department'?deptLabel(n.who):n.party?names(n.who):'';};
 const Due=({r}:{r:ViewRequest})=>{const d=deadline(r,today);return d.date?<span className="rq-due" data-state={d.state}>{d.state==='today'?'Today':d.state==='overdue'?short(d.date)+' · late':short(d.date)}{d.changed&&<i title={'Requested '+dateText(d.requested)}>*</i>}</span>:<span className="rq-muted">—</span>;};
 const Status=({r}:{r:ViewRequest})=>{const s=status(r);return <span className="request-status" data-tone={s.tone}>{s.label}</span>;};
 const Marks=({r}:{r:ViewRequest})=><>{!!r.fileCount&&<span className="rq-mark" title={r.fileCount+' attachments'}><Paperclip size={12}/>{r.fileCount}</span>}{!!r.messageCount&&<span className="rq-mark" title={r.messageCount+' messages'}><MessageSquare size={12}/>{r.messageCount}</span>}</>;
 return <section className="rq" aria-label="My Requests">
  <header className="rq-head"><h2 className="sr-only">My Requests</h2>
   <div className="rq-counters" role="group" aria-label="Attention filters">{MAIN.map(a=><button key={a} type="button" className="rq-counter" data-kind={a} aria-pressed={view.attention===a} onClick={()=>pickAttention(a)}><b>{counts[a]||0}</b><span>{MAIN_LABEL[a]}</span></button>)}
    {(['answer','approve','today','returned','unassigned'] as Attention[]).filter(a=>counts[a]).map(a=><button key={a} type="button" className="rq-counter is-minor" data-kind={a} aria-pressed={view.attention===a} onClick={()=>pickAttention(a)}><b>{counts[a]}</b><span>{ATTENTION.find(x=>x.id===a)!.label}</span></button>)}</div>
   <button type="button" className="rq-new" onClick={()=>setCompose({})}><Plus size={17}/><span>New request</span></button>
  </header>
  <nav className="rq-tabs" aria-label="Request views">{visibleTabs.map(t=><button key={t.id} type="button" aria-pressed={!view.attention&&view.tab===t.id} onClick={()=>pickTab(t.id)}><span className="rq-tab-long">{t.label}</span><span className="rq-tab-short">{t.short}</span>{t.id!=='completed'&&tabCounts[t.id]>0&&<small>{tabCounts[t.id]}</small>}</button>)}
   {tabCounts.drafts>0&&<button type="button" className="rq-drafts" aria-pressed={!view.attention&&view.tab==='drafts'} onClick={()=>pickTab('drafts')}>Drafts <small>{tabCounts.drafts}</small></button>}</nav>
  <div className="rq-toolbar">
   <label className="rq-search"><Search size={16}/><input type="search" value={view.q} placeholder="Search requests…" aria-label="Search requests" onChange={e=>setView(v=>({...v,q:e.target.value}))}/></label>
   <select className="rq-desk" aria-label="Department" value={view.filters.department} onChange={e=>setView(v=>({...v,filters:{...v.filters,department:e.target.value}}))}><option value="">All departments</option>{ACCEPTANCE_DEPARTMENTS.map(d=><option key={d.id} value={d.id}>{d.label}</option>)}</select>
   <select className="rq-desk" aria-label="Status" value={view.filters.status} onChange={e=>setView(v=>({...v,filters:{...v.filters,status:e.target.value}}))}><option value="">Any status</option>{STATUS_GROUPS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
   <div className="rq-pop-wrap"><button type="button" className="rq-tool" aria-expanded={filtersOpen} onClick={()=>{setFiltersOpen(v=>!v);setViewsOpen(false);}}><SlidersHorizontal size={16}/><span>Filters</span>{filterCount>0&&<small>{filterCount}</small>}</button>
    {filtersOpen&&<div className="rq-pop rq-sheet" role="dialog" aria-label="Filters"><div className="rq-sheet-head"><strong>Filters</strong><button type="button" aria-label="Close filters" onClick={()=>setFiltersOpen(false)}><X size={18}/></button></div>
     <label className="rq-mobile">Department<select value={view.filters.department} onChange={e=>setView(v=>({...v,filters:{...v.filters,department:e.target.value}}))}><option value="">All departments</option>{ACCEPTANCE_DEPARTMENTS.map(d=><option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
     <label className="rq-mobile">Status<select value={view.filters.status} onChange={e=>setView(v=>({...v,filters:{...v.filters,status:e.target.value}}))}><option value="">Any status</option>{STATUS_GROUPS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
     <label>Priority<select value={view.filters.priority} onChange={e=>setView(v=>({...v,filters:{...v.filters,priority:e.target.value}}))}><option value="">Any priority</option>{['Urgent','High','Normal','Low'].map(p=><option key={p}>{p}</option>)}</select></label>
     <label>Deadline<select value={view.filters.due} onChange={e=>setView(v=>({...v,filters:{...v.filters,due:e.target.value}}))}><option value="">Any deadline</option><option value="overdue">Overdue</option><option value="today">Due today</option><option value="week">Next 7 days</option><option value="none">No deadline</option></select></label>
     <label>Request type<select value={view.filters.type} onChange={e=>setView(v=>({...v,filters:{...v.filters,type:e.target.value}}))}><option value="">Any type</option>{REQUEST_TYPES.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
     <label>Sort by<select value={view.sort} onChange={e=>setView(v=>({...v,sort:e.target.value as Sort}))}><option value="relevance">Most relevant</option><option value="updated">Latest update</option><option value="deadline">Nearest deadline</option><option value="oldest">Oldest request</option></select></label>
     <div className="rq-sheet-actions"><button type="button" disabled={!filterCount} onClick={()=>setView(v=>({...v,filters:NO_FILTERS}))}>Clear</button><button type="button" className="request-primary" onClick={()=>setFiltersOpen(false)}>Done</button></div></div>}</div>
   <div className="rq-pop-wrap"><button type="button" className="rq-tool rq-icon-only" aria-label="Saved views" aria-expanded={viewsOpen} onClick={()=>{setViewsOpen(v=>!v);setFiltersOpen(false);}}><Bookmark size={16}/></button>
    {viewsOpen&&<div className="rq-pop rq-sheet rq-views" role="menu"><div className="rq-sheet-head"><strong>Saved views</strong><button type="button" aria-label="Close saved views" onClick={()=>setViewsOpen(false)}><X size={18}/></button></div>{saved.map(s=><div key={s.name} className="rq-view-row"><button type="button" role="menuitem" onClick={()=>{setView(v=>({...v,...s.state}));setViewsOpen(false);}}>{s.name}</button><button type="button" aria-label={'Remove '+s.name} onClick={()=>removeView(s.name)}><X size={14}/></button></div>)}{!saved.length&&<p className="rq-muted">Save the current tab and filters to come back to them.</p>}<button type="button" className="rq-save-view" onClick={saveView}>Save current view</button></div>}</div>
   <div className="rq-layout rq-desk" role="group" aria-label="Layout"><button type="button" aria-label="Table" aria-pressed={view.layout==='table'} onClick={()=>setView(v=>({...v,layout:'table'}))}><LayoutList size={16}/></button><button type="button" aria-label="Cards" aria-pressed={view.layout==='cards'} onClick={()=>setView(v=>({...v,layout:'cards'}))}><LayoutGrid size={16}/></button></div>
  </div>
  {view.attention&&<p className="rq-active-filter">{MAIN_LABEL[view.attention]||ATTENTION.find(a=>a.id===view.attention)?.label} · {list.length}<button type="button" onClick={()=>setView(v=>({...v,attention:''}))}><X size={14}/>Clear</button></p>}
  {pending&&<p className="request-warning" role="status"><AlertCircle size={15}/>A save from earlier was not confirmed.<button type="button" onClick={()=>void retryPending()}>Retry it</button><button type="button" onClick={()=>{clearPending(me);setPending(false);}}>Dismiss</button></p>}
  {context&&!context.routingAvailable&&<p className="request-warning" role="status"><AlertCircle size={15}/>Department routing could not be verified. You can still save drafts; sending will work again once routing is back.</p>}
  {error&&<p className="request-error" role="alert">{error}<button type="button" onClick={()=>{setLoading(true);void refresh();}}><RefreshCw size={14}/>Try again</button></p>}
  {toast&&<p className="request-notice" role="status">{toast}<button type="button" aria-label="Dismiss" onClick={()=>setToast('')}><X size={14}/></button></p>}
  {loading?<div className="rq-skeleton" aria-busy="true">{[0,1,2,3,4].map(i=><span key={i}/>)}</div>
  :!list.length?<div className="rq-empty"><Inbox size={22}/><strong>{view.q||filterCount?'No requests match':view.attention?'Nothing here right now':view.tab==='sent'?'You have no open requests':view.tab==='incoming'?'No incoming requests':view.tab==='assigned'?'Nothing assigned to you':view.tab==='approvals'?'No decisions waiting':view.tab==='drafts'?'No drafts':completedBusy?'Loading…':'No completed requests yet'}</strong>{view.tab==='sent'&&!view.q&&!filterCount&&!view.attention&&<button type="button" className="request-primary" onClick={()=>setCompose({})}><Plus size={15}/>New request</button>}</div>
  :<div className={'rq-list is-'+view.layout} data-col={col}>
   <div className="rq-row rq-row-head" aria-hidden="true"><span>Request</span><span className="c-type">Type</span><span className="c-dept">{col==='incoming'||col==='assigned'||col==='approvals'?'From':'Department'}</span><span className="c-who">{col==='sent'?'Responsible':'Waiting on'}</span><span className="c-due">Deadline</span><span className="c-status">Status</span><span className="c-upd">Updated</span></div>
   {list.map(r=>{const fromMe=r.origin.submittedBy===me,type=requestType(r.brief.requestType);return <button key={r.id} type="button" className="rq-row" data-unread={unread(r)||undefined} onClick={()=>openRequest(r)}>
    <span className="c-title"><strong>{unread(r)&&<i className="rq-dot" aria-label="Updated"/>}{r.brief.outcome}</strong><small><span className="rq-ref">{refOf(r.id)}</span>{latestUpdate(r)}<Marks r={r}/></small></span>
    <span className="c-type">{type?.label||'General'}</span>
    <span className="c-dept">{fromMe?deptLabel(r.origin.receivingDepartment):<>{names(r.brief.requesterEmail||r.origin.submittedBy)}{r.origin.senderDepartment&&<small>{deptLabel(r.origin.senderDepartment)}</small>}</>}</span>
    <span className="c-who">{col==='sent'?who(r):party(r)||'—'}</span>
    <span className="c-due"><Due r={r}/></span><span className="c-status"><Status r={r}/></span><span className="c-upd">{ago(r.updatedAt)}</span>
    <span className="c-card"><span><Status r={r}/>{fromMe?deptLabel(r.origin.receivingDepartment):names(r.origin.submittedBy)}</span><span>{who(r)}<Due r={r}/></span></span>
   </button>;})}
  </div>}
  {view.tab==='completed'&&!view.attention&&completedCursor&&<button type="button" className="rq-more" disabled={completedBusy} onClick={()=>void refreshCompleted(true)}>{completedBusy?'Loading…':'Load more'}</button>}
  {truncated&&<p className="rq-muted">Showing your 400 most recently updated open requests. Use search or filters to narrow down.</p>}
  <details className="rq-older" open={older} onToggle={e=>setOlder(e.currentTarget.open)}><summary className="site-native-chevron">More: external reviews, older assignments{viewer.leads.length?', coordinator overview':''}</summary>{older&&<>
   <MyExternalRequests/>
   <details className="coordinator-attention" open={historicalOpen} onToggle={e=>setHistoricalOpen(e.currentTarget.open)}><summary className="site-native-chevron" onClick={event=>{event.preventDefault();if(historicalOpen)setHistoricalOpen(false);else if(!historicalItems.length)void loadHistorical();else setHistoricalOpen(true);}}>Older assignments from original sources</summary>{historicalBusy&&<p role="status">Checking original source assignments…</p>}{historicalError&&<p role="alert">{historicalError}</p>}{historicalItems.map(item=><p key={item.key}><button type="button" className="request-link" onClick={()=>setHistoricalTarget({...item,responsibility:'followup',originalRef:item.key})}>{item.title} · {item.source.id}</button><small> · {item.owner||'Unassigned'} · {item.status}</small></p>)}{!historicalBusy&&!historicalError&&historicalOpen&&!historicalItems.length&&<p>No verified older assignments found.</p>}</details>
   {viewer.leads.length>0&&<CoordinatorAttention/>}
  </>}</details>
  {historicalTarget&&<WorkRecordDialog item={historicalTarget} onClose={()=>setHistoricalTarget(null)}/>}
  <button type="button" className="rq-fab" onClick={()=>setCompose({})}><Plus size={20}/>New request</button>
  {compose&&<NewRequestDialog key={compose.draft?.id||compose.again?.id||'new'} actorEmail={me} context={context} start={compose} onClose={()=>setCompose(null)} onSaved={(id,sent)=>{setCompose(null);setToast(sent?'Request sent. You will see updates here.':'Draft saved. Only you can see it.');void refresh();if(view.tab==='completed')void refreshCompleted();if(!sent)setView(v=>({...v,tab:'drafts',attention:''}));else setView(v=>({...v,tab:'sent',attention:''}));void id;}}/>}
  {selected&&!compose&&<RequestDetail key={selected} id={selected} actorEmail={me} context={context} names={names} onClose={()=>{setSelected('');setUrl('');}} onChanged={()=>{void refresh();if(completedLoaded)void refreshCompleted();}} onEdit={r=>setCompose({draft:r})} onAgain={r=>{setSelected('');setUrl('');setCompose({again:r});}}/>}
 </section>;
}
