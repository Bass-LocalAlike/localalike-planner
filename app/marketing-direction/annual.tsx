import {useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Play,X,Maximize,Users,MapPin,Heart,Globe,Compass,Layers} from 'lucide-react';
import {ExternalLink} from 'lucide-react';
import type {Direction, DirectionRecord} from '@/lib/marketing-direction/model';

function Section({line}:{line:string}) {
  const source = /^(.{1,100}) \| (https:\/\/(?:drive|docs)\.google\.com\/\S+)$/.exec(line);
  if(source) return <a className="md-btn" href={source[2]} target="_blank" rel="noopener noreferrer">{source[1]} <ExternalLink size={14}/></a>;
  const [title,...parts]=line.split(' • ');
  if(!parts.length) return <p>{line}</p>;
  const steps=parts.join(' • ').split(' → ');
  return <section><strong>{title}</strong>
    {steps.length>1 ? <ol>{steps.map((step,i)=><li key={i}>{step}</li>)}</ol> :
    <div>{parts.map((part,i)=>{
      const hex=part.match(/#[0-9a-f]{6}$/i)?.[0];
      return hex ? <span key={i}><i style={{backgroundColor:hex}}/>{part}</span> : <p key={i}>{part}</p>;
    })}</div>}
  </section>;
}

export function AnnualBriefs({rows}:{rows:DirectionRecord<Direction>[]}) {
  return <>{rows.filter(r=>r.status!=='archived' && (r.data.description || r.data.objective)).map(r=>
    <details className="md-annual" key={r.id} open={rows.length===1}>
      <summary>{r.data.name} · {r.status}</summary>
      <Present key={r.revision} row={r}/>
      <p>{r.data.objective}</p>
      <div>{(r.data.description||'').split('\n').filter(Boolean).map((line,i)=><Section key={i} line={line}/>)}</div>
    </details>)}</>;
}

const symbols=[Users,MapPin,Heart,Globe,Compass,Layers];
function Story({line}:{line:string}) {
  const [title,...values]=line.split(' • ');
  const body=values.join(' • ');
  const steps=body.split(' → ');
  const palette=values.length>1 && values.every(v=>/#[a-f0-9]{6}$/i.test(v));
  const list=body.match(/^[^.]+, [^.]+, [^.]+, and [^.]+\./)?.[0];
  const items=list?.slice(0,-1).split(/, (?:and )?/) || [];
  const phrases=body.split(/(?<=\.) (?=[A-Z])/);
  if(!values.length)return <p className="la-lead">{line}</p>;
  return <>
    <h2>{title}</h2>
    {palette ? <div className="la-swatches">{values.map((v,i)=>
      <div key={i}><div style={{background:v.slice(-7)}}/>{v.slice(0,-7)}<small>{v.slice(-7)}</small></div>)}</div>
    : steps.length>1 ? <div className="la-flow">{steps.map((step,i)=>
      <div key={i}><b>0{i+1}</b>{step}{i<steps.length-1&&<ArrowRight aria-hidden/>}</div>)}</div>
    : items.length ? <><div className="la-grid">{items.map((v,i)=>{
      const Icon=symbols[i%symbols.length];
      return <div key={i}><Icon aria-hidden/>{v}</div>;
    })}</div><p>{body.slice(list?.length)}</p></>
    : phrases.length>1 ? <div className="la-grid">{phrases.map((p,i)=><div key={i}><small>0{i+1}</small>{p}</div>)}</div>
    : <p className="la-lead">{body}</p>}
  </>;
}

function Present({row}:{row:DirectionRecord<Direction>}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(0);
  const {name,objective,description,start}=row.data;
  const lines=(description||'').split('\n').map(s=>s.trim()).filter(Boolean);
  const source=(s:string)=>/^.{1,100} \| https:\/\/(drive|docs)\.google\.com\/\S+$/.test(s);
  const sources=lines.filter(source);
  const slides=lines.filter(s=>!source(s));
  const last=slides.length+Number(!!sources.length);
  const move=(n:number)=>setIndex(Math.max(0,Math.min(last,n)));
  return <>
    <button type="button" className="md-btn is-primary" style={{marginBlock:12}} onClick={()=>{setIndex(0);ref.current?.showModal()}}><Play size={16}/> Present</button>
    <dialog ref={ref} className="la-show" aria-label={name} onKeyDown={e=>{
      if(e.key==='ArrowRight'||e.key==='PageDown')move(index+1);
      else if(e.key==='ArrowLeft'||e.key==='PageUp')move(index-1);
      else if(e.key==='Home')move(0);
      else if(e.key==='End')move(last);
      else return;
      e.preventDefault();
    }}>
      <div className="la-stage" data-cover={index===0}>
        <header><strong>Local Alike　/　{start?.slice(0,4)}　·　{row.status}</strong>
          {typeof document!=='undefined' && document.fullscreenEnabled && <button aria-label="Toggle fullscreen" onClick={()=>{const target=ref.current?.querySelector('.la-stage');if(document.fullscreenElement)void document.exitFullscreen();else void target?.requestFullscreen().catch(()=>{})}}><Maximize/></button>}
          <button aria-label="Close presentation" onClick={()=>ref.current?.close()}><X/></button>
        </header>
        <div className="la-frame" key={index} aria-live="polite">
          {index===0 ? <><div className="la-orbit" aria-hidden><Compass/></div><h2>{name.replace(/^\d{4} \| /,'')}</h2><p>{objective}</p></>
          : index<=slides.length ? <Story line={slides[index-1]}/>
          : <><h2>Original decks</h2>{sources.map((s,i)=><Section key={i} line={s}/>)}</>}
        </div>
        <footer><button disabled={!index} aria-label="Previous slide" onClick={()=>move(index-1)}><ArrowLeft/></button>
          <progress max={last+1} value={index+1}/><span>{index+1} / {last+1}</span>
          <button disabled={index===last} aria-label="Next slide" onClick={()=>move(index+1)}><ArrowRight/></button>
        </footer>
      </div>
    </dialog>
  </>;
}
