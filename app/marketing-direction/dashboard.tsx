import {useEffect,useRef,useState} from 'react';
import {Pencil,Expand,X,Settings2} from 'lucide-react';
import {type Board,yearView,indicators,topics,delta,withFigure,compactMedia,items,validBoard} from '@/lib/marketing-direction/dashboard';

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
 if(!b.rows.length)return <p>Add a row to preview {b.title}.</p>;
 if(['bars','line','donut'].includes(b.mode)&&b.rows.some(r=>!r[1]?.trim()||!Number.isFinite(+r[1])||+r[1]<0))return <p>Enter a nonnegative number in the second column for each row.</p>;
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
 const [part,setPart]=useState<number>(),[loading,setLoading]=useState(false);
 const active=draft??board;
 const topic=draft?.sections[current];
 const selected=part!=null?topic?.blocks[part]:undefined;
 function refresh(){if(draft)setDraft({...draft})}
 function begin(i:number,k:number){
  if(!board)return;
  const copy=structuredClone(board);
  copy.pages.forEach((p,j)=>p.priorIndex=j+1);
  const s=copy.sections[i];s.blocks=items(s);
  setCurrent(i);setDraft(copy);setPart(k);setEditing(true);setError('');setQuery('');
 }
 const picture=(n:number)=>{
  const p=active?.pages[n-1];
  return p?.image?'data:image/webp;base64,'+p.image:image(p?.priorIndex??n);
 };
 const show=(v:Block)=>v.mode!=='gallery'?<Graphic block={v}/>:<section className="db-panel"><h3>{v.title}</h3>
 <div className="db-gallery">{v.rows.map(([id])=>{
  const n=Number(id),p=active?.pages[n-1];
  return p&&<button key={id} onClick={()=>{setFigure(n);setZoom(false);dialog.current?.showModal()}}>
   <img loading="lazy" src={picture(n)} alt={p.title}/><span>{p.title}<Expand size={16}/></span></button>
 })}</div><p>{v.note}</p></section>;
 async function upload(files:File[],replace?:number){
  if(!draft||!selected||!files.length)return;
  setLoading(true);setError('');
  try{
   const prepared=[];
   for(const file of files){
    const bitmap=await createImageBitmap(file);
    const canvas=document.createElement('canvas'),scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
    canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const data=canvas.toDataURL('image/webp',.86).split(',')[1];
    if(!data.startsWith('UklGR')||data.length>1100000)throw Error();
    prepared.push({title:file.name.slice(0,180),text:'',image:data});
   }
   if(replace!==undefined)draft.pages[replace-1].image=prepared[0].image;
   else for(const p of prepared)selected.rows.push([String(draft.pages.push(p))]);
   refresh();
  }catch{setError('Choose a smaller PNG, JPEG or WebP image.')}finally{setLoading(false)}
 }
 function controls<T,>(list:T[],i:number,select?:(j:number)=>void){
  const move=(j:number)=>{list.splice(j,0,...list.splice(i,1));select?.(j);refresh()};
  return <div className="studio-controls">
   <button disabled={!i} aria-label="Move up" onClick={()=>move(i-1)}>↑</button>
   <button disabled={i===list.length-1} aria-label="Move down" onClick={()=>move(i+1)}>↓</button>
   <button onClick={()=>{list.splice(i,1);select?.(-1);refresh()}}>Remove</button></div>
 }
 const save=async()=>{
  if(!draft||!state||pending)return;
  setPending(true);setError('');
  try{
   const output=part==null?draft:compactMedia(draft,current);
   if(!validBoard(output,year))throw Error('Check titles, image selection, numeric chart values and colour codes. Up to 70 images per year.');
   const r=await fetch(api+'&rev='+state.rev,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(output)});
   const result=await r.json() as Snapshot&{error?:string};if(!r.ok)throw Error(result.error);
   setState(result);setEditing(false);setDraft(undefined);setPart(undefined);setQuery('');
  }catch(e){setError(e instanceof Error?e.message:'Check the saved revision before retrying.')}finally{setPending(false)}
 };
 const section=board?.sections[current];
 const needle=query.trim().toLowerCase();
 const matches=board?.sections.filter(s=>!needle?s===section:[s.name,s.intro,...s.blocks.flatMap(b=>[b.title,b.note,...b.rows.flat()])].join(' ').toLowerCase().includes(needle)||s.pages.some(p=>JSON.stringify(board.pages[p-1]).toLowerCase().includes(needle)))||[];
 const image=(p:number)=>api+'&rev='+state?.rev+'&page='+p;
 const creationName=(b:Board)=>'Section '+(b.sections.length+1);
 const start=()=>{setError('');setDraft(board?{...structuredClone(board),pages:board.pages.map((p,i)=>({...p,priorIndex:i+1}))}:{year,title:'Local Alike',subtitle:'',status:'Draft',metrics:[],pages:[],sections:[{name:'Priorities',intro:'',pages:[],blocks:[]}]});setEditing(true)};
 return <div className="db-home">
  <div className="db-tools"><span>Annual dashboard　/　{year}　·　Owner only{state?.rev?'　·　Revision '+state.rev:''}</span>
   {state&&!editing&&<button className="md-btn" onClick={start}><Settings2 size={16}/>Edit dashboard</button>}</div>
  {!editing&&board&&<div className="db-switch"><nav aria-label="View"><button aria-pressed={!compare} onClick={()=>setCompare(false)}>Annual plan</button><button aria-pressed={compare} onClick={()=>setCompare(true)}>Compare years</button></nav></div>}
  {error&&<p role="alert" className="md-error">{error}</p>}
  {!state&&!error&&<p>Loading dashboard…</p>}
  {editing&&draft&&topic&&part!=null&&<div className="studio-layout">
   <fieldset className="db-panel db-editor studio-side" disabled={pending||loading}>
    <div className="studio-head"><strong>{topic.name}</strong><button className="md-btn" onClick={()=>{setEditing(false);setDraft(undefined);setError('');setPart(undefined)}}>Cancel</button>
    <button className="md-btn is-primary" onClick={()=>void save()}>{pending?'Saving…':'Save section'}</button></div>
    {error&&<p role="alert">{error}</p>}
    <select aria-label="Edit item" value={part} onChange={e=>setPart(+e.target.value)}>
     <option value={-1}>Section introduction</option>
     {topic.blocks.map((v,j)=><option key={j} value={j}>{j+1} · {v.title}</option>)}</select>
    <select aria-label="Add item" value="" onChange={e=>{
     const m=e.target.value as Block['mode'];
     setPart(topic.blocks.length);topic.blocks.push({mode:m,title:m==='gallery'?'Photos':'New '+m,rows:m==='gallery'?[]:m==='palette'?[['Primary','#F9644E']]:m==='table'?[['Label','Value'],['','']]:[['','']]});refresh();
    }}><option value="" disabled>＋ Add item</option>{['bars','line','donut','table','gallery','grid','palette','path'].map(m=><option value={m} key={m}>{m==='gallery'?'Image or gallery':m}</option>)}</select>
    {!selected?<>{current>=topics.length&&<label>Section name<input value={topic.name} onChange={e=>{topic.name=e.target.value;refresh()}}/></label>}
    <label>Introduction<textarea rows={5} value={topic.intro} onChange={e=>{topic.intro=e.target.value;refresh()}}/></label>
    {topic.blocks.map((v,j)=><div key={j} className="studio-line"><button onClick={()=>setPart(j)}>{j+1}. {v.title}</button>{controls(topic.blocks,j,()=>setPart(-1))}</div>)}</>:<>
    <label>Title<input value={selected.title} onChange={e=>{selected.title=e.target.value;refresh()}}/></label>
    {controls(topic.blocks,part,setPart)}
    {selected.mode==='gallery'?<><label>Add photos<input type="file" multiple accept="image/png,image/webp,image/jpeg" onChange={e=>void upload(Array.from(e.target.files??[]))}/></label>
    {selected.rows.map(([id],j)=>{const p=draft.pages[+id-1];return <details key={id}><summary>{j+1} · {p.title}</summary>
    <label>Caption<input value={p.title} onChange={e=>{p.title=e.target.value;refresh()}}/></label>
    <label>Description<textarea value={p.text} onChange={e=>{p.text=e.target.value;refresh()}}/></label>
    <label>Replace image<input type="file" accept="image/png,image/webp,image/jpeg" onChange={e=>void upload(Array.from(e.target.files??[]),+id)}/></label>
    {controls(selected.rows,j)}</details>})}</>:<>
    <label>Format<select value={selected.mode} onChange={e=>{selected.mode=e.target.value as Block['mode'];refresh()}}>{['bars','line','donut','table','grid','path','palette'].map(m=><option key={m}>{m}</option>)}</select></label>
    <p>{selected.mode==='table'?'First row contains column names.':selected.mode==='palette'?'Name, hex colour and description.':'Label, value and optional details.'}</p>
    <div className="studio-sheet">{selected.rows.map((r,j)=><div key={j} className="studio-line"><span>{j+1}</span>
    {r.map((v,k)=><textarea key={k} aria-label={'Row '+(j+1)+' column '+(k+1)} rows={v.length>45?4:1} value={v} onChange={e=>{r[k]=e.target.value;if(k===1&&r[2]&&['bars','line','donut'].includes(selected.mode))r[2]='';refresh()}}/>)}{controls(selected.rows,j)}</div>)}</div>
    <div className="studio-controls"><button disabled={selected.rows.length>=80} onClick={()=>{selected.rows.push(Array(selected.rows[0]?.length||2).fill(''));refresh()}}>＋ Row</button>
    <button disabled={selected.rows.some(r=>r.length>=12)} onClick={()=>{selected.rows.forEach(r=>r.push(''));refresh()}}>＋ Column</button>
    <button onClick={()=>{selected.rows.forEach(r=>{if(r.length>1)r.pop()});refresh()}}>Remove last column</button></div>
    </>}
    <label>Note<textarea value={selected.note||''} onChange={e=>{selected.note=e.target.value;refresh()}}/></label></>}
   </fieldset>
   <div className="studio-live"><strong>Live preview · {topic.name}</strong><p>{topic.intro}</p>
   {(selected?[selected]:topic.blocks).map((v,i)=><div key={i}>{show(v)}</div>)}</div>
  </div>}
  {editing&&draft&&part==null&&<section className="db-panel db-editor">
   <h3>Edit {year}</h3>
   <section className="db-hero"><div><b>{draft.status}</b><h2>{draft.title}</h2><p>{draft.subtitle}</p></div></section>
   <div className="db-metrics">{draft.metrics.map(([v,l],i)=><div key={i}><strong>{v}</strong>{l}</div>)}</div>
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
   <div className="md-actions"><button className="md-btn" onClick={()=>setDraft({...draft,sections:[...draft.sections,{name:creationName(draft),intro:'',pages:[],blocks:[]}]})}>Add section</button>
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
    <div className="db-switch"><nav aria-label="Dashboard sections">{board.sections.map((s,i)=><button key={i} aria-pressed={!needle&&i===current} onClick={()=>{setCurrent(i);setQuery('')}}>{s.name} · {items(s).length}</button>)}</nav>
    <input type="search" aria-label="Search dashboard" placeholder="Find a figure or topic" value={query} onChange={e=>setQuery(e.target.value)}/></div>
    {!matches.length&&<p className="list-empty">No matching topics.</p>}
    {matches.map(s=><div className="db-topic" key={board.sections.indexOf(s)}>
      <h2>{s.name}</h2><p>{s.intro||(!s.blocks.length&&!s.pages.length?'–':'')}</p>
      <button className="md-btn" onClick={()=>begin(board.sections.indexOf(s),-1)}>Edit section · Add or reorder</button>
      {items(s).map((v,i)=><div key={i}><button className="md-btn" onClick={()=>begin(board.sections.indexOf(s),i)}><Pencil size={14}/> Edit {v.title}</button>{show(v)}</div>)}
    </div>)}
  </>}
  {active&&    <dialog className="db-detail" ref={dialog} onClose={()=>setFigure(0)} aria-label="Image detail">
     {figure>0&&<><header><b>{active.pages[figure-1].title}</b><button onClick={()=>setZoom(!zoom)}>{zoom?'Fit':'Zoom'}</button><button aria-label="Close detail" onClick={()=>dialog.current?.close()}><X/></button></header>
     <div><img style={{width:zoom?'1920px':'100%'}} src={picture(figure)} alt={active.pages[figure-1].title}/></div>
     {active.pages[figure-1].text&&<details><summary>Description</summary><p>{active.pages[figure-1].text}</p></details>}</>}
    </dialog>}
 </div>
}
