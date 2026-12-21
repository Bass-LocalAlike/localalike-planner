// A link card's title and description, fetched by the server on the person's explicit request.
// Only public https pages are read, redirects are followed by hand and re-checked, and only a small
// part of the page is downloaded. No picture is fetched: the card shows the site name instead.
const PRIVATE_SUFFIX=/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|invalid|example|onion)$/i;
export function publicHttps(value:string):URL|null{
 let url:URL;try{url=new URL(value);}catch{return null;}
 if(url.protocol!=='https:'||url.username||url.password||(url.port&&url.port!=='443'))return null;
 const host=url.hostname.toLowerCase();
 // Names only: an address written as numbers (IPv4, IPv6, decimal or hex) is refused outright.
 if(!host.includes('.')||host.startsWith('[')||/^[0-9.]+$/.test(host)||/^0x/i.test(host)||!/^[a-z0-9.-]+$/.test(host)||PRIVATE_SUFFIX.test(host))return null;
 if(!/[a-z]/.test(host.split('.').at(-1)||''))return null;
 return url;
}
const entity=(text:string)=>text.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi,(_,code:string)=>{const c=code.toLowerCase();if(c==='amp')return '&';if(c==='lt')return '<';if(c==='gt')return '>';if(c==='quot')return '"';if(c==='apos')return "'";if(c==='nbsp')return ' ';const n=c.startsWith('#x')?parseInt(c.slice(2),16):parseInt(c.slice(1),10);return Number.isFinite(n)&&n>31&&n<0x10ffff?String.fromCodePoint(n):'';});
const clean=(text:string,max:number)=>entity(text).replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
export function readPreview(html:string){
 const head=html.slice(0,120000),meta=(names:string[])=>{for(const name of names){const tag=new RegExp('<meta[^>]+(?:property|name)=["\']'+name+'["\'][^>]*>','i').exec(head)?.[0];const value=tag&&/content=("([^"]*)"|'([^']*)')/i.exec(tag);if(value)return value[2]??value[3]??'';}return '';};
 return {title:clean(meta(['og:title','twitter:title'])||/<title[^>]*>([^<]*)<\/title>/i.exec(head)?.[1]||'',200),description:clean(meta(['og:description','description','twitter:description']),300),site:clean(meta(['og:site_name']),80)};
}
export async function linkPreview(value:string,fetcher:typeof fetch=fetch){
 let url:URL|null=publicHttps(value);if(!url)return null;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4000);
 try{
  for(let hop=0;hop<4;hop++){
   const response:Response=await fetcher(url.href,{redirect:'manual',signal:controller.signal,headers:{Accept:'text/html',"User-Agent":'LinkPreview/1.0'}});
   if(response.status>=300&&response.status<400){const next:string|null=response.headers.get('location');url=next?publicHttps(new URL(next,url).href):null;if(!url)return null;continue;}
   if(!response.ok||!/text\/html|application\/xhtml/i.test(response.headers.get('content-type')||'')||!response.body)return null;
   const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
   while(size<160000){const part=await reader.read();if(part.done)break;chunks.push(part.value);size+=part.value.length;}
   void reader.cancel().catch(()=>{});
   const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
   const found=readPreview(new TextDecoder('utf-8',{fatal:false}).decode(bytes));
   return found.title?{...found,host:url.hostname.replace(/^www\./,'')}:null;
  }
  return null;
 }catch{return null;}finally{clearTimeout(timer);}
}
