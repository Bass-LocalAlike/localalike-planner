import 'server-only';
import {env} from 'cloudflare:workers';
import {graph} from '@/lib/meta/connections';
import {getRole} from '@/lib/access';
import {publishingPage} from './meta';
import {publishingAccess} from './service';
import {CreativeError} from '../creative-access';
import {creativeApproved,type CreativeState} from '../creative-model';
import type {Destination} from '../destinations';
import {entries,value,type Dataset} from '../model';
import {callStudio} from '../server';
import {contentReadiness} from '../workflow';

type History={id:string;caption?:string;message?:string;permalink?:string;permalink_url?:string;scheduled_publish_time?:number};
const normalize=(text?:string)=>text?.normalize('NFC').trim().replace(/\s+/g,' ');
async function history(pageId:string,kind:'facebook'|'instagram'|'scheduled'){
 try{
  const ig=kind==='instagram',scheduled=kind==='scheduled';
  const page=await publishingPage(pageId,ig?'instagram':'facebook',false);
  const target=ig?page.instagram_business_account?.id:page.id;
  if(!target)return null;
  const response=await graph(target+(ig?'/media':scheduled?'/scheduled_posts':'/published_posts'),page.access_token!,{
   fields:ig?'id,caption,permalink':scheduled?'id,message,scheduled_publish_time':'id,message,permalink_url',limit:'100'
  });
  return Array.isArray(response.data)?response.data as History[]:null;
 }catch{return null;}
}

// Read-only, owner-initiated check. Never infer publication from a matching caption.
export async function publishingAudit(content:string,pageId:string){
 const {user}=await publishingAccess(content,true);
 if(await getRole(user.email)!=='owner'||!/^\d+$/.test(pageId))throw new CreativeError('Owner access required.',403);
 const [data,fb,ig,scheduled]=await Promise.all([
  callStudio({action:'v4.studio',sheets:['Planner','Tracker'],currentUserEmail:user.email}) as unknown as Promise<Dataset>,
  history(pageId,'facebook'),history(pageId,'instagram'),history(pageId,'scheduled')
 ]);
 const table=data.tables.Planner!;
 const records=entries(data).filter(e=>e.source==='Planner');
 const result=await env.DB!.prepare('SELECT d.content_id,d.versions,c.revision,c.state_json FROM studio_destinations d LEFT JOIN studio_creative c USING(content_id)').all<{content_id:string;versions:string;revision:number;state_json:string|null}>();
 const jobs=await env.DB!.prepare("SELECT content_id,platform,status,json_extract(checkpoint_json,'$.permalink') link FROM studio_publishing WHERE page_id=? AND status!='cancelled'").bind(pageId).all<{content_id:string;platform:string;status:string;link:string|null}>();
 const rows:string[]=[];
 for(const e of records){
  const row=result.results.find(r=>r.content_id===e.record.id);
  const versions:Destination[]=row?JSON.parse(row.versions):[];
  const creative:CreativeState|null=row?.state_json?JSON.parse(row.state_json):null;
  const ready=contentReadiness(data,e);
  const backup=value(table,e.record,'Final URL');
  const title=e.record.id+' — '+e.title;
  const details=versions.filter(v=>v.pageId===pageId).map(v=>{
   const isIg=v.channel==='Instagram',posts=isIg?ig:fb;
   const receipt=jobs.results.find(j=>j.content_id===e.record.id&&j.platform===v.channel.toLowerCase());
   const match=(p:History)=>!!v.caption.trim()&&normalize(p.caption||p.message)===normalize(v.caption);
   const live=posts?.find(p=>match(p)||!!receipt?.link&&receipt.link===(p.permalink||p.permalink_url));
   const queued=!isIg&&scheduled?.find(match);
   const media=v.assets.length&&creative&&v.assets.every(id=>creative.assets.some(a=>a.id===id));
   return [v.channel,receipt?.status,live?'History '+(live.permalink||live.permalink_url||live.id):posts?'No recent match':'History unavailable',queued?'Meta scheduled '+queued.id:'',v.manualPosted||v.liveUrl||value(table,e.record,isIg?'IG Post':'FB Post')?'Link on file':'',
    !v.caption.trim()?'No caption':/[\u0e00-\u0e7f]/.test(v.caption)?'Thai text':'No Thai text',
    media?v.assets.length+' files':'Missing media',creative&&creativeApproved(creative)?'Media approved':'Media pending',
    row?.revision&&v.approvedRevision===row.revision?'Version approved':'Version pending'].filter(Boolean).join(' · ');
  });
  if(details.length)rows.push([title,e.status,ready.completed+'/'+ready.total+' production tasks',...details,backup&&/^https:\/\/drive\.google\.com\//.test(backup)?backup:''].filter(Boolean).join(' | '));
 }
 return ['Recent history (up to 100 per account) · Facebook '+(fb?.length??'unavailable')+' · Instagram '+(ig?.length??'unavailable')+' · Meta scheduled '+(scheduled?.length??'unavailable'),...rows];
}
