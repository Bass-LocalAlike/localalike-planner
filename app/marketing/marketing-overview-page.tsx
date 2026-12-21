"use client";
import {FeedPost,feedHref} from '@/app/studio/post-card';
import {useEffect,useRef,useState} from 'react';
import {RefreshCw} from 'lucide-react';
import type {WorkFeed,WorkItem} from '@/lib/work/model';
import type {InboxNotice} from '@/lib/workforce/inbox-model';
import type {SavedRequest} from '@/lib/assignments/request-store';
import type {PermissionMap,PageKey} from '@/lib/page-permissions';
import type {CompanyRecord} from '@/lib/company/modules';

type Row={post?:WorkItem;title:string;detail:string;href:string;progress?:number;date?:string};
type Meta={trend:{date:string;reach:number;interactions:number}[];totals:{reach:number;interactions:number;clicks:number};adSpend:{status:string;amount:number|null;currency:string};warnings?:string[]};
type Log={rows:{values:string[]}[];headers?:string[];schema?:{headers:string[]};total:number};
type Data={restricted?:boolean;work?:WorkFeed;requests?:SavedRequest[];issues?:Log;budgets?:CompanyRecord[];expenses?:CompanyRecord[];meta?:Meta;leads?:number};
type Inbox={notices:InboxNotice[];error:string;loading:boolean;refresh:()=>void};
const views=['Overview','Performance','Budget','Campaigns','Production'];
const colors=['#df545e','#e38d32','#237ad6','#9066d8','#c88e18','#748ba1'];
const fmt=(n?:number)=>n==null||!Number.isFinite(n)?'Unavailable':n.toLocaleString('en-US',{maximumFractionDigits:1});
const money=(n?:number)=>n==null?'Unavailable':'฿'+fmt(n);
const done=(s:string)=>/^(posted|published|done|completed?|closed|resolved|finished|cancelled|canceled|archived|withdrawn|declined)$/i.test(s.trim());
const review=(s:string)=>/review|pending approval|awaiting approval|submitted/i.test(s);
function record(w:WorkItem):Row{
 const t=w.taskProgress;
 return {post:w.source.table==='Planner'?w:undefined,title:w.title,href:w.reviewHref||w.source.href,date:w.end,detail:[w.presentation?.label||w.status,w.owner,w.end].filter(Boolean).join(' · '),progress:t?.total?Math.round(t.completed/t.total*100):w.progress};
}
function openRecord(href:string){
 if(!/^\/(?!\/)/.test(href)||new URL(href,location.origin).origin!==location.origin)return;
 window.history.pushState({},'',href);window.dispatchEvent(new PopStateEvent('popstate'));
}
function List({rows,empty='No items'}:{rows?:Row[];empty?:string}){
 return <div className="mo-list">{!rows?'Unavailable':!rows.length?empty:rows.map((r,i)=><button key={i} onClick={event=>openRecord(feedHref(r.href,r.post,event))}>{r.post?<FeedPost item={r.post} detail={r.detail}/>:<span><b>{r.title}</b><small>{r.detail}</small></span>}{r.progress!=null&&<span className="mo-progress"><progress value={r.progress} max={100}/>{r.progress}%</span>}<span aria-hidden>›</span></button>)}</div>
}
function chart(points:{date:string;amount:number}[]){
 const max=Math.max(1,...points.map(p=>p.amount));
 return points.length?<div className="mo-chart"><div>{points.map(p=><button key={p.date} title={p.date+' · '+fmt(p.amount)} aria-label={p.date+' · '+fmt(p.amount)} style={{height:Math.max(1,p.amount/max*100)+'%'}}/>)}</div><footer><span>{points[0].date}</span><span>{points[points.length-1].date}</span></footer></div>:<p>Meta data unavailable</p>
}
export default function MarketingOverviewPage({permissions,inbox}:{permissions:PermissionMap;inbox:Inbox}){
 const [view,tab]=useState(0),[days,period]=useState(30),[pulse,refresh]=useState(0),[data,set]=useState<Data>({}),[loading,busy]=useState(true),[drawer,show]=useState(''),[metric,choose]=useState<'reach'|'interactions'>('reach');
 const dialog=useRef<HTMLDialogElement>(null),root=useRef<HTMLElement>(null);
 const allowed=(k:PageKey)=>['read','edit'].includes(permissions[k]);
 useEffect(()=>{
  const resize=()=>{const el=root.current;if(el)el.style.setProperty('--mo-height',Math.max(506,innerHeight-el.getBoundingClientRect().top-31)+'px')};
  resize();window.addEventListener('resize',resize);
  const changed=()=>refresh(v=>v+1);
  window.addEventListener('la-work-change',changed);window.addEventListener('la-workforce-confirmed',changed);
  return()=>{window.removeEventListener('resize',resize);window.removeEventListener('la-work-change',changed);window.removeEventListener('la-workforce-confirmed',changed)};
 },[]);
 useEffect(()=>{
  const c=new AbortController();
  const can=(key:PageKey)=>['read','edit'].includes(permissions[key]);
   const result:Data={};
   const update=(patch:Data)=>{if(!c.signal.aborted){Object.assign(result,patch);set({...result})}};
  async function read<T,>(url:string):Promise<T>{
   const res=await fetch(url,{cache:'no-store',signal:AbortSignal.any([c.signal,AbortSignal.timeout(30000)])});
   if(res.status===403&&url.startsWith('/api/assignments'))update({restricted:true});
   if(!res.ok)throw Error();return res.json()
  }
  async function load(){
   busy(true);set({});
   async function incoming(){
    const all:SavedRequest[]=[];const q=new URLSearchParams({view:'incoming',department:'marketing'});
    for(let page=0;page<50;page++){
     const x=await read<{requests:SavedRequest[];nextCursor?:{at:string;id:string}}>('/api/assignments?'+q);
     all.push(...x.requests.filter(r=>r.origin.receivingDepartment==='marketing'&&['submitted','awaiting_acceptance','clarifying'].includes(r.state)));
     if(!x.nextCursor){update({requests:all});return}
     q.set('beforeAt',x.nextCursor.at);q.set('beforeId',x.nextCursor.id);
    }
   }
   await Promise.allSettled([
    can('marketing.tasks')&&read<WorkFeed>('/api/work?scope=marketing').then(work=>{if(Array.isArray(work.items)&&work.sources.some(s=>s.id==='marketing'&&s.state==='ready'))update({work})}),
    can('overview')&&incoming(),
    can('marketing.operation_log')&&(async()=>{
     let rows:Log['rows']=[];
     for(let page=0;page<20;page++){
      const issues:Log=await read('/api/marketing-operations?module=operationLog&sheet=Operation+Log&limit=500&offset='+rows.length);
      rows=rows.concat(issues.rows);
      if(!issues.rows.length||rows.length>=issues.total||!Number.isFinite(issues.total)||page===19){update({issues:{...issues,rows}});break}
     }
    })(),
    can('marketing.leads')&&read<Log>('/api/marketing-operations?module=leads&sheet=Leads&limit=1').then(l=>update({leads:l.total})),
    can('finance.budgets')&&read<{records:CompanyRecord[]}>('/api/company?module=budgets').then(x=>{if(Array.isArray(x.records))update({budgets:x.records})}),
    can('finance.expenses')&&read<{records:CompanyRecord[]}>('/api/company?module=expenses').then(x=>{if(Array.isArray(x.records))update({expenses:x.records})}),
    can('marketing.performance')&&read<Meta>('/api/meta/overview?days='+days).then(meta=>{if(Array.isArray(meta.trend)&&meta.totals)update({meta})})
   ]);
   if(!c.signal.aborted)busy(false)
  }
  void load();return()=>c.abort()
 },[days,pulse,permissions]);
 useEffect(()=>{if(drawer)dialog.current?.showModal();else dialog.current?.close()},[drawer]);
 const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'});
 const work=data.work?.items.filter(w=>w.department==='marketing'),live=work?.filter(w=>!done(w.status)),campaigns=allowed('marketing.projects')?work?.filter(w=>w.source.table==='Project'):undefined,projects=campaigns?.filter(w=>!done(w.status)),posts=allowed('marketing.content_studio')?work?.filter(w=>w.source.table==='Planner'&&!/cancel|archiv/i.test(w.status)):undefined;
 const groups=['Overdue','Issues & blockers','New requests','Pending review','Budget alerts','Unassigned'];
 const buckets:Row[][]=groups.map(()=>[]);
 const tasks=live?.filter(w=>['Tracker','Task'].includes(w.source.table)||w.kind==='work.task');
 const seen=new Set<string>();
 function add(i:number,r:Row,key=r.href){key=i+"|"+key;if(!seen.has(key)){seen.add(key);buckets[i].push(r)}}
 for(const w of live||[]){
  if(w.end&&/^\d{4}-\d{2}-\d{2}$/.test(w.end)&&w.end<today)add(0,record(w));
  if(w.blocker||/block|failed|issue/i.test(w.status))add(1,record(w));
  if(review(w.status)||w.responsibility==='review')add(3,record(w));
  if(tasks?.includes(w)&&!w.owner&&!w.ownerEmail)add(5,record(w))
 }
 for(const n of inbox.notices){
  if(!n.href||!/^\/(studio|marketing-work|projects|tasks|operation-log|my-requests)(\?|$)/.test(n.href))continue;
  if(!/^(\/studio|\/marketing-work|\/operation-log)/.test(n.href)&&!n.href.includes('department=marketing'))continue;
  const i=n.overdue?0:n.tone==='blocker'?1:n.tone==='approval'?3:-1;
  if(i>=0)add(i,{title:n.title,detail:n.detail,href:n.href})
 }
 for(const r of data.requests||[])add(2,{title:r.brief.outcome,detail:[r.origin.senderDepartment||r.origin.submittedBy,r.state.replaceAll('_',' '),r.brief.requestedDate].filter(Boolean).join(' · '),href:'/my-requests?view=incoming&department=marketing&request='+encodeURIComponent(r.id)});
 const log=data.issues,headers=log?.schema?.headers||log?.headers||[],status=headers.findIndex(h=>/^(status|issue status|resolution status)$/i.test(h)),title=headers.findIndex(h=>/^(issue|title|description|issue description|problem|subject)$/i.test(h));
 if(status>=0)log?.rows.forEach((r,i)=>{if(r.values[status]&&!done(r.values[status]))add(1,{title:r.values[title]||'Operation Log',detail:r.values[status],href:'/operation-log'},'log'+i)});
 const amounts=(list:CompanyRecord[]|undefined,id:string,states:string[])=>{
  const ns=list?.filter(r=>r.fields?.project===id&&states.includes(r.status)).map(r=>Number(r.fields.amount?.trim().replaceAll(',','')||NaN));
  return ns?.length&&ns.every(Number.isFinite)?ns.reduce((a,b)=>a+b,0):undefined
 };
 const budgets=campaigns?.map(w=>{
  const id=w.source.id,b=amounts(data.budgets,id,['Approved']),spent=amounts(data.expenses,id,['Approved','Reimbursed']);
  const row={title:w.title,detail:'Approved '+money(b)+' · Claims '+money(spent),href:w.source.href+'&tab=Budget',progress:b&&spent!=null?Math.round(spent/b*100):undefined};
  if(b!=null&&spent!=null&&spent>b)add(4,row);return {row,b,spent}
 });
 const budgetRows=budgets?.filter(x=>x.b!=null||x.spent!=null).map(x=>x.row);
 const sum=(k:'b'|'spent')=>{const values=budgets?.flatMap(x=>x[k]==null?[]:[x[k]]);return values?.length?values.reduce((a,b)=>a+b,0):undefined};
 const states=['Planned / other','In production','In review','Published'];
 const pipeline=states.map(()=>[] as Row[]);
 posts?.forEach(w=>pipeline[/published|posted/i.test(w.status)?3:review(w.status)?2:/progress|produc|ready|design|editing/i.test(w.status)?1:0].push(record(w)));
 const lists:Record<string,Row[]|undefined>={'Campaigns':projects?.map(record),'Production':posts?.map(record),'Budget':budgetRows,'Open tasks':tasks?.map(record)};
 groups.forEach((g,i)=>lists[g]=buckets[i]);states.forEach((g,i)=>lists[g]=pipeline[i]);
 const partial=!data.work||data.work.sources.some(s=>s.state==="unavailable");
 const missing=[partial,partial||allowed('marketing.operation_log')&&(!log||status<0||log.total>log.rows.length),!data.requests,partial,!budgets||!budgetRows?.length||!data.budgets||!data.expenses,partial];
 const report=data.meta;
 const published=posts?.filter(w=>/published|posted/i.test(w.status)&&w.start);
 const activity=Array.from({length:days},(_,i)=>{
  const date=new Date(Date.parse(today)-(days-1-i)*86400000).toISOString().slice(0,10);
  return {date,amount:published?.filter(w=>w.start===date).length||0}
 });
 const series=report?.trend.map(p=>({date:p.date,amount:p[metric]}));
 const noAccess=drawer==='New requests'&&data.restricted;
 const stats=[['Active campaigns',fmt(projects?.length),'Campaigns'],['Open tasks',fmt(tasks?.length),'Open tasks'],['Content',fmt(posts?.length),'Production'],['Leads · all time',fmt(data.leads),'Leads'],['Meta spend · '+days+'d',report?.adSpend?.status==='complete'&&report.adSpend.amount!=null?fmt(report.adSpend.amount)+' '+report.adSpend.currency:'Unavailable','Performance']];
 const sections=[
 <article key="attention"><header><h3>Needs attention</h3><small>All dates{inbox.error||missing.some(Boolean)?' · Partial':''}</small></header><div className="mo-queue">{groups.map((g,i)=><button key={g} onClick={()=>show(g)}><i style={{background:colors[i]}}/>{g}<b>{buckets[i].length?buckets[i].length+(missing[i]?'+':''):i===2&&data.restricted?'Restricted':missing[i]?loading?'…':'—':'0'}</b>›</button>)}</div></article>,
 <article key="performance"><header><h3>{report?'Meta performance':'Publishing activity'}</h3><select aria-label="Reporting period" value={days} onChange={e=>period(Number(e.target.value))}>{[7,30,90].map(n=><option key={n} value={n}>Last {n} days</option>)}</select></header>{report?<><div className="mo-metrics">{(['reach','interactions'] as const).map(m=><button key={m} aria-pressed={metric===m} onClick={()=>choose(m)}>{m==='reach'?'Post reach':'Interactions'} <b>{fmt(report?.totals[m])}</b></button>)}</div>{chart(series||[])}{report.warnings?.length?<small>Partial Meta results</small>:null}</>:posts?<><div className="mo-metrics"><b>{activity.reduce((a,b)=>a+b.amount,0)} published</b><small>By Planner publish date</small></div>{chart(activity)}<small>{loading?'Checking Meta…':'Meta performance unavailable'}</small></>:<p>{loading?'Loading…':'No performance source available'}</p>}</article>,
 <article key="campaigns"><header><h3>Campaigns</h3><button onClick={()=>show('Campaigns')}>View all ›</button></header><List rows={lists.Campaigns?.slice(0,view?undefined:3)} empty="No active campaigns"/></article>,
 <article key="production"><header><h3>Production</h3><button onClick={()=>show('Production')}>All content ›</button></header><div className="mo-pipe">{states.map((s,i)=><button key={s} onClick={()=>show(s)}>{s}<progress max={posts?.length||1} value={pipeline[i].length}/><b>{posts?pipeline[i].length:'—'}</b></button>)}</div></article>,
 <article key="budget"><header><h3>Campaign budgets</h3><small>All dates · linked records</small></header><p>Approved {money(sum('b'))} · Approved or reimbursed claims {money(sum('spent'))}</p><List rows={allowed('finance.budgets')&&data.budgets?budgetRows:undefined} empty="No linked budgets"/></article>
 ];
 return <section ref={root} className="mo-board" aria-label="Marketing Overview"><style>{styles}</style>
 <nav>{views.map((v,i)=><button key={v} aria-pressed={view===i} onClick={()=>tab(i)}>{v}</button>)}<button aria-label="Refresh overview" onClick={()=>{refresh(x=>x+1);inbox.refresh()}}><RefreshCw size={16}/>{loading?'Updating…':'Refresh'}</button></nav>
 <div className="mo-stats">{stats.map(([s,n,g])=><button key={s} disabled={g==='Leads'&&!allowed('marketing.leads')} onClick={()=>g==='Leads'?openRecord('/leads'):g==='Performance'?tab(1):show(g)}>{s}<strong>{loading&&n==='Unavailable'?'…':n}</strong></button>)}</div>
 <div className={'mo-grid'+(view?' mo-one':'')}>{view?[sections[[0,1,4,2,3][view]]]:sections.slice(0,4)}</div>
 <dialog ref={dialog} aria-label={drawer} onClick={e=>{if(e.target===dialog.current&&e.clientX<dialog.current.getBoundingClientRect().left)show('')}} onClose={()=>show('')}><header><h3>{drawer}</h3><button aria-label="Close details" onClick={()=>show('')}>✕</button></header>{noAccess?<p>Your account does not have Marketing intake access. A manager can confirm the department head in Roles &amp; Access.</p>:<>{missing[groups.indexOf(drawer)]&&<p>Some sources are unavailable or restricted.</p>}<List rows={lists[drawer]} empty="No matching items loaded"/></>}{drawer==='New requests'&&data.requests&&<button onClick={()=>openRecord('/my-requests?view=incoming&department=marketing')}>Open incoming requests ›</button>}</dialog>
 </section>
}
const styles=`
.mo-board{display:grid;grid-template-rows:auto auto minmax(0,1fr);height:var(--mo-height,calc(100dvh - 108px));gap:12px;font-size:13px;color:var(--foreground);min-width:0}
.mo-board button,.mo-board select{font:inherit;color:inherit;background:none;border:0;cursor:pointer;border-radius:9px;padding:7px 10px;text-align:left;min-width:0}
.mo-board button:hover,.mo-board select{background:var(--muted)}
.mo-board button:focus-visible{outline:2px solid var(--primary)}
.mo-board nav,.mo-board article,.mo-stats,.mo-board dialog{border:1px solid var(--border);background:var(--card);border-radius:16px;min-width:0}
.mo-board nav,.mo-board header,.mo-chart footer,.mo-metrics{display:flex;align-items:center;gap:6px}
.mo-board nav{padding:5px;overflow:auto;white-space:nowrap}
.mo-board nav button:last-child{margin-left:auto;display:flex;gap:7px;align-items:center}
.mo-board nav button[aria-pressed=true]{background:var(--primary);color:var(--primary-foreground)}
.mo-stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));padding:6px}
.mo-stats button{color:var(--muted-foreground);padding:8px 14px;font-size:12px}
.mo-stats strong{display:block;color:var(--foreground);font-size:clamp(16px,1.5vw,25px);letter-spacing:-.5px;margin-top:4px;overflow-wrap:anywhere}
.mo-grid{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:minmax(221px,1.18fr) minmax(174px,1fr);gap:12px;min-height:0}
.mo-grid.mo-one{grid-template:1fr/1fr}
.mo-board article,.mo-board dialog{padding:12px 18px;display:flex;flex-direction:column;min-height:0;gap:5px}
.mo-board header,.mo-chart footer{justify-content:space-between}
.mo-board h3{margin:0;font-size:16px;letter-spacing:-.35px;font-weight:650}
.mo-board header button,.mo-board dialog>button{color:var(--primary)}
.mo-board small,.mo-board footer,.mo-board p{color:var(--muted-foreground);font-size:12px;margin:0}
.mo-queue,.mo-pipe{display:grid;flex:1;grid-auto-rows:1fr}
.mo-queue button,.mo-pipe button,.mo-list button{display:flex;align-items:center;gap:10px;width:100%;padding:3px 5px}
.mo-queue i{height:9px;width:9px;border-radius:50%}
.mo-queue b{margin-left:auto;background:var(--muted);min-width:32px;padding:2px 7px;text-align:center;border-radius:8px;font-variant-numeric:tabular-nums}
.mo-pipe button{display:grid;grid-template-columns:102px 1fr 34px}
.mo-pipe b{text-align:right}
.mo-board progress{width:100%;height:8px;appearance:none;border:0;border-radius:8px;overflow:hidden;background:var(--muted);accent-color:var(--primary)}
.mo-board progress::-webkit-progress-bar{background:var(--muted)}
.mo-board progress::-webkit-progress-value{background:var(--primary);border-radius:8px}
.mo-board .mo-pipe button:last-child progress::-webkit-progress-value{background:#15958a}
.mo-list{min-height:0;overflow:auto;flex:1;display:flex;flex-direction:column}
.mo-list button{flex:1;max-height:72px;min-height:44px;border-top:1px solid var(--border);border-radius:0}
.mo-list button:has(.linked-post-card){max-height:none;flex:none;padding-block:8px}
.mo-list button>span:first-child{flex:1;min-width:0}
.mo-list b,.mo-list small{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.mo-progress{width:27%;display:flex;gap:8px;align-items:center;font-size:12px}
.mo-metrics button[aria-pressed=true]{background:var(--muted);color:var(--primary)}
.mo-chart{flex:1;display:flex;flex-direction:column;gap:5px;min-height:60px}
.mo-chart>div{flex:1;display:flex;align-items:flex-end;gap:3px;background:repeating-linear-gradient(to top,var(--border) 0 1px,transparent 1px 33.33%)}
.mo-chart button{flex:1;background:var(--primary);border-radius:5px 5px 0 0;padding:0;opacity:.8}
.mo-chart button:hover,.mo-chart button:focus-visible{background:#15958a;opacity:1}
.mo-board dialog{color:inherit;margin:0 0 0 auto;width:min(480px,100vw);height:100dvh;max-height:100dvh;max-width:100vw;gap:14px;padding:22px}
.mo-board dialog:not([open]){display:none}
.mo-board dialog::backdrop{background:rgba(10,18,32,.4)}
@media(max-height:800px){.mo-board{gap:7px}.mo-board article{padding:9px 14px}.mo-stats button{padding:4px 10px}.mo-grid{gap:8px}.mo-board .mo-list button{min-height:39px}}
@media(max-width:900px),(max-height:709px){.mo-board{height:auto}.mo-grid,.mo-grid.mo-one{grid-template: none/1fr;grid-auto-rows:minmax(270px,auto)}.mo-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.mo-grid.mo-one article{max-height:75dvh}.mo-board nav{flex-wrap:wrap}.mo-board>div{min-width:0}}
`
