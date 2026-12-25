'use client';
// What the approver of a "Final creative & auto-publish" step decides on: the exact package per destination.
import {useState} from 'react';
import {AlertTriangle,Check,CircleDashed} from 'lucide-react';
import {ChevronLeft,ChevronRight} from '@/components/ui/chevron';
import {Network} from './post-card';
import {planDate,usePublishPlans,type PlanRow} from './publish-schedule';
import './publish-schedule.css';

function Carousel({items,label}:{items:NonNullable<ReturnType<typeof usePublishPlans>['data']>['media'] extends Record<string,infer M>|undefined?M:never;label:string}){
 const [index,setIndex]=useState(0);
 if(!items.length)return <p className="pub-note" role="alert">No media selected.</p>;
 const item=items[Math.min(index,items.length-1)];
 return <figure className="pub-carousel" aria-roledescription="carousel" aria-label={label}>
  <div className="pub-frame">{item.video?<video src={item.preview} controls preload="metadata"/>:<img src={item.preview} alt={item.name} loading="lazy"/>}
   {items.length>1&&<><button type="button" className="pub-prev" aria-label="Previous slide" disabled={index===0} onClick={()=>setIndex(index-1)}><ChevronLeft size={18}/></button>
    <button type="button" className="pub-next" aria-label="Next slide" disabled={index>=items.length-1} onClick={()=>setIndex(index+1)}><ChevronRight size={18}/></button></>}
  </div>
  <figcaption><span>Slide {index+1} of {items.length}</span><span>{item.name} · {item.width}×{item.height}</span></figcaption>
  {items.length>1&&<ol className="pub-order" aria-label="Media order">{items.map((m,i)=><li key={m.id}><button type="button" aria-current={i===index} aria-label={'Slide '+(i+1)+': '+m.name} onClick={()=>setIndex(i)}>{m.video?<span>▶</span>:<img src={m.preview} alt="" loading="lazy"/>}<b>{i+1}</b></button></li>)}</ol>}
 </figure>;
}

export default function FinalPublishPackage({content,destinations,version,rights,extra,onRights,onExtra}:{content:string;destinations:string[];version?:unknown;rights:boolean;extra:boolean;onRights:(v:boolean)=>void;onExtra:(v:boolean)=>void}){
 const {data,error}=usePublishPlans(content,!!content,version,true);
 if(error)return <p className="pub-note" role="alert">{error}</p>;
 if(!data)return <p className="pub-note" aria-busy="true">Loading the package…</p>;
 const rows=data.rows.filter(r=>r.at&&r.pageId&&(!destinations.length||destinations.includes(r.id)));
 const needsRights=rows.some(r=>!r.rightsConfirmed),dayConflict=rows.some(r=>r.checks.some(c=>c.id==='daily'&&!c.ok));
 return <div className="pub-package">
  <dl className="pub-facts"><div><dt>Content</dt><dd>{data.content} · {data.title}</dd></div>{data.project&&<div><dt>Project</dt><dd>{data.project}</dd></div>}</dl>
  {!rows.length&&<p className="pub-note" role="alert">No destination with an account and publishing time yet. Add one in the Publishing schedule on the Tasks tab.</p>}
  {rows.map(r=><PackageRow key={r.id} row={r} media={data.media?.[r.id]||[]} cta={data.cta}/>)}
  {needsRights&&<label className="pub-auto pub-confirm"><input type="checkbox" checked={rights} onChange={e=>onRights(e.target.checked)}/>I confirm we have the rights to use this media</label>}
  {dayConflict&&<label className="pub-auto pub-confirm"><input type="checkbox" checked={extra} onChange={e=>onExtra(e.target.checked)}/>Allow more than 2 content items that day</label>}
  <p className="pub-note">Approving records this exact version. It is scheduled automatically once every required task is done and the checks pass; any later change to media, caption, account, time, links or rights needs a new approval.</p>
 </div>;
}

function PackageRow({row,media,cta}:{row:PlanRow;media:Parameters<typeof Carousel>[0]['items'];cta:string}){
 const tasks=row.blockers.filter(b=>b.kind==='task'||b.kind==='cancelled_task'),checks=row.checks.filter(c=>c.id!=='time'||!c.ok);
 return <section className="pub-package-row" aria-label={row.channel+' package'}>
  <header><span className="pub-dest"><span className="pub-net"><Network channel={row.channel}/></span><strong>{row.channel}</strong><span>· {row.account} · {row.format}</span></span><b className="pub-chip" data-tone={row.tone}>{row.label}</b></header>
  <Carousel items={media} label={row.channel+' media'}/>
  <div className="pub-package-text">
  <dl className="pub-facts">
   <div><dt>Publish</dt><dd>{planDate(row.at)} Bangkok · {row.autoPublish?'Auto-publish':'Manual'}</dd></div>
   <div><dt>Caption</dt><dd className="pub-caption">{row.caption||'—'}</dd></div>
   {(row.ctaUrl||cta)&&<div><dt>CTA / booking</dt><dd>{cta&&<span>{cta} </span>}{row.ctaUrl&&<a href={row.ctaUrl} target="_blank" rel="noreferrer">{row.ctaUrl}</a>}</dd></div>}
   {row.promoEndsAt&&<div><dt>Promotion ends</dt><dd>{row.promoEndsAt}</dd></div>}
   <div><dt>Media rights</dt><dd>{row.rightsConfirmed?'Confirmed'+(row.rightsNote?' · '+row.rightsNote:''):'Not confirmed yet'}</dd></div>
   <div><dt>Required tasks</dt><dd>{row.progress.done}/{row.progress.total} completed{tasks.length>0&&' · open: '+tasks.map(t=>t.label+(t.owner?' ('+t.owner+')':'')).join(', ')}</dd></div>
  </dl>
  <ul className="pub-checks" aria-label={'Checks for '+row.channel}>{checks.map(c=><li key={c.id} data-ok={c.ok}>{c.ok?<Check size={14} aria-label="Passed"/>:c.id==='daily'||c.id==='overlap'?<AlertTriangle size={14} aria-label="Conflict"/>:<CircleDashed size={14} aria-label="Not passed"/>}<span>{c.label}{c.detail&&<small> · {c.detail}</small>}</span></li>)}</ul>
  </div>
 </section>;
}
