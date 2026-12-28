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
  return <>{rows.filter(r=>r.status!=='archived' && r.data.description?.includes(' • ')).map(r=>
    <details className="md-annual" key={r.id} open={rows.length===1}>
      <summary>{r.data.name} · {r.status}</summary>
      <p>{r.data.objective}</p>
      <div>{r.data.description.split('\n').filter(Boolean).map((line,i)=><Section key={i} line={line}/>)}</div>
    </details>)}</>;
}
