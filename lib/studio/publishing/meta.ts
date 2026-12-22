import 'server-only';
import {env} from 'cloudflare:workers';
import {decryptValue} from '@/lib/secure-value';
import {connectedPages,graph,GRAPH,observeMeta,metaBudget,type PageAsset} from '@/lib/meta/connections';
import type {PublishingAccount,SocialPlatform} from './model';
export const META_APP_ID='1426024552882115';
export class MetaPublishingError extends Error {constructor(message:string,readonly definite=false,readonly code?:number){super(message);}}
/** Meta's own explanation, shortened, with anything that looks like an address or a credential removed. */
export function metaReason(error:{message?:string;error_user_title?:string;error_user_msg?:string;error_subcode?:number}|undefined){
 const text=String(error?.error_user_msg||error?.error_user_title||error?.message||'').replace(/https?:\/\/\S+/g,'[address]').replace(/\b[A-Za-z0-9_-]{40,}\b/g,'[hidden]').replace(/\s+/g,' ').trim().slice(0,180);
 return (error?.error_subcode?'subcode '+error.error_subcode+(text?': ':''):'')+text;
}
export async function publishingCapability(page:PageAsset):Promise<PublishingAccount>{
 const result:PublishingAccount={pageId:page.id,name:page.name||page.id,instagramId:page.instagram_business_account?.id,instagramName:page.instagram_business_account?.username,facebook:false,instagram:false};
 try{
  const setting=await env.DB!.prepare("SELECT encrypted_value AS value FROM meta_settings WHERE key='app_secret'").first<{value:string}>();if(!setting)throw Error();
  const secret=await decryptValue(setting.value),token=await graph('debug_token',META_APP_ID+'|'+secret,{input_token:page.access_token||''});
  const data=token.data as {app_id?:string;is_valid?:boolean;scopes?:string[];profile_id?:string;granular_scopes?:Array<{scope:string;target_ids?:string[]}>};
  const scoped=(name:string,targets:string[])=>!!data.scopes?.includes(name)&&!(data.granular_scopes||[]).some(s=>s.scope===name&&s.target_ids?.length&&!s.target_ids.map(String).some(id=>targets.includes(id)));
  const valid=data.is_valid&&String(data.app_id)===META_APP_ID&&(!data.profile_id||String(data.profile_id)===page.id)&&page.tasks?.includes('CREATE_CONTENT');
  result.facebook=!!valid&&scoped('pages_manage_posts',[page.id])&&scoped('pages_read_engagement',[page.id]);
  result.instagram=!!valid&&!!result.instagramId&&scoped('instagram_basic',[page.id,result.instagramId])&&scoped('instagram_content_publish',[page.id,result.instagramId])&&scoped('pages_read_engagement',[page.id]);
  if(!valid)result.issue=!data.is_valid?'Invalid or expired grant':String(data.app_id)!==META_APP_ID?'Different Meta app':!page.tasks?.includes('CREATE_CONTENT')?'Page lacks Create content':'Page identity mismatch';
  else{
   const missing=['pages_read_engagement','pages_manage_posts',...(result.instagramId?['instagram_basic','instagram_content_publish']:[])].filter(name=>!scoped(name,name.startsWith('instagram_')?[page.id,result.instagramId!]:[page.id]));
   if(missing.length)result.issue='Missing or out of scope · '+missing.join(', ');
  }
 }catch(e){
  const code=e instanceof Error?e.message.match(/Meta request failed \((\d+)\)/)?.[1]:undefined;
  result.issue=code?'Meta verification error '+code:'Unable to verify credential with Meta';
 }
 return result;
}

type Grant=Awaited<ReturnType<typeof connectedPages>>[number];
// Analytics still uses the latest grant. Publishing verifies each destination independently.
// Keep credential selection server-only and pin fallback to the same authorizer and target.
const limited=(cap:PublishingAccount)=>/^Meta verification error (4|17|32|613|429)$/.test(cap.issue||'');
// Only cache display hints. Scheduling and execution always require live validation.
async function displayCapability(page:Grant){
 const cache=(globalThis.caches as (CacheStorage & {default?:Cache})|undefined)?.default;
 if(!cache)return publishingCapability(page);
 const input=JSON.stringify([META_APP_ID,page.id,page.instagram_business_account?.id,page.tasks,page.connectedBy,page.access_token]);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input));
 const key='https://planner.localalike.com/__internal/meta-check/'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 try{
  const response=await cache.match(key);
  if(response)return await response.json() as PublishingAccount;
 }catch{}
 const cap=await publishingCapability(page);
 const ttl=limited(cap)?120:cap.facebook||cap.instagram?900:60;
 try{await cache.put(key,Response.json(cap,{headers:{'Cache-Control':'public, max-age='+ttl}}));}catch{}
 return cap;
}
async function resolveGrants(rows:Grant[],only?:SocialPlatform){
 const latest=rows[0];
 const selected:Partial<Record<SocialPlatform,Grant>>={};
 let first:PublishingAccount|undefined;
 const seen=new Set<string>();
 for(const page of rows){
  if(!page.access_token||seen.has(page.access_token)||page.connectedBy!==latest.connectedBy||page.id!==latest.id)continue;
  seen.add(page.access_token);
  const cap=await (only?publishingCapability(page):displayCapability(page));
  first??=cap;
  if(limited(cap)){first=cap;break;}
  if(cap.facebook&&!selected.facebook)selected.facebook=page;
  if(cap.instagram&&cap.instagramId===latest.instagram_business_account?.id&&!selected.instagram)selected.instagram=page;
  if(only?selected[only]:selected.facebook&&(!latest.instagram_business_account?.id||selected.instagram))break;
 }
 const account:PublishingAccount={pageId:latest.id,name:latest.name||latest.id,instagramId:latest.instagram_business_account?.id,instagramName:latest.instagram_business_account?.username,
  facebook:!!selected.facebook,instagram:!!selected.instagram};
 const fallback=(['facebook','instagram'] as const).filter(k=>selected[k]&&selected[k]!==latest);
 if(fallback.length)account.issue='Using verified earlier grant for '+fallback.join(' and ')+'. Latest grant · '+(first?.issue||'not eligible');
 else if(!account.facebook||account.instagramId&&!account.instagram)account.issue=first&&limited(first)?'Meta temporarily limited permission checks. Try later without reconnecting.':first?.issue||'Publishing grant unavailable';
 return {account,selected};
}
export async function publishingAccounts(){
 const grants=await connectedPages(true);
 const budget=typeof metaBudget==='function'?await metaBudget():null;
 if(budget&&budget.permissionUntil>Date.now())return [...new Map(grants.map(p=>[p.id,p])).keys()].map(id=>{
  const p=grants.find(g=>g.id===id)!;
  return {pageId:id,name:p.name||id,instagramId:p.instagram_business_account?.id,instagramName:p.instagram_business_account?.username,facebook:false,instagram:false,issue:'Meta temporarily limited permission checks. Try later without reconnecting.'};
 });
 return Promise.all([...new Set(grants.map(p=>p.id))].map(async id=>(await resolveGrants(grants.filter(p=>p.id===id))).account));
}
export async function publishingPage(pageId:string,platform:SocialPlatform,verify=false){
 const pages=(await connectedPages(true)).filter(p=>p.id===pageId);
 if(!pages.length)throw new MetaPublishingError('This Page is disconnected. Check Meta accounts.',true);
 const {selected,account}=await resolveGrants(pages,verify?platform:undefined);
 if(selected[platform])return selected[platform];
 if(!verify&&pages[0].access_token)return pages[0];
 if(account.issue?.startsWith('Meta temporarily'))throw new MetaPublishingError(account.issue,true);
 throw new MetaPublishingError('Publishing permission is missing or expired. Check Manage accounts.',true);
}
export async function metaPublishPost(path:string,token:string,params:Record<string,string>){
 let response:Response;try{response=await fetch((path.endsWith('/videos')?GRAPH.replace('graph.facebook.com','graph-video.facebook.com'):GRAPH)+'/'+path,{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+token,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params),signal:AbortSignal.timeout(20000),cache:'no-store'});}catch{throw new MetaPublishingError('Meta did not confirm the request.');}
 let body:{id?:string;error?:{code?:number;error_subcode?:number;message?:string;error_user_title?:string;error_user_msg?:string}};try{body=await response.json();}catch{throw new MetaPublishingError('Meta returned an unreadable response.');}
 if(response.headers&&typeof observeMeta==='function')await observeMeta(response,'publishing',body.error?.code);
 if(!response.ok||body.error){const reason=metaReason(body.error);throw new MetaPublishingError('Meta rejected this request'+(body.error?.code?' (code '+body.error.code+')':'')+(reason?' · '+reason:'')+'. Check connection, media format and account restrictions.',response.status>=400&&response.status<500,body.error?.code);}
 if(!body.id||!/^\d+(?:_\d+)?$/.test(body.id))throw new MetaPublishingError('Meta did not return a post or media ID.');
 return String(body.id);
}
