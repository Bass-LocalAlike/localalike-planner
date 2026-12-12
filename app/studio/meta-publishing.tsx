'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {RefreshCw,Send} from 'lucide-react';
import {creativeApproved,type CreativeState} from '@/lib/studio/creative-model';
import type {PublishingAccount,PublishingJob,PublishingStatus} from '@/lib/studio/publishing/model';
import './meta-publishing.css';
import DestinationVersions from './destination-versions';
import {directDestination,type Destination} from '@/lib/studio/destinations';
type PublicJob=Omit<PublishingJob,'lease'|'leaseUntil'>;
type Overview={schedulingAvailable:boolean;jobs:PublicJob[];accounts:PublishingAccount[];canPublish:boolean;canConnect:boolean;creative:{revision:number;state:CreativeState};sourceCaption:string};
const labels:Record<PublishingStatus,string>={ready:'Ready · not posted',preparing:'Preparing images',processing:'Meta is processing images',publishing:'Publishing',checking:'Verifying live post',published:'Published',failed:'Failed · review before retrying',uncertain:'Needs live-link verification',cancelled:'Cancelled'};
const thumb=(content:string,key:string)=>'/api/studio/assets/file?content='+encodeURIComponent(content)+'&key='+encodeURIComponent(key);
async function json<T>(response:Response){const body=await response.json() as T&{error?:string};if(!response.ok)throw Error(body.error||'Publishing could not continue. Refresh before retrying.');return body;}
export default function MetaPublishing({content,publishDate,contentDirty,onBusyChange,onDirtyChange,onVersions,active=true}:{active?:boolean;content:string;publishDate:string;contentDirty:boolean;onBusyChange:(busy:boolean)=>void;onDirtyChange?:(dirty:boolean)=>void;onVersions?:(versions:Destination[])=>void}){
 const [data,setData]=useState<Overview|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[confirm,setConfirm]=useState(''),[verifyUrls,setVerifyUrls]=useState<Record<string,string>>({});
 const [versionDirty,setVersionDirty]=useState(false);
 const trackVersionDirty=useCallback((dirty:boolean)=>{setVersionDirty(dirty);onDirtyChange?.(dirty);},[onDirtyChange]);
 const locked=useRef(false),stop=useRef(false),mounted=useRef(true);
 const reload=useCallback(async(signal?:AbortSignal)=>{const next=await json<Overview>(await fetch('/api/studio/publishing?content='+encodeURIComponent(content),{cache:'no-store',signal}));setData(next);return next;},[content]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop.current=true;};},[]);
 useEffect(()=>{if(!active)return;const abort=new AbortController();void reload(abort.signal).catch(reason=>{if(!abort.signal.aborted)setError(reason instanceof Error?reason.message:'Could not load publishing.');});return()=>abort.abort();},[reload,active]);
 useEffect(()=>{onBusyChange(!!busy);},[busy,onBusyChange]);
 useEffect(()=>()=>{onBusyChange(false);onDirtyChange?.(false);},[onBusyChange,onDirtyChange]);
 const updateJob=(job:PublicJob)=>setData(before=>before?{...before,jobs:before.jobs.map(old=>old.id===job.id?job:old)}:before);
 const request=async(action:string,extra:Record<string,unknown>)=>json<{job?:PublicJob;jobs?:PublicJob[]}>(await fetch('/api/studio/publishing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content,action,...extra})}));
 const run=async(label:string,operation:()=>Promise<void>)=>{if(locked.current)return;locked.current=true;setBusy(label);setError('');try{await operation();}catch(reason){if(mounted.current)setError(reason instanceof Error?reason.message:'Could not continue. Refresh to inspect the saved receipt.');}finally{locked.current=false;if(mounted.current)setBusy('');}};
 const prepare=(version:Destination,scheduledAt?:number)=>void run('Saving publishing review…',async()=>{if(!data)return;const chosen=[{pageId:version.pageId,platform:version.channel.toLowerCase(),caption:version.caption,assets:version.assets}];const result=await request('prepare',{revision:data.creative.revision,drafts:chosen,versionId:version.id,scheduledAt});setData({...data,jobs:result.jobs||[]});onDirtyChange?.(false);});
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
 const state=data?.creative.state;
 const modeBlocked=(version:Destination)=>!!data?.jobs.some(job=>
  job.payload.platform===version.channel.toLowerCase()&&
  (job.payload.destinationId===version.id||job.payload.pageId===version.pageId)&&
  ['ready','preparing','processing','publishing','checking','uncertain'].includes(job.status));
 const destinationActions=(version:Destination,dirty:boolean)=>{
  if(!directDestination(version))return null;
  const platform=version.channel.toLowerCase() as 'facebook'|'instagram';
  const account=data?.accounts.find(item=>item.pageId===version.pageId);
  const job=data?.jobs.find(item=>item.payload.pageId===version.pageId&&item.payload.platform===platform&&item.status!=='cancelled');
  const disabled=!!busy||contentDirty||dirty||!data?.canPublish||!account?.[platform]||version.approvedRevision!==data?.creative.revision;
  if(job)return <div className="destination-actions"><a href={'#publishing-job-'+job.id}>View publishing review</a>{job.status==='ready'&&data?.canPublish&&(confirm===job.id?<><Button type="button" disabled={disabled} onClick={()=>advance(job)}>Confirm publish now</Button><Button type="button" variant="ghost" onClick={()=>setConfirm('')}>Back</Button></>:<Button type="button" disabled={disabled} onClick={()=>setConfirm(job.id)}><Send size={16}/>Publish now</Button>)}</div>;
  return <DestinationPublishControls key={version.id} available={!!data?.schedulingAvailable} disabled={disabled} publishDate={publishDate} onReview={scheduledAt=>prepare(version,scheduledAt)}/>;
 };
 return <>
  {active&&<DestinationVersions content={content} accounts={data?.accounts} publishing onSaved={onVersions} onDirtyChange={trackVersionDirty} actions={destinationActions} modeBlocked={modeBlocked}/>}
 <section className="meta-publishing" aria-label="Direct Facebook and Instagram publishing" aria-busy={!!busy}>
  <header><div><h3>Publish to Facebook / Instagram</h3><p>Review each destination before sending.</p></div><Button type="button" variant="ghost" size="sm" aria-label="Refresh publishing access" disabled={!!busy} onClick={()=>void run('Checking publishing access…',async()=>{await reload();})}><RefreshCw size={16}/></Button></header>
  <p className="meta-publishing-progress" role="status">{busy}</p>{busy&&<Button type="button" size="sm" variant="ghost" onClick={()=>{stop.current=true;}}>Pause after this step</Button>}
  {error&&<p className="meta-publishing-error" role="alert">{error}</p>}
  {!data&&!error&&<p>Checking connected accounts…</p>}
  {contentDirty&&<p className="meta-publishing-note">Save your content changes before preparing a publishing review.</p>}
  {data&&!data.canPublish&&<p className="meta-publishing-note">Publishing requires a marketing head or administrator with Post Today edit access.</p>}
  {state&&!creativeApproved(state)&&<p className="meta-publishing-note">Upload and approve the current graphics in Creative first.</p>}
  {data&&!data.accounts.length&&<p className="meta-publishing-note">No selected Meta accounts are connected. Connect them in Connections.</p>}
  {data?.canConnect&&<a className="meta-publishing-connect" href="/api/meta/connect?mode=publishing" target="_blank" rel="noopener noreferrer">Authorize Meta publishing</a>}
  {!!data?.jobs.length&&<div className="meta-publishing-jobs">{data.jobs.map(job=><article key={job.id} id={'publishing-job-'+job.id} className={'meta-publishing-job is-'+job.status}><header><div><h4>{job.payload.platform==='facebook'?'Facebook':'Instagram'} · {job.payload.account}</h4><p>{job.status==='ready'&&job.payload.scheduledAt?'Auto-publish · '+new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'}).format(job.payload.scheduledAt)+' ICT':labels[job.status]}</p></div></header>
   <div className="meta-publishing-receipt-images">{job.payload.graphics.map((g,index)=><a key={g.id} href={'/api/studio/publishing/media?job='+job.id+'&index='+index} target="_blank" rel="noopener noreferrer" aria-label={'Preview publishing image '+(index+1)}><img loading="lazy" src={thumb(content,g.thumbnail)} alt={g.name}/><span>{index+1}</span></a>)}</div>
   <details><summary className="site-native-chevron">Approved caption</summary><p className="meta-publishing-caption">{job.payload.caption}</p><small>Reviewed by {job.payload.approvedBy}</small></details>
   {job.checkpoint.error&&<p className="meta-publishing-error">{job.checkpoint.error}</p>}
   {job.checkpoint.permalink&&<a className="meta-publishing-live" href={job.checkpoint.permalink} target="_blank" rel="noopener noreferrer">Open live post</a>}
   {data.canPublish&&<div className="meta-publishing-job-actions">
    {job.status==='ready'&&(confirm===job.id?<div className="meta-publishing-confirm"><p>Publish {job.payload.graphics.length} image{job.payload.graphics.length===1?'':'s'} to {job.payload.account} now?</p><Button type="button" disabled={!!busy||contentDirty||versionDirty} onClick={()=>advance(job)}>Confirm publish</Button><Button type="button" variant="ghost" disabled={!!busy} onClick={()=>setConfirm('')}>Back</Button></div>:<Button type="button" disabled={!!busy||contentDirty||versionDirty} onClick={()=>setConfirm(job.id)}><Send size={16}/>Publish now</Button>)}
    {['preparing','processing','publishing','checking'].includes(job.status)&&<Button type="button" disabled={!!busy||contentDirty||versionDirty} onClick={()=>advance(job)}>{job.status==='checking'?'Verify live post':'Continue publishing'}</Button>}
    {job.status==='failed'&&<Button type="button" variant="outline" disabled={!!busy||contentDirty||versionDirty} onClick={()=>advance(job,true)}>Retry publishing</Button>}
    {['ready','preparing','processing','failed'].includes(job.status)&&<Button type="button" variant="ghost" disabled={!!busy} onClick={()=>jobAction(job,'cancel')}>Cancel draft</Button>}
    {job.status==='published'&&<Button type="button" variant="outline" disabled={!!busy||!!job.checkpoint.linkSaved} onClick={()=>jobAction(job,'saveLink')}>{job.checkpoint.linkSaved?'Live link saved':'Save live link to content'}</Button>}
    {['uncertain','checking'].includes(job.status)&&<div className="meta-publishing-reconcile"><label>Existing live post link<input type="url" value={verifyUrls[job.id]||''} aria-label={'Verify live link for '+job.payload.account} onChange={event=>setVerifyUrls(before=>({...before,[job.id]:event.target.value}))}/></label><Button type="button" variant="outline" disabled={!!busy||!verifyUrls[job.id]} onClick={()=>jobAction(job,'reconcile')}>Verify existing post</Button></div>}
   </div>}
  </article>)}</div>}
  <p className="meta-publishing-note">Feed photos and carousels only. Other platforms stay manual. This does not mark the whole content Posted or delete files.</p>
 </section></>;
}

function DestinationPublishControls({available,disabled,publishDate,onReview}:{available:boolean;disabled:boolean;publishDate:string;onReview:(scheduledAt?:number)=>void}) {
 const [auto,setAuto]=useState(true);
 const [day,setDay]=useState(publishDate);
 const [clock,setClock]=useState('');
 const time=Date.parse(day+'T'+clock+'+07:00');
 return <div className="destination-publish-controls">
  {available&&<label><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/>Auto-publish</label>}
  {available&&auto&&<div className="destination-actions"><label>Publish date<input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label><label>Time (Bangkok)<input type="time" value={clock} onChange={e=>setClock(e.target.value)}/></label>
   <Button type="button" variant="outline" disabled={disabled||!Number.isFinite(time)||time<=Date.now()} onClick={()=>onReview(time)}>Schedule post</Button>
  </div>}
  {!available&&<p>Auto-publishing is unavailable.</p>}
  <Button type="button" disabled={disabled} onClick={()=>onReview()}>Review to publish now</Button>
 </div>;
}
