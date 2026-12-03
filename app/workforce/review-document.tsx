import type {ReactNode} from 'react';
function linked(text:string):ReactNode[]{return text.split(/(https:\/\/[^\s<>]+)/g).map((part,i)=>part.startsWith('https://')?<a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a>:part.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((chunk,j)=>chunk.startsWith('**')?<strong key={j}>{chunk.slice(2,-2)}</strong>:chunk.startsWith('*')?<em key={j}>{chunk.slice(1,-1)}</em>:chunk));}
/** Plain text only: readable sections and dated proposals, without HTML or inferred approval. */
export default function ReviewDocument({text,compactIntro=false}:{text:string;compactIntro?:boolean}){
 const blocks=text.split(/\n\s*\n/).filter(Boolean),firstDate=blocks.findIndex(b=>/^\d{1,2}\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/i.test(b));
 return <div className="ai-document">{compactIntro&&firstDate>0&&<details className="ai-document-context"><summary>Strategy, assumptions & preparation rules</summary><ReviewDocument text={blocks.slice(0,firstDate).join('\n\n')}/></details>}{(compactIntro&&firstDate>0?blocks.slice(firstDate):blocks).map((block,index)=>{
  const [first,...rest]=block.split('\n');
  const dated=first.match(/^(\d{1,2}\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC))\b(.*)$/i);
  if(dated)return <article className="ai-calendar-entry" key={index}><span className="ai-date">{dated[1]}</span><div><h4>{linked(dated[2].replace(/^\s*[·|—-]\s*/,''))}</h4>{rest.map((line,i)=><p key={i}>{linked(line)}</p>)}</div></article>;
  const heading=first.length<100&&(/[A-Z]/.test(first)&&first===first.toUpperCase()||/^#{1,3}\s/.test(first));
  return <section key={index}>{heading?<h3>{first.replace(/^#{1,3}\s/,'')}</h3>:<p>{linked(first)}</p>}{rest.map((line,i)=><p key={i}>{linked(line)}</p>)}</section>;
 })}</div>;
}
