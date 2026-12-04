// A small, portable Markdown subset keeps briefs readable across workspaces.
export const escapeHtml=(text:string)=>text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export function safeBriefUrl(url:string){try{const parsed=new URL(url);return ['http:','https:','mailto:'].includes(parsed.protocol)?parsed.href:'';}catch{return '';}}
function inline(text:string):string{
 const pattern=/\*\*\*([^*\n]+)\*\*\*|\[([^\]\n]+)\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|https?:\/\/[^\s<>]+/g;let html='',last=0;
 for(const match of text.matchAll(pattern)){html+=escapeHtml(text.slice(last,match.index));const [whole,both,label,url,bold,italic]=match;
  if(both)html+=`<strong><em>${escapeHtml(both)}</em></strong>`;
  else if(label){const href=safeBriefUrl(url);html+=href?`<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`:escapeHtml(whole);}
  else if(bold)html+=`<strong>${inline(bold)}</strong>`;else if(italic)html+=`<em>${inline(italic)}</em>`;
  else html+=`<a href="${escapeHtml(safeBriefUrl(whole))}" target="_blank" rel="noopener noreferrer">${escapeHtml(whole)}</a>`;last=match.index!+whole.length;
 }return html+escapeHtml(text.slice(last));
}
export function briefHtml(text:string){let html='',list='';const close=()=>{if(list){html+=`</${list}>`;list='';}};
 for(const line of text.replace(/\r\n?/g,'\n').split('\n')){const item=/^\s*(?:([-•])|\d+\.)\s+(.+)$/.exec(line);if(item){const kind=item[1]?'ul':'ol';if(list!==kind){close();html+=`<${kind}>`;list=kind;}html+=`<li>${inline(item[2])}</li>`;}else{close();html+=`<div>${line?inline(line):'<br>'}</div>`;}}close();return html;
}
export function briefPlainText(text:string){return text.replace(/\[([^\]\n]+)\]\(([^\s)]+)\)/g,(_,label,url)=>safeBriefUrl(url)?`${label} (${url})`:label).replace(/\*\*([^*\n]+)\*\*/g,'$1').replace(/\*([^*\n]+)\*/g,'$1').replace(/^\s*[-•]\s+/gm,'• ');}
export function serializeBrief(root:Node):string{
 const walk=(node:Node):string=>{if(node.nodeType===3)return node.textContent||'';if(node.nodeType!==1)return '';const el=node as Element,tag=el.tagName.toLowerCase(),body=Array.from(el.childNodes).map(walk).join('');
  if(tag==='br')return '\n';if(tag==='strong'||tag==='b')return body?`**${body}**`:'';if(tag==='em'||tag==='i')return body?`*${body}*`:'';
  if(tag==='a'){const href=safeBriefUrl(el.getAttribute('href')||'');return href?`[${body||href}](${href})`:body;}
  if(tag==='ul'||tag==='ol')return '\n'+Array.from(el.children).map((li,i)=>(tag==='ul'?'- ':`${i+1}. `)+Array.from(li.childNodes).map(walk).join('').trim()).join('\n')+'\n';
  if(tag==='div'||tag==='p')return body+'\n';return body;
 };return Array.from(root.childNodes).reduce((text,node)=>text+(node.nodeType===1&&/^(DIV|P|UL|OL)$/.test((node as Element).tagName)&&text&&!text.endsWith('\n')?'\n':'')+walk(node),'').replace(/\u00a0/g,' ').replace(/\n{3,}/g,'\n\n').trim();
}
