import {useEffect,useRef,useState} from 'react';
import {Pencil,Expand,X,Settings2} from 'lucide-react';
import {type Board,yearView,indicators,topics,delta,withFigure} from '@/lib/marketing-direction/dashboard';

type Block=Board['sections'][number]['blocks'][number];
function Chart({block:b}:{block:Block}){
 const values=b.rows.map(r=>+r[1]),sum=values.reduce((a,b)=>a+b,0),high=Math.max(1,...values);
 const colors=['#F9644E','#087C64','#45415E','#FFB085','#9374AF','#53849F'];
 let pos=0;
 const points=values.map((v,i)=>[values.length===1?240:12+456*i/(values.length-1),166-150*v/high]);
 return <div className="annual-chart">
 {b.mode==='line'?<svg viewBox="0 0 480 182" role="img" aria-label={b.title}>
 {[16,91,166].map(y=><path key={y} d={'M12 '+y+'H468'} stroke="currentColor" opacity=".14"/>)}
 <polyline fill="none" stroke="#f9644e" strokeWidth="3" points={points.map(p=>p.join(',')).join(' ')}/>
 {points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="5" fill="#c54b39"><title>{b.rows[i][0]} · {values[i]}</title></circle>)}</svg>
 :sum?<div className="annual-ring" style={{background:'conic-gradient('+values.map((v,i)=>{const start=pos;pos+=v/sum*100;return colors[i%6]+' '+start+'% '+pos+'%'}).join(',')+')'}}><strong>{sum.toLocaleString()}</strong></div>:'–'}
 <div>{b.rows.map(([label,n,detail],i)=><div className="annual-key" key={i}><i style={{background:colors[b.mode==='line'?0:i%6]}}/>{label}<b>{detail||Number(n).toLocaleString()}</b></div>)}</div></div>
}
function Compare({board,revision,onSaved}:{board:Board;revision:number;onSaved:(s:Snapshot)=>void}){
 const [year,setYear]=useState(board.year-1),[kind,setKind]=useState<'actual'|'target'>(indicators.some(k=>board.figures?.[k]?.actual!=null)?'actual':'target');
 const [baseline,setBaseline]=useState<Snapshot>(),[failed,setFailed]=useState(false);
 const [cell,setCell]=useState<{year:number;key:string;raw:string}>(),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState(''),[warning,setWarning]=useState('');
 const other=baseline?.board;
 useEffect(()=>{
  let live=true;
  setBaseline(undefined);setFailed(false);setMessage('');
  void fetch('/api/marketing-direction/dashboard?year='+year,{cache:'no-store'}).then(async r=>{
   if(!r.ok)throw Error();
   const data=await r.json() as Snapshot;
   if(live)setBaseline({...data,board:yearView(year,data.board)});
  }).catch(()=>{if(live)setFailed(true)});
  return()=>{live=false};
 },[year]);
 async function saveFigure(){
  if(!cell||busy||!other||!baseline)return;
  const current=cell.year===board.year;
  setBusy(true);setWarning('');
  try{
   const updated=withFigure(current?board:other,cell.key,kind,cell.raw);
   const rev=current?revision:baseline.rev;
   const url='/api/marketing-direction/dashboard?year='+cell.year;
   const response=await fetch(url+'&rev='+rev,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(updated)});
   const result=await response.json() as Snapshot&{error?:string};
   if(!response.ok)throw Error(result.error||'Reload to check the saved year.');
   const check=await fetch(url,{cache:'no-store'});
   const saved=await check.json() as Snapshot;
   if(!check.ok||saved.rev!==rev+1||saved.board?.year!==cell.year||saved.board.figures?.[cell.key]?.[kind]!==updated.figures?.[cell.key]?.[kind])
    throw Error('The record changed. Reload before editing again.');
   if(current)onSaved(saved);else setBaseline(saved);
   setMessage('Saved and verified · '+cell.year+' '+cell.key+' '+kind);setCell(undefined);
  }catch(e){setWarning(e instanceof Error?e.message:'Reload to check the saved value.')}
  finally{setBusy(false)}
 }
 const format=(v?:number)=>v?.toLocaleString('en-US',{maximumFractionDigits:2})??'–';
 return <section className="db-panel"><div className="db-tools"><h3>Year comparison</h3>
 <label>Baseline <select disabled={!!cell} aria-label="Baseline year" value={year} onChange={e=>setYear(+e.target.value)}>{Array.from({length:Math.max(board.year+2,new Date().getFullYear()+2)-2024},(_,i)=>2025+i).filter(y=>y!==board.year&&y<=2099).map(y=><option key={y}>{y}</option>)}</select></label>
 <select disabled={!!cell} aria-label="Comparison basis" value={kind} onChange={e=>{setKind(e.target.value as typeof kind);setMessage('')}}><option value="actual">Actuals</option><option value="target">Targets</option></select></div>
 {failed?<p role="alert">Could not load this year.</p>:other?.year!==year?<p>Loading…</p>:<>
 <div className="yoy-summary"><h3>{kind==='actual'?'Annual results':'Annual targets'}</h3>
 <span><i/>{year} baseline</span><span><i/>{board.year}</span></div>
 <p className="md-muted">Select any value to edit it. Each pair shares a scale. A dash means data is missing or a percentage cannot be calculated.</p>
 <div role="status">{message}</div>
 <div className="yoy-grid">{indicators.map(key=>{
  const source=[other,board];
  const pair=source.map(b=>b.figures?.[key]?.[kind]);
  const [diff,pct]=delta(pair[0],pair[1]);
  const max=Math.max(...pair.map(v=>v??0))||1;
  return <section className="yoy-item" key={key}>
   <header><strong>{key}</strong><span aria-label="Change">{diff==='–'?'–':diff+'  ·  '+pct}</span></header>
   {source.map((plan,i)=>{
    const v=pair[i],label=plan.year+' '+key+' '+kind;
    return <div className="yoy-row" key={plan.year}>
     <span>{plan.year}</span>
     <div className="yoy-track" data-empty={v==null}><div style={{width:((v??0)/max*100)+'%'}}/></div>
     {cell?.key===key&&cell.year===plan.year?
      <form onSubmit={e=>{e.preventDefault();void saveFigure()}}>
       <input autoFocus disabled={busy} aria-label={label} inputMode={key.endsWith('(THB)')?'decimal':'numeric'} placeholder="–" value={cell.raw} onChange={e=>{setCell({...cell,raw:e.target.value});setWarning('')}}/>
       <button disabled={busy} type="submit">{busy?'Saving…':!cell.raw.trim()&&v!=null?'Clear':'Save'}</button>
       <button disabled={busy} type="button" onClick={()=>{setCell(undefined);setWarning('')}}>Cancel</button>
       {warning&&<small role="alert">{warning}</small>}
      </form>
      :<button type="button" disabled={!!cell} aria-label={'Edit '+label+' · '+format(v)} onClick={()=>{setMessage('');setCell({year:plan.year,key,raw:v?.toString()??''})}}>{format(v)} <Pencil size={13}/></button>}
    </div>
   })}
  </section>
 })}</div>
 <Graphic block={{title:'Direction by topic',mode:'table',rows:[['Topic',String(year),String(board.year)],...topics.map((name,i)=>[name,other.sections[i].intro||'–',board.sections[i].intro||'–'])]}}/></>}
 </section>
}
function Graphic({block:b}:{block:Block}){
 const [head,...lines]=b.rows;
 const max=Math.max(1,...b.rows.map(r=>Number(r[1])||0));
 return <section className="db-panel">
  <h3>{b.title}</h3>
  {b.mode==='line'||b.mode==='donut'?<Chart block={b}/>:b.mode==='table'?<div className="db-scroll"><table><thead><tr>{head.map((v,i)=><th key={i}>{v}</th>)}</tr></thead>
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
 const board=state?yearView(year,state.board):undefined;
 const [compare,setCompare]=useState(false);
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
 const matches=board?.sections.filter(s=>!needle?s===section:[s.name,s.intro,...s.blocks.flatMap(b=>[b.title,b.note,...b.rows.flat()])].join(' ').toLowerCase().includes(needle)||s.pages.some(p=>JSON.stringify(board.pages[p-1]).toLowerCase().includes(needle)))||[];
 const image=(p:number)=>api+'&rev='+state?.rev+'&page='+p;
 const start=()=>{setError('');setDraft(board?{...structuredClone(board),pages:board.pages.map((p,i)=>({...p,priorIndex:i+1}))}:{year,title:'Local Alike',subtitle:'',status:'Draft',metrics:[],pages:[],sections:[{name:'Priorities',intro:'',pages:[],blocks:[]}]});setEditing(true)};
 return <div className="db-home">
  <div className="db-tools"><span>Annual dashboard　/　{year}　·　Owner only{state?.rev?'　·　Revision '+state.rev:''}</span>
   {state&&!editing&&<button className="md-btn" onClick={start}><Settings2 size={16}/>Edit dashboard</button>}</div>
  {!editing&&board&&<div className="db-switch"><nav aria-label="View"><button aria-pressed={!compare} onClick={()=>setCompare(false)}>Annual plan</button><button aria-pressed={compare} onClick={()=>setCompare(true)}>Compare years</button></nav></div>}
  {error&&<p role="alert" className="md-error">{error}</p>}
  {!state&&!error&&<p>Loading dashboard…</p>}
  {editing&&draft&&<section className="db-panel db-editor">
   <h3>Edit {year}</h3>
   <label>Import dashboard JSON for {year}<input type="file" accept=".json" onChange={async e=>{
    const file=e.target.files?.[0];if(!file)return;
    try{if(file.size>15000000)throw Error();const {validBoard}=await import('@/lib/marketing-direction/dashboard');const input=validBoard(JSON.parse(await file.text()),year);if(!input)throw Error();setDraft(yearView(year,input));setError('')}catch{setError('Check the dashboard file and selected year. Nothing was saved.')}
   }}/></label>
   {(['title','subtitle','status'] as const).map(k=><label key={k}>{k==='subtitle'?'Direction':k==='status'?'Planning label':'Title'}<input value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></label>)}
   <label>Key figures · one value | label per line<textarea value={draft.metrics.map(r=>r.join('|')).join('\n')} onChange={e=>setDraft({...draft,metrics:e.target.value?e.target.value.split('\n').map(line=>line.split('|') as [string,string]):[]})}/></label>
   <details><summary>Annual figures · actuals and targets</summary>
   <p>Use full amounts in THB and whole counts. Leave unknown values blank.</p>
   {indicators.map(key=><div className="annual-entry" key={key}><strong>{key}</strong>{(['actual','target'] as const).map(k=><label key={k}>{k}<input type="number" min="0" aria-label={key+' '+k} value={draft.figures?.[key]?.[k]??''} onChange={e=>setDraft({...draft,figures:{...draft.figures,[key]:{...draft.figures?.[key],[k]:e.target.value===''?undefined:+e.target.value}}})}/></label>)}</div>)}</details>
   <p>{draft.sections.length} sections · {draft.pages.length} images</p>
   {draft.sections.map((s,i)=><details key={i}><summary>{s.name||'New section'}</summary>
    {i>=topics.length&&<label>Section name<input value={s.name} onChange={e=>setDraft({...draft,sections:draft.sections.map((v,j)=>i===j?{...v,name:e.target.value}:v)})}/></label>
    }<label>Context<textarea value={s.intro} onChange={e=>setDraft({...draft,sections:draft.sections.map((v,j)=>i===j?{...v,intro:e.target.value}:v)})}/></label>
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
    {s.pages.map((p,index)=><div className="annual-entry" key={p}><img width={90} src={draft.pages[p-1].image?'data:image/webp;base64,'+draft.pages[p-1].image:image(draft.pages[p-1].priorIndex??p)} alt=""/><label>Image label<input value={draft.pages[p-1].title} onChange={e=>{draft.pages[p-1].title=e.target.value;setDraft({...draft})}}/></label><div className="md-actions">
    <button className="md-btn" disabled={!index} onClick={()=>{s.pages.splice(index,1);s.pages.splice(index-1,0,p);setDraft({...draft})}}>Move earlier</button>
    <button className="md-btn" onClick={()=>{draft.pages.splice(p-1,1);for(const section of draft.sections)section.pages=section.pages.filter(v=>v!==p).map(v=>v>p?v-1:v);setDraft({...draft})}}>Remove image</button></div></div>)}
    {s.blocks.map((b,k)=><fieldset key={k}><label>Chart or table title<input value={b.title} onChange={e=>{b.title=e.target.value;setDraft({...draft})}}/></label>
     <label>Format<select value={b.mode} onChange={e=>{b.mode=e.target.value as Block['mode'];setDraft({...draft})}}>{['grid','bars','line','donut','table','palette','path'].map(m=><option key={m}>{m}</option>)}</select></label>
     <label>Rows · {['bars','line','donut'].includes(b.mode)?'Label | number | optional display value':b.mode==='palette'?'Label | hex colour | use':'separate columns with |'}<textarea rows={5} value={b.rows.map(r=>r.join('|')).join('\n')} onChange={e=>{b.rows=e.target.value.split('\n').map(v=>v.split('|'));setDraft({...draft})}}/></label>
     <label>Source note<input value={b.note||''} onChange={e=>{b.note=e.target.value;setDraft({...draft})}}/></label>
     <button className="md-btn" onClick={()=>{s.blocks.splice(k,1);setDraft({...draft})}}>Remove block</button></fieldset>)}
    <button className="md-btn" onClick={()=>{s.blocks.push({title:'Priorities',mode:'grid',rows:[['Focus','Details']]});setDraft({...draft})}}>Add block</button>
   </details>)}
   <div className="md-actions"><button className="md-btn" onClick={()=>setDraft({...draft,sections:[...draft.sections,{name:'New section',intro:'',pages:[],blocks:[]}]})}>Add section</button>
   <button className="md-btn" disabled={pending} onClick={()=>{setEditing(false);setDraft(undefined);setError('')}}>Cancel</button>
   <button className="md-btn is-primary" disabled={pending} onClick={save}>{pending?'Saving…':'Save dashboard'}</button></div>
  </section>}
  {!editing&&state&&!board&&<p className="md-empty">No dashboard for {year} yet. Set up this year to add priorities, charts and references.</p>}
  {!editing&&board&&compare&&<Compare board={board} revision={state?.rev??0} onSaved={setState}/> }
  {!editing&&board&&!compare&&<>
    <section className="db-hero">
      <div><b>{board.status}</b><h2>{board.title}</h2><p>{board.subtitle}</p></div>
    </section>
    <div className="db-metrics">{indicators.slice(0,5).map(key=><div key={key}><strong>{board.figures?.[key]?.target?.toLocaleString()??'–'}</strong>{key} · target</div>)}</div>
    <div className="db-metrics">{board.metrics.map(([value,label],i)=><div key={i}><strong>{value}</strong>{label}</div>)}</div>
    <div className="db-switch"><nav aria-label="Dashboard sections">{board.sections.map((s,i)=><button key={i} aria-pressed={!needle&&i===current} onClick={()=>{setCurrent(i);setQuery('')}}>{s.name}</button>)}</nav>
    <input type="search" aria-label="Search dashboard" placeholder="Find a figure or topic" value={query} onChange={e=>setQuery(e.target.value)}/></div>
    {!matches.length&&<p>No matching topics.</p>}
    {matches.map(s=><div className="db-topic" key={board.sections.indexOf(s)}>
      <h2>{s.name}</h2><p>{s.intro||(!s.blocks.length&&!s.pages.length?'–':'')}</p>
      {s.blocks.map((b,i)=><Graphic block={b} key={i}/>)}
      {!!s.pages.length&&<div className="db-gallery">{s.pages.map(p=><button key={p} onClick={()=>{setFigure(p);setZoom(false);dialog.current?.showModal()}}>
       <img loading="lazy" src={image(p)} alt={board.pages[p-1].title}/><span>{board.pages[p-1].title}<Expand size={16}/></span>
      </button>)}</div>}
    </div>)}
    <dialog className="db-detail" ref={dialog} onClose={()=>setFigure(0)} aria-label="Image detail">
     {figure>0&&<><header><b>{board.pages[figure-1].title}</b><button onClick={()=>setZoom(!zoom)}>{zoom?'Fit':'Zoom'}</button><button aria-label="Close detail" onClick={()=>dialog.current?.close()}><X/></button></header>
     <div><img style={{width:zoom?'1920px':'100%'}} src={image(figure)} alt={board.pages[figure-1].title}/></div>
     {board.pages[figure-1].text&&<details><summary>Description</summary><p>{board.pages[figure-1].text}</p></details>}</>}
    </dialog>
  </>}
 </div>
}
