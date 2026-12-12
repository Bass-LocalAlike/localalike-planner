import 'server-only';
import {env} from 'cloudflare:workers';
import {decryptValue} from '@/lib/secure-value';
import {connectedPages,graph,GRAPH,type PageAsset} from '@/lib/meta/connections';
import type {PublishingAccount,SocialPlatform} from './model';
export const META_APP_ID='1426024552882115';
export class MetaPublishingError extends Error {constructor(message:string,readonly definite=false){super(message);}}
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
  if(!result.facebook||result.instagramId&&!result.instagram)result.issue='Publishing access needs authorization for this destination.';
 }catch{result.issue='Publishing access could not be verified. Ask an owner or administrator to connect Meta publishing.';}
 return result;
}
export async function publishingAccounts(){return Promise.all((await connectedPages()).map(publishingCapability));}
export async function publishingPage(pageId:string,platform:SocialPlatform,verify=false){
 const page=(await connectedPages()).find(p=>p.id===pageId);if(!page?.access_token)throw new MetaPublishingError('This Page is disconnected. Reconnect it before continuing.',true);
 if(platform==='instagram'&&!page.instagram_business_account?.id)throw new MetaPublishingError('The selected Instagram professional account is unavailable.',true);
 if(verify&&!(await publishingCapability(page))[platform])throw new MetaPublishingError('Publishing permission is missing or expired. Reconnect this destination.',true);
 return page;
}
export async function metaPublishPost(path:string,token:string,params:Record<string,string>){
 let response:Response;try{response=await fetch((path.endsWith('/videos')?GRAPH.replace('graph.facebook.com','graph-video.facebook.com'):GRAPH)+'/'+path,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params),signal:AbortSignal.timeout(20000),cache:'no-store'});}catch{throw new MetaPublishingError('Meta did not confirm the request.');}
 let body:{id?:string;error?:{code?:number;error_subcode?:number}};try{body=await response.json();}catch{throw new MetaPublishingError('Meta returned an unreadable response.');}
 if(!response.ok||body.error)throw new MetaPublishingError('Meta rejected this request'+(body.error?.code?' (code '+body.error.code+')':'')+'. Check connection, media format and account restrictions.',response.status>=400&&response.status<500);
 if(!body.id||!/^\d+(?:_\d+)?$/.test(body.id))throw new MetaPublishingError('Meta did not return a post or media ID.');
 return String(body.id);
}
