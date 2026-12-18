import {candidatePageAllowed,selectedInstagram} from './page-selection';
import { env } from 'cloudflare:workers';
import { decryptValue, encryptValue } from '@/lib/secure-value';
export const GRAPH = 'https://graph.facebook.com/v26.0';
export type PageAsset = {id:string;name?:string;access_token?:string;tasks?:string[];instagram_business_account?:{id?:string;username?:string;name?:string}};
export async function graph(path:string,token:string,params:Record<string,string>={},source:Source=path==='debug_token'?'permissions':'studio',pause?:()=>void) {
 const url=new URL(`${GRAPH}/${path}`);for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
 const response=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'manual',headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
 const body=await response.json() as any;
 if(response.headers&&((metaPressure(response.headers)??0)>=80||[4,17,32,613,429].includes(body.error?.code||response.status)))pause?.();
 await observeMeta(response,source,body.error?.code);
 if(!response.ok||body.error)throw new Error(body.error?.code===190?'Meta authorization expired or was revoked. Reauthorize this Page.':`Meta request failed (${body.error?.code||response.status}). Check Page access and insights permissions.`);
 return body;
}
export function publicPage(asset:PageAsset){return {id:asset.id,name:asset.name,tasks:asset.tasks,instagram_business_account:selectedInstagram(asset).instagram_business_account}}
export async function connectedPages(allGrants=false){
 const rows=await env.DB!.prepare('SELECT id, encrypted_token AS encryptedToken, assets_json AS assetsJson, expires_at AS expiresAt, updated_at AS updatedAt, connected_by AS connectedBy, token_type AS tokenType FROM meta_connections ORDER BY id DESC').all<any>();
 const found=new Map<string,PageAsset & {expiresAt:string|null;updatedAt:string;connectedBy:string}>();
 for(const row of rows.results||[]){let token:string;try{token=await decryptValue(row.encryptedToken)}catch{continue}
 let list:PageAsset[]=[];try{list=JSON.parse(row.assetsJson)}catch{continue}
 // Existing grants remain untouched; discover Page tokens only server-side.
 if(!String(row.tokenType).startsWith('page:'))try{const live=await graph('me/accounts',token,{fields:'id,name,access_token,tasks,instagram_business_account{id,username,name}',limit:'100'});list=[...live.data,...list]}catch{}
 for(const asset of list)if(candidatePageAllowed(asset)&&asset.id&&(!String(row.tokenType).startsWith('page:')||row.tokenType==='page:'+asset.id)&&
  (!allGrants||String(row.tokenType).startsWith('page:')||asset.access_token)&&!found.has(allGrants?row.id+':'+asset.id:asset.id))
  found.set(allGrants?row.id+':'+asset.id:asset.id,{...selectedInstagram(asset),access_token:asset.access_token||token,expiresAt:row.expiresAt,updatedAt:row.updatedAt,connectedBy:row.connectedBy});
 }
 return [...found.values()];
}
export async function savePage(asset:PageAsset,token:string,email:string,expiresAt:string|null){
 if(!candidatePageAllowed(asset))throw new Error("This Page is not selected for this planner.");
 const now=new Date().toISOString();
 // Append-only grants preserve all previous credentials, including unrelated Pages.
 await env.DB!.prepare('INSERT INTO meta_connections (connected_by, encrypted_token, token_type, expires_at, assets_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(email,await encryptValue(token),`page:${asset.id}`,expiresAt,JSON.stringify([publicPage(asset)]),now,now).run();
}
export async function listPages(token:string){
 const candidate=process.env.PLANNER_RUNTIME==='vercel'||process.env.VERCEL==='1';
 const paths=candidate?['me/accounts','977019441021429/owned_pages','977019441021429/client_pages']:['me/accounts'];
 const results=await Promise.allSettled(paths.map(async path=>{
  const pages:PageAsset[]=[];let after='';
  for(let n=0;n<20;n++){
   const body=await graph(path,token,{fields:'id,name,access_token,tasks,instagram_business_account{id,username,name}',limit:'100',...(after?{after}:{})});
   if(!Array.isArray(body.data))throw new Error('Meta returned an invalid Page list.');
   pages.push(...body.data);if(!body.paging?.next)break;
   after=body.paging.cursors?.after;if(!after)break;
  }return pages;
 }));
 const available=results.filter((result):result is PromiseFulfilledResult<PageAsset[]>=>result.status==='fulfilled');
 if(!available.length)throw new Error('Meta could not list Pages. Check the Page grants and business_management permission.');
 // Prefer /me/accounts Page credentials; business discovery fills missing Pages.
 const selected=new Map<string,PageAsset>();
 for(const result of available)for(const page of result.value)if(page.id&&candidatePageAllowed(page)&&!selected.has(page.id))selected.set(page.id,selectedInstagram(page));
 return [...selected.values()];
}

// Only operational counters, never tokens, request URLs, or content.
type Source='permissions'|'analytics'|'studio'|'publishing';
export function metaPressure(headers:Headers){
 const values:number[]=[];
 for(const key of ['x-app-usage','x-page-usage','x-business-use-case-usage']){
  try{
   const data=JSON.parse(headers.get(key)||'null');
   for(const row of key==='x-business-use-case-usage'?Object.values(data||{}).flat():[data]){
    for(const n of [row?.call_count,row?.total_time,row?.total_cputime])if(typeof n==='number'&&Number.isFinite(n))values.push(n);
   }
  }catch{}
 }
 return values.length?Math.max(...values):null;
}
export async function observeMeta(response:Response,source:Source,code?:number){
 if(!env.DB||!response.headers)return;
 const now=Date.now(),hour=Math.floor(now/3600000),usage=metaPressure(response.headers);
 const delay=[4,17,32,613,429].includes(code||response.status)?Math.max(300,Number(response.headers.get('retry-after'))||0):0;
 const state={hour,count:1,usage,seen:usage===null?0:now,until:delay?now+delay*1000:0};
 try{
  await env.DB.prepare(`INSERT INTO meta_settings(key,encrypted_value,updated_by,updated_at) VALUES (?,?, 'meta-monitor',?)
   ON CONFLICT(key) DO UPDATE SET updated_at=excluded.updated_at, encrypted_value=json_set(excluded.encrypted_value,
    '$.count',CASE WHEN json_extract(meta_settings.encrypted_value,'$.hour')=? THEN json_extract(meta_settings.encrypted_value,'$.count')+1 ELSE 1 END,
    '$.until',max(json_extract(meta_settings.encrypted_value,'$.until'),?),
    '$.usage',coalesce(?,json_extract(meta_settings.encrypted_value,'$.usage')),
    '$.seen',max(json_extract(meta_settings.encrypted_value,'$.seen'),?))`).bind('usage:v1:'+source,JSON.stringify(state),new Date(now).toISOString(),hour,state.until,usage,state.seen).run();
 }catch{console.warn('Meta usage sample unavailable');}
}
export async function metaBudget(){
 const now=Date.now(),hour=Math.floor(now/3600000);
 const rows=await env.DB!.prepare("SELECT key,encrypted_value AS sample FROM meta_settings WHERE key LIKE 'usage:v1:%'").all<{key:string;sample:string}>();
 let until=0,permissionUntil=0,usage:number|null=null;
 const counts:Record<string,number>={};
 for(const row of rows.results){
  const sample=JSON.parse(row.sample);
  if(sample.hour===hour)counts[row.key.slice(9)]=sample.count;
  if(sample.seen>now-900000&&sample.usage!==null)usage=Math.max(usage??0,sample.usage);
  if(row.key==='usage:v1:permissions')permissionUntil=sample.until;
  until=Math.max(until,sample.until);
 }
 const due=await env.DB!.prepare(`SELECT 1 AS active FROM studio_publishing WHERE status IN ('ready','preparing','processing','publishing','checking') AND json_extract(payload_json,'$.scheduledAt') BETWEEN ? AND ? LIMIT 1`).bind(now-86400000,now+900000).first();
 return {usage,counts,until,permissionUntil,paused:until>now||(usage??0)>=80||!!due,due:!!due};
}
export async function requireAnalytics(){
 if((await metaBudget()).paused)throw Error('Analytics paused to protect publishing. Try again later.');
}
export function analyticsReader(){
 let stopped=false,active=0;
 const queue:Array<()=>void>=[];
 return async(path:string,token:string,params:Record<string,string>={})=>{
  if(active>=3)await new Promise<void>(resume=>queue.push(resume));
  else active++;
  try{
   if(stopped)throw Error('Analytics paused');
   return await graph(path,token,params,'analytics',()=>{stopped=true;});
  }finally{
   const resume=queue.shift();
   if(resume)resume();else active--;
  }
 };
}

export async function analyticsPage(next:string,token:string,read=analyticsReader()){
 const url=new URL(next);
 if(url.origin!==new URL(GRAPH).origin||!url.pathname.startsWith('/v26.0/'))throw Error('Unexpected pagination source');
 url.searchParams.delete('access_token');
 return read(url.pathname.slice('/v26.0/'.length),token,Object.fromEntries(url.searchParams));
}
