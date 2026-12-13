'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {RefreshCw,Send} from 'lucide-react';
import type {PublishingAccount,PublishingJob,PublishingStatus} from '@/lib/studio/publishing/model';
import './meta-publishing.css';
import PostSchedule,{type Selection} from './post-schedule';
import {bangkokTime,scheduleStatus} from './schedule-status';
import DestinationVersions,{type DestinationDraft} from './destination-versions';
import {directDestination,type Destination} from '@/lib/studio/destinations';
type PublicJob=Omit<PublishingJob,'lease'|'leaseUntil'>;
type Overview={schedulingAvailable:boolean;jobs:PublicJob[];accounts:PublishingAccount[];canPublish:boolean;canConnect:boolean};
const labels:Record<PublishingStatus,string>={ready:'Ready · not posted',preparing:'Preparing images',processing:'Meta is processing images',publishing:'Publishing',checking:'Verifying live post',published:'Published',failed:'Failed · review before retrying',uncertain:'Needs live-link verification',cancelled:'Cancelled'};
const thumb=(content:string,key:string)=>'/api/studio/assets/file?content='+encodeURIComponent(content)+'&key='+encodeURIComponent(key);
async function json<T>(response:Response){const body=await response.json() as T&{error?:string};if(!response.ok)throw Error(body.error||'Publishing could not continue. Refresh before retrying.');return body;}
export default function MetaPublishing({content,publishDate,contentDirty,onBusyChange,draft,canEdit,originalBrief='',postLinkFields,active=true}:{active?:boolean;originalBrief?:string;postLinkFields?:React.ComponentProps<typeof DestinationVersions>['postLinkFields'];content:string;publishDate:string;contentDirty:boolean;onBusyChange:(busy:boolean)=>void;draft:DestinationDraft;canEdit:boolean}){
 const [data,setData]=useState<Overview|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[confirm,setConfirm]=useState(''),[verifyUrls,setVerifyUrls]=useState<Record<string,string>>({});
 const versionDirty=draft.dirty;
 const canPublish=canEdit&&!!data?.canPublish;
 const creativeRevision=draft.snapshot?.creative.revision;
 const locked=useRef(false),stop=useRef(false),mounted=useRef(true);
 const reload=useCallback(async(signal?:AbortSignal)=>{const next=await json<Overview>(await fetch('/api/studio/publishing?content='+encodeURIComponent(content),{cache:'no-store',signal}));setData(next);return next;},[content]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop.current=true;};},[]);
 useEffect(()=>{if(!active)return;const abort=new AbortController();void reload(abort.signal).catch(reason=>{if(!abort.signal.aborted)setError(reason instanceof Error?reason.message:'Could not load publishing.');});return()=>abort.abort();},[reload,active]);
 useEffect(()=>{onBusyChange(!!busy);},[busy,onBusyChange]);
 useEffect(()=>()=>{onBusyChange(false);},[onBusyChange]);
 const updateJob=(job:PublicJob)=>setData(before=>before?{...before,jobs:before.jobs.map(old=>old.id===job.id?job:old)}:before);
 const request=async(action:string,extra:Record<string,unknown>)=>json<{job?:PublicJob;jobs?:PublicJob[]}>(await fetch('/api/studio/publishing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content,action,...extra})}));
 const run=async(label:string,operation:()=>Promise<void>)=>{if(locked.current)return;locked.current=true;setBusy(label);setError('');try{await operation();}catch(reason){if(mounted.current)setError(reason instanceof Error?reason.message:'Could not continue. Refresh to inspect the saved receipt.');}finally{locked.current=false;if(mounted.current)setBusy('');}};
 const prepare=(version:Destination,scheduledAt?:number)=>void run('Saving publishing review…',async()=>{if(!data||creativeRevision===undefined)return;const chosen=[{pageId:version.pageId,platform:version.channel.toLowerCase(),caption:version.caption,assets:version.assets}];const result=await request('prepare',{revision:creativeRevision,drafts:chosen,versionId:version.id,scheduledAt});setData({...data,jobs:result.jobs||[]});});
 const schedule=(items:Selection[])=>void run('Saving schedule…',async()=>{
  const errors:string[]=[];
  for(const {destination,time,job} of items){
   try{
    const result=await request('prepare',{revision:creativeRevision,versionId:destination.id,scheduledAt:time,
     replace:job?{id:job.id,revision:job.revision}:undefined});
    if(!result.jobs?.some(j=>j.payload.destinationId===destination.id&&j.status==='ready'&&j.payload.scheduledAt===time))
     throw Error('Schedule unconfirmed. Refresh before retrying.');
    setData(before=>before?{...before,jobs:result.jobs!}:before);
   }catch(e){errors.push(destination.channel+' · '+destination.account+' — '+(e instanceof Error?e.message:'Refresh to check.'));}
  }
  if(errors.length){await reload().catch(()=>{});throw Error(errors.join(' '));}
 });
 const advance=(job:PublicJob,retry=false)=>void run('Publishing to '+job.payload.account+'…',async()=>{
  stop.current=false;setConfirm('');let current=job;
  for(let step=0;step<100&&!stop.current&&mounted.current;step++){
   const result=await request(step===0&&retry?'retry':'advance',{id:job.id});if(!result.job)throw Error('Refresh to check the saved publishing receipt.');current=result.job;updateJob(current);
   if(['published','failed','uncertain','cancelled'].includes(current.status))return;
   await new Promise(resolve=>setTimeout(resolve,1000));
  }
  if(!stop.current)throw Error('Publishing is paused. Use Continue publishing to resume the saved step.');
 });
 const jobAction=(job:PublicJob,action:string)=>void run(action==='saveLink'?'Saving live link…':'Updating publishing receipt…',async()=>{const result=await request(action,{id:job.id,...(action==='reconcile'?{url:verifyUrls[job.id]||''}:{})});if(result.job)updateJob(result.job);});
 const modeBlocked=(version:Destination)=>!!data?.jobs.some(job=>
  job.payload.platform===version.channel.toLowerCase()&&
  (job.payload.destinationId===version.id||job.payload.pageId===version.pageId)&&
  ['ready','preparing','processing','publishing','checking','uncertain'].includes(job.status));
 const destinationActions=(version:Destination,dirty:boolean)=>{
  if(!directDestination(version))return null;
  const platform=version.channel.toLowerCase() as 'facebook'|'instagram';
  const account=data?.accounts.find(item=>item.pageId===version.pageId);
  const job=data?.jobs.find(item=>item.payload.pageId===version.pageId&&item.payload.platform===platform&&item.status!=='cancelled');
  const disabled=!!busy||contentDirty||dirty||!canPublish||!account?.[platform]||version.approvedRevision!==creativeRevision;
  if(job)return <div className="destination-actions"><a href={'#publishing-job-'+job.id}>View publishing review</a>{job.status==='ready'&&canPublish&&(confirm===job.id?<><Button type="button" disabled={disabled} onClick={()=>advance(job)}>Confirm publish now</Button><Button type="button" variant="ghost" onClick={()=>setConfirm('')}>Back</Button></>:<Button type="button" disabled={disabled} onClick={()=>setConfirm(job.id)}><Send size={16}/>Publish now</Button>)}</div>;
  return <Button type="button" variant="outline" disabled={disabled} onClick={()=>prepare(version)}>Review to publish now</Button>;
 };
 return <>
  {active&&data&&<PostSchedule key={content} versions={draft.versions} jobs={data.jobs} accounts={data.accounts}
   available={data.schedulingAvailable} canPublish={canPublish} date={publishDate} revision={creativeRevision}
   dirty={contentDirty||versionDirty} busy={!!busy} save={schedule}/>}
  {error&&<p className="meta-publishing-error" role="alert">{error}</p>}
  {active&&<DestinationVersions content={content} accounts={data?.accounts} originalBrief={originalBrief} postLinkFields={postLinkFields} draft={draft} canEdit={canEdit} actions={destinationActions} modeBlocked={modeBlocked}/>}
 <section className="meta-publishing" aria-label="Direct Facebook and Instagram publishing" aria-busy={!!busy}>
    {!!data?.jobs.length&&<h3>Publishing activity</h3>}
  <p className="meta-publishing-progress" role="status">{busy}</p>{busy&&<Button type="button" size="sm" variant="ghost" onClick={()=>{stop.current=true;}}>Pause after this step</Button>}
  {!data&&!error&&<p>Checking connected accounts…</p>}
  {contentDirty&&<p className="meta-publishing-note">Save your content changes before preparing a publishing review.</p>}
  {data&&!data.accounts.length&&<p className="meta-publishing-note">No selected Meta accounts are connected. Connect them in Connections.</p>}
  {data&&<details><summary className="site-native-chevron">Publishing connections</summary><div className="destination-actions">
   {data.canConnect&&<a className="meta-publishing-connect" href="/api/meta/connect?mode=publishing" target="_blank" rel="noopener noreferrer">Authorize Meta publishing</a>}
   <Button type="button" variant="ghost" size="sm" disabled={!!busy} onClick={()=>void run('Checking publishing access…',async()=>{await reload();})}><RefreshCw size={16}/>Refresh accounts</Button>
  </div></details>}
  {!!data?.jobs.length&&<div className="meta-publishing-jobs">{data.jobs.map(job=><article key={job.id} id={'publishing-job-'+job.id} className={'meta-publishing-job is-'+job.status}><header><div><h4>{job.payload.platform==='facebook'?'Facebook':'Instagram'} · {job.payload.account}</h4><p>{job.status==='ready'?scheduleStatus(job.status,job.payload.scheduledAt):labels[job.status]}</p>
   {job.status!=='ready'&&<small>{job.payload.scheduledAt?'Scheduled '+bangkokTime(job.payload.scheduledAt):'No scheduled time'}{job.checkpoint.publishedAt?' · Confirmed '+bangkokTime(job.checkpoint.publishedAt):''}</small>}</div></header>
   <div className="meta-publishing-receipt-images">{job.payload.graphics.map((g,index)=><a key={g.id} href={'/api/studio/publishing/media?job='+job.id+'&index='+index} target="_blank" rel="noopener noreferrer" aria-label={'Preview publishing media '+(index+1)}>{g.mediaType==='video'?<span>{g.name}</span>:<img loading="lazy" src={thumb(content,g.thumbnail)} alt={g.name}/>}<span>{index+1}</span></a>)}</div>
   <details><summary className="site-native-chevron">Approved caption</summary><p className="meta-publishing-caption">{job.payload.caption}</p><small>Reviewed by {job.payload.approvedBy}</small></details>
   {job.checkpoint.error&&<p className="meta-publishing-error">{job.checkpoint.error}</p>}
   {job.checkpoint.permalink&&<a className="meta-publishing-live" href={job.checkpoint.permalink} target="_blank" rel="noopener noreferrer">Open live post</a>}
   {canPublish&&<div className="meta-publishing-job-actions">
    {job.status==='ready'&&(confirm===job.id?<div className="meta-publishing-confirm"><p>Publish {job.payload.graphics.length} image{job.payload.graphics.length===1?'':'s'} to {job.payload.account} now?</p><Button type="button" disabled={!!busy||contentDirty||versionDirty} onClick={()=>advance(job)}>Confirm publish</Button><Button type="button" variant="ghost" disabled={!!busy} onClick={()=>setConfirm('')}>Back</Button></div>:<Button type="button" disabled={!!busy||contentDirty||versionDirty} onClick={()=>setConfirm(job.id)}><Send size={16}/>Publish now</Button>)}
    {['preparing','processing','publishing','checking'].includes(job.status)&&<Button type="button" disabled={!!busy||contentDirty||versionDirty} onClick={()=>advance(job)}>{job.status==='checking'?'Verify live post':'Continue publishing'}</Button>}
    {job.status==='failed'&&<Button type="button" variant="outline" disabled={!!busy||contentDirty||versionDirty} onClick={()=>advance(job,true)}>Retry publishing</Button>}
    {['ready','preparing','processing','failed'].includes(job.status)&&<Button type="button" variant="ghost" disabled={!!busy} onClick={()=>jobAction(job,'cancel')}>Cancel draft</Button>}
    {job.status==='published'&&<Button type="button" variant="outline" disabled={!!busy||!!job.checkpoint.linkSaved} onClick={()=>jobAction(job,'saveLink')}>{job.checkpoint.linkSaved?'Live link saved':'Save live link to content'}</Button>}
    {['uncertain','checking'].includes(job.status)&&<div className="meta-publishing-reconcile"><label>Existing live post link<input type="url" value={verifyUrls[job.id]||''} aria-label={'Verify live link for '+job.payload.account} onChange={event=>setVerifyUrls(before=>({...before,[job.id]:event.target.value}))}/></label><Button type="button" variant="outline" disabled={!!busy||!verifyUrls[job.id]} onClick={()=>jobAction(job,'reconcile')}>Verify existing post</Button></div>}
   </div>}
  </article>)}</div>}
 </section></>;
}
