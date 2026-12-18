import {candidatePageAllowed,selectedInstagram} from './page-selection';
import { env } from 'cloudflare:workers';
import { decryptValue, encryptValue } from '@/lib/secure-value';
export const GRAPH = 'https://graph.facebook.com/v26.0';
export type PageAsset = {id:string;name?:string;access_token?:string;tasks?:string[];instagram_business_account?:{id?:string;username?:string;name?:string}};
export async function graph(path:string,token:string,params:Record<string,string>={}) {
 const url=new URL(`${GRAPH}/${path}`);for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
 const response=await fetch(url,{signal:AbortSignal.timeout(15000),headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
 const body=await response.json() as any;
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
