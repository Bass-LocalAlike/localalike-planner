'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {RefreshCw,Send} from 'lucide-react';
import {creativeApproved,currentVersion,type CreativeState} from '@/lib/studio/creative-model';
import type {PublishingAccount,PublishingDraft,PublishingJob,PublishingStatus} from '@/lib/studio/publishing/model';
import './meta-publishing.css';
type PublicJob=Omit<PublishingJob,'lease'|'leaseUntil'>;
type Overview={jobs:PublicJob[];accounts:PublishingAccount[];canPublish:boolean;canConnect:boolean;creative:{revision:number;state:CreativeState};sourceCaption:string};
type Draft=PublishingDraft&{selected:boolean};
const labels:Record<PublishingStatus,string>={ready:'Ready · not posted',preparing:'Preparing images',processing:'Meta is processing images',publishing:'Publishing',checking:'Verifying live post',published:'Published',failed:'Failed · review before retrying',uncertain:'Needs live-link verification',cancelled:'Cancelled'};
const thumb=(content:string,key:string)=>'/api/studio/assets/file?content='+encodeURIComponent(content)+'&key='+encodeURIComponent(key);
async function json<T>(response:Response){const body=await response.json() as T&{error?:string};if(!response.ok)throw Error(body.error||'Publishing could not continue. Refresh before retrying.');return body;}
export default function MetaPublishing({content,contentDirty,onBusyChange,onDirtyChange,active=true}:{active?:boolean;content:string;contentDirty:boolean;onBusyChange:(busy:boolean)=>void;onDirtyChange?:(dirty:boolean)=>void}){
 const [data,setData]=useState<Overview|null>(null),[drafts,setDrafts]=useState<Record<string,Draft>>({}),[error,setError]=useState(''),[busy,setBusy]=useState(''),[confirm,setConfirm]=useState(''),[verifyUrls,setVerifyUrls]=useState<Record<string,string>>({});
 const locked=useRef(false),stop=useRef(false),mounted=useRef(true);
 const reload=useCallback(async(signal?:AbortSignal)=>{const next=await json<Overview>(await fetch('/api/studio/publishing?content='+encodeURIComponent(content),{cache:'no-store',signal}));setData(next);return next;},[content]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop.current=true;};},[]);
 useEffect(()=>{if(!active)return;const abort=new AbortController();void reload(abort.signal).catch(reason=>{if(!abort.signal.aborted)setError(reason instanceof Error?reason.message:'Could not load publishing.');});return()=>abort.abort();},[reload,active]);
 useEffect(()=>{onBusyChange(!!busy);},[busy,onBusyChange]);
 useEffect(()=>()=>{onBusyChange(false);onDirtyChange?.(false);},[onBusyChange,onDirtyChange]);
 const updateJob=(job:PublicJob)=>setData(before=>before?{...before,jobs:before.jobs.map(old=>old.id===job.id?job:old)}:before);
 const request=async(action:string,extra:Record<string,unknown>)=>json<{job?:PublicJob;jobs?:PublicJob[]}>(await fetch('/api/studio/publishing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content,action,...extra})}));
 const run=async(label:string,operation:()=>Promise<void>)=>{if(locked.current)return;locked.current=true;setBusy(label);setError('');try{await operation();}catch(reason){if(mounted.current)setError(reason instanceof Error?reason.message:'Could not continue. Refresh to inspect the saved receipt.');}finally{locked.current=false;if(mounted.current)setBusy('');}};
 const setDraft=(key:string,account:PublishingAccount,platform:'facebook'|'instagram',change:Partial<Draft>)=>{onDirtyChange?.(true);setDrafts(before=>({...before,[key]:{...(before[key]??{pageId:account.pageId,platform,caption:data?.sourceCaption||'',assets:data?.creative.state.assets.map(a=>a.id)||[],selected:false}),...change}}));};
 const prepare=()=>void run('Saving publishing review…',async()=>{if(!data)return;const chosen=Object.values(drafts).filter(d=>d.selected);const result=await request('prepare',{revision:data.creative.revision,drafts:chosen});setData({...data,jobs:result.jobs||[]});setDrafts({});onDirtyChange?.(false);});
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
 const selected=Object.values(drafts).filter(d=>d.selected),state=data?.creative.state;
 return <section className="meta-publishing" aria-label="Direct Facebook and Instagram publishing" aria-busy={!!busy}>
  <header><div><h3>Publish to Facebook / Instagram</h3><p>Review each destination before sending.</p></div><Button type="button" variant="ghost" size="sm" aria-label="Refresh publishing access" disabled={!!busy} onClick={()=>void run('Checking publishing access…',async()=>{await reload();})}><RefreshCw size={16}/></Button></header>
  <p className="meta-publishing-progress" role="status">{busy}</p>{busy&&<Button type="button" size="sm" variant="ghost" onClick={()=>{stop.current=true;}}>Pause after this step</Button>}
  {error&&<p className="meta-publishing-error" role="alert">{error}</p>}
  {!data&&!error&&<p>Checking connected accounts…</p>}
  {contentDirty&&<p className="meta-publishing-note">Save your content changes before preparing a publishing review.</p>}
  {data&&!data.canPublish&&<p className="meta-publishing-note">Publishing requires a marketing head or administrator with Post Today edit access.</p>}
  {state&&!creativeApproved(state)&&<p className="meta-publishing-note">Upload and approve the current graphics in Creative first.</p>}
  {data&&!data.accounts.length&&<p className="meta-publishing-note">No selected Meta accounts are connected. Connect them in Connections.</p>}
  {data?.canConnect&&<a className="meta-publishing-connect" href="/api/meta/connect?mode=publishing" target="_blank" rel="noopener noreferrer">Authorize Meta publishing</a>}
  {data&&<div className="meta-publishing-accounts">{data.accounts.map(account=><section key={account.pageId} className="meta-publishing-account"><h4>{account.name}</h4>{account.issue&&<p className="meta-publishing-note">{account.issue}</p>}{(['facebook','instagram'] as const).filter(platform=>platform==='facebook'||account.instagramId).map(platform=>{
   const key=account.pageId+':'+platform,draft=drafts[key],exists=data.jobs.some(j=>j.payload.pageId===account.pageId&&j.payload.platform===platform&&j.status!=='cancelled'),ready=account[platform];
   return <div key={key} className="meta-publishing-destination"><label className="meta-publishing-toggle"><input type="checkbox" checked={!!draft?.selected} disabled={!!busy||!data.canPublish||!ready||exists} onChange={event=>setDraft(key,account,platform,{selected:event.target.checked})}/>{platform==='facebook'?'Facebook':'Instagram · @'+account.instagramName}{exists?' · Draft or receipt exists':!ready?' · Needs authorization':''}</label>
    {draft?.selected&&<div className="meta-publishing-draft"><label>Caption for {platform}<textarea aria-label={account.name+' '+platform+' caption'} value={draft.caption} disabled={!!busy} maxLength={platform==='instagram'?2200:5000} onChange={event=>setDraft(key,account,platform,{caption:event.target.value})}/></label><div className="meta-publishing-image-choices" role="group" aria-label={account.name+' '+platform+' images'}>{state?.assets.map((asset,index)=>{const version=currentVersion(asset);return <label key={asset.id}><img loading="lazy" src={thumb(content,version.thumbnail)} alt={version.name}/><span><input type="checkbox" checked={draft.assets.includes(asset.id)} disabled={!!busy} onChange={event=>setDraft(key,account,platform,{assets:state.assets.map(a=>a.id).filter(id=>id===asset.id?event.target.checked:draft.assets.includes(id))})}/>{index+1}</span></label>;})}</div></div>}
   </div>;
  })}</section>)}</div>}
  {selected.length>0&&<div className="meta-publishing-review-action"><p>Images keep their order. Transparent areas publish on white. Review locks this image set until the draft is cancelled or finished.</p><Button type="button" disabled={!!busy||contentDirty||!data?.canPublish||!state||!creativeApproved(state)} onClick={prepare}>Review {selected.length} destination{selected.length===1?'':'s'}</Button></div>}
  {!!data?.jobs.length&&<div className="meta-publishing-jobs">{data.jobs.map(job=><article key={job.id} className={'meta-publishing-job is-'+job.status}><header><div><h4>{job.payload.platform==='facebook'?'Facebook':'Instagram'} · {job.payload.account}</h4><p>{labels[job.status]}</p></div></header>
   <div className="meta-publishing-receipt-images">{job.payload.graphics.map((g,index)=><a key={g.id} href={'/api/studio/publishing/media?job='+job.id+'&index='+index} target="_blank" rel="noopener noreferrer" aria-label={'Preview publishing image '+(index+1)}><img loading="lazy" src={thumb(content,g.thumbnail)} alt={g.name}/><span>{index+1}</span></a>)}</div>
   <details><summary className="site-native-chevron">Approved caption</summary><p className="meta-publishing-caption">{job.payload.caption}</p><small>Reviewed by {job.payload.approvedBy}</small></details>
   {job.checkpoint.error&&<p className="meta-publishing-error">{job.checkpoint.error}</p>}
   {job.checkpoint.permalink&&<a className="meta-publishing-live" href={job.checkpoint.permalink} target="_blank" rel="noopener noreferrer">Open live post</a>}
   {data.canPublish&&<div className="meta-publishing-job-actions">
    {job.status==='ready'&&(confirm===job.id?<div className="meta-publishing-confirm"><p>Publish {job.payload.graphics.length} image{job.payload.graphics.length===1?'':'s'} to {job.payload.account} now?</p><Button type="button" disabled={!!busy||contentDirty} onClick={()=>advance(job)}>Confirm publish</Button><Button type="button" variant="ghost" disabled={!!busy} onClick={()=>setConfirm('')}>Back</Button></div>:<Button type="button" disabled={!!busy||contentDirty} onClick={()=>setConfirm(job.id)}><Send size={16}/>Publish now</Button>)}
    {['preparing','processing','publishing','checking'].includes(job.status)&&<Button type="button" disabled={!!busy||contentDirty} onClick={()=>advance(job)}>{job.status==='checking'?'Verify live post':'Continue publishing'}</Button>}
    {job.status==='failed'&&<Button type="button" variant="outline" disabled={!!busy||contentDirty} onClick={()=>advance(job,true)}>Retry publishing</Button>}
    {['ready','preparing','processing','failed'].includes(job.status)&&<Button type="button" variant="ghost" disabled={!!busy} onClick={()=>jobAction(job,'cancel')}>Cancel draft</Button>}
    {job.status==='published'&&<Button type="button" variant="outline" disabled={!!busy||!!job.checkpoint.linkSaved} onClick={()=>jobAction(job,'saveLink')}>{job.checkpoint.linkSaved?'Live link saved':'Save live link to content'}</Button>}
    {['uncertain','checking'].includes(job.status)&&<div className="meta-publishing-reconcile"><label>Existing live post link<input type="url" value={verifyUrls[job.id]||''} aria-label={'Verify live link for '+job.payload.account} onChange={event=>setVerifyUrls(before=>({...before,[job.id]:event.target.value}))}/></label><Button type="button" variant="outline" disabled={!!busy||!verifyUrls[job.id]} onClick={()=>jobAction(job,'reconcile')}>Verify existing post</Button></div>}
   </div>}
  </article>)}</div>}
  <p className="meta-publishing-note">Feed photos and carousels only. Other platforms stay manual. This does not mark the whole content Posted or delete files.</p>
 </section>;
}
