import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight,Expand,X,Settings2} from 'lucide-react';
import type {Board} from '@/lib/marketing-direction/dashboard';

type Block=Board['sections'][number]['blocks'][number];
function Graphic({block:b}:{block:Block}){
 const [head,...lines]=b.rows;
 const max=Math.max(1,...b.rows.map(r=>Number(r[1])||0));
 return <section className="db-panel">
  <h3>{b.title}</h3>
  {b.mode==='table'?<div className="db-scroll"><table><thead><tr>{head.map((v,i)=><th key={i}>{v}</th>)}</tr></thead>
  <tbody>{lines.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{/^https:\/\/(drive\.google\.com|www\.instagram\.com|www\.facebook\.com)\//.test(v)?<a href={v} target="_blank" rel="noreferrer" style={{textDecoration:'underline'}}>Open reference ↗</a>:v}</td>)}</tr>)}</tbody></table></div>
  :b.mode==='bars'?b.rows.map(([label,value,detail],i)=><div key={i} className="db-bar"><span>{label}</span><div><div style={{width:(Number(value)/max*100)+'%'}}/></div><b>{detail||value}</b></div>)
  :<div className={'db-cards db-'+b.mode}>{b.rows.map(([label,...items],i)=><div key={i}>
    {b.mode==='palette'?<div className="db-colour" style={{backgroundColor:items[0]}}/>:b.mode==='path'?<small>{String(i+1).padStart(2,'0')}</small>:null}
    <strong>{label}</strong>{items.map((v,j)=><p key={j}>{v}</p>)}
   </div>)}</div>}
  {b.note&&<p className="db-note">{b.note}</p>}
 </section>
}

type Snapshot={rev:number;board:Board|null;updated?:string};
export default function Dashboard({year}:{year:number}){
 const api='/api/marketing-direction/dashboard?year='+year;
 const [state,setState]=useState<Snapshot>(),[error,setError]=useState(''),[pending,setPending]=useState(false);
 const [current,setCurrent]=useState(0),[query,setQuery]=useState(''),[figure,setFigure]=useState(0);
 const [draft,setDraft]=useState<Board>(),[editing,setEditing]=useState(false),[zoom,setZoom]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{let alive=true;void fetch(api,{cache:'no-store'}).then(async r=>{const data=await r.json() as Snapshot&{error?:string};if(!r.ok)throw Error(data.error);if(alive)setState(data)}).catch(e=>{if(alive)setError(e.message)});return()=>{alive=false}},[api]);
 const board=state?.board;
 const save=async()=>{
  if(!draft||!state||pending)return;
  setPending(true);setError('');
  try{
   const r=await fetch(api+'&rev='+state.rev,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});
   const result=await r.json() as Snapshot&{error?:string};if(!r.ok)throw Error(result.error);
   setState(result);setEditing(false);setDraft(undefined);setCurrent(0);setQuery('');
  }catch(e){setError(e instanceof Error?e.message:'Check the saved revision before retrying.')}finally{setPending(false)}
 };
 const section=board?.sections[current];
 const needle=query.trim().toLowerCase();
 const matches=board?.sections.filter(s=>!needle?s===section:JSON.stringify(s).toLowerCase().includes(needle)||s.pages.some(p=>JSON.stringify(board.pages[p-1]).toLowerCase().includes(needle)))||[];
 const image=(p:number)=>api+'&rev='+state?.rev+'&page='+p;
 const start=()=>{setError('');setDraft(board?structuredClone(board):{year,title:'Local Alike',subtitle:'',status:'Draft',metrics:[],pages:[],sections:[{name:'Priorities',intro:'',pages:[],blocks:[]}]});setEditing(true)};
 return <div className="db-home">
  <div className="db-tools"><span>Annual dashboard　/　{year}　·　Owner only{state?.rev?'　·　Revision '+state.rev:''}</span>
   {state&&!editing&&<button className="md-btn" onClick={start}><Settings2 size={16}/>{board?'Edit dashboard':'Set up year'}</button>}</div>
  {error&&<p role="alert" className="md-error">{error}</p>}
  {!state&&!error&&<p>Loading dashboard…</p>}
  {editing&&draft&&<section className="db-panel db-editor">
   <h3>Edit {year}</h3>
   <label>Import dashboard JSON for {year}<input type="file" accept=".json" onChange={async e=>{
    const file=e.target.files?.[0];if(!file)return;
    try{if(file.size>15000000)throw Error();const {validBoard}=await import('@/lib/marketing-direction/dashboard');const input=validBoard(JSON.parse(await file.text()),year);if(!input)throw Error();setDraft(input);setError('')}catch{setError('Check the dashboard file and selected year. Nothing was saved.')}
   }}/></label>
   {(['title','subtitle','status'] as const).map(k=><label key={k}>{k==='subtitle'?'Direction':k==='status'?'Planning label':'Title'}<input value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></label>)}
   <label>Key figures · one value | label per line<textarea value={draft.metrics.map(r=>r.join('|')).join('\n')} onChange={e=>setDraft({...draft,metrics:e.target.value?e.target.value.split('\n').map(line=>line.split('|') as [string,string]):[]})}/></label>
   <p>{draft.sections.length} sections · {draft.pages.length} source visuals</p>
   {draft.sections.map((s,i)=><details key={i}><summary>{s.name||'New section'}</summary>
    <label>Section name<input value={s.name} onChange={e=>setDraft({...draft,sections:draft.sections.map((v,j)=>i===j?{...v,name:e.target.value}:v)})}/></label>
    <label>Context<textarea value={s.intro} onChange={e=>setDraft({...draft,sections:draft.sections.map((v,j)=>i===j?{...v,intro:e.target.value}:v)})}/></label>
    <label>Add an image to this section<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
     const file=e.target.files?.[0];if(!file)return;
     try{
      const bitmap=await createImageBitmap(file);
      const canvas=document.createElement('canvas'),scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
      canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      const image=canvas.toDataURL('image/webp',0.86).split(',')[1];
      if(!image.startsWith('UklGR')||image.length>1100000)throw Error();
      setDraft(old=>old&&({...old,pages:[...old.pages,{title:file.name,text:'',image}],sections:old.sections.map((v,j)=>j===i?{...v,pages:[...v.pages,old.pages.length+1]}:v)}));
     }catch{setError('Use a smaller JPEG, PNG or WebP file.')}
    }}/></label>
    {s.blocks.map((b,k)=><fieldset key={k}><label>Chart or table title<input value={b.title} onChange={e=>{b.title=e.target.value;setDraft({...draft})}}/></label>
     <label>Format<select value={b.mode} onChange={e=>{b.mode=e.target.value as Block['mode'];setDraft({...draft})}}>{['grid','bars','table','palette','path'].map(m=><option key={m}>{m}</option>)}</select></label>
     <label>Rows · separate columns with |<textarea rows={5} value={b.rows.map(r=>r.join('|')).join('\n')} onChange={e=>{b.rows=e.target.value.split('\n').map(v=>v.split('|'));setDraft({...draft})}}/></label>
     <label>Source note<input value={b.note||''} onChange={e=>{b.note=e.target.value;setDraft({...draft})}}/></label>
     <button className="md-btn" onClick={()=>{s.blocks.splice(k,1);setDraft({...draft})}}>Remove block</button></fieldset>)}
    <button className="md-btn" onClick={()=>{s.blocks.push({title:'Priorities',mode:'grid',rows:[['Focus','Details']]});setDraft({...draft})}}>Add block</button>
   </details>)}
   <div className="md-actions"><button className="md-btn" onClick={()=>setDraft({...draft,sections:[...draft.sections,{name:'New section',intro:'',pages:[],blocks:[]}]})}>Add section</button>
   <button className="md-btn" disabled={pending} onClick={()=>{setEditing(false);setDraft(undefined);setError('')}}>Cancel</button>
   <button className="md-btn is-primary" disabled={pending} onClick={save}>{pending?'Saving…':'Save dashboard'}</button></div>
  </section>}
  {!editing&&state&&!board&&<p className="md-empty">No dashboard for {year} yet. Set up this year to add priorities, charts and references.</p>}
  {!editing&&board&&<>
    <section className="db-hero">
      <div><b>{board.status}</b><h2>{board.title}</h2><p>{board.subtitle}</p></div>
      {board.source&&<a href={board.source} target="_blank" rel="noreferrer">Open original <ArrowUpRight size={16}/></a>}
    </section>
    <div className="db-metrics">{board.metrics.map(([value,label],i)=><div key={i}><strong>{value}</strong>{label}</div>)}</div>
    <div className="db-switch"><nav aria-label="Dashboard sections">{board.sections.map((s,i)=><button key={i} aria-pressed={!needle&&i===current} onClick={()=>{setCurrent(i);setQuery('')}}>{s.name}</button>)}</nav>
    <input type="search" aria-label="Search dashboard" placeholder="Find a figure or topic" value={query} onChange={e=>setQuery(e.target.value)}/></div>
    {!matches.length&&<p>No matching topics.</p>}
    {matches.map(s=><div className="db-topic" key={board.sections.indexOf(s)}>
      <h2>{s.name}</h2><p>{s.intro}</p>
      {s.blocks.map((b,i)=><Graphic block={b} key={i}/>)}
      {!!s.pages.length&&<div className="db-gallery">{s.pages.map(p=><button key={p} onClick={()=>{setFigure(p);setZoom(false);dialog.current?.showModal()}}>
       <img loading="lazy" src={image(p)} alt={board.pages[p-1].title}/><span>{p}　{board.pages[p-1].title}<Expand size={16}/></span>
      </button>)}</div>}
    </div>)}
    <dialog className="db-detail" ref={dialog} onClose={()=>setFigure(0)} aria-label="Source detail">
     {figure>0&&<><header><b>{board.pages[figure-1].title}</b><button onClick={()=>setZoom(!zoom)}>{zoom?'Fit':'Zoom'}</button><button aria-label="Close detail" onClick={()=>dialog.current?.close()}><X/></button></header>
     <div><img style={{width:zoom?'1920px':'100%'}} src={image(figure)} alt={board.pages[figure-1].title}/></div>
     {board.pages[figure-1].text&&<details><summary>Source text</summary><p>{board.pages[figure-1].text}</p></details>}</>}
    </dialog>
  </>}
 </div>
}
