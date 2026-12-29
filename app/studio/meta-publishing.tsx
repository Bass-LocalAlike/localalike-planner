'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {RefreshCw,Send} from 'lucide-react';
import type {PublishingAccount,PublishingJob,PublishingStatus} from '@/lib/studio/publishing/model';
import './meta-publishing.css';
import PostSchedule,{type Selection} from './post-schedule';
import {scheduleStatus} from './schedule-status';
import DestinationVersions,{type DestinationDraft} from './destination-versions';
import {directDestination,type Destination} from '@/lib/studio/destinations';
type PublicJob=Omit<PublishingJob,'lease'|'leaseUntil'>;
type Overview={canSchedule?:boolean;canCancel?:boolean;finalApprovals?:Record<string,{by:string;at:string}>;schedulingAvailable:boolean;jobs:PublicJob[];accounts:PublishingAccount[];canPublish:boolean;canConnect:boolean};
async function json<T>(response:Response){const body=await response.json() as T&{error?:string};if(!response.ok)throw Error(body.error||'Publishing could not continue. Refresh before retrying.');return body;}
export default function MetaPublishing({projectOnly=false,content,publishDate,contentDirty,onBusyChange,onPermission,onSchedule,draft,canEdit,originalBrief='',postLinkFields,active=true}:{projectOnly?:boolean;onPermission?:(allowed:boolean)=>void;onSchedule?:(dates:{id:string;at:number;status:string;approved?:number}[])=>void;active?:boolean;originalBrief?:string;postLinkFields?:React.ComponentProps<typeof DestinationVersions>['postLinkFields'];content:string;publishDate:string;contentDirty:boolean;onBusyChange:(busy:boolean)=>void;draft:DestinationDraft;canEdit:boolean}){
 const [audit,setAudit]=useState<string[]>([]);
 const [data,setData]=useState<Overview|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[confirm,setConfirm]=useState(''),[verifyUrls,setVerifyUrls]=useState<Record<string,string>>({});
 const [footer,setFooter]=useState<Element|null>(null);
 const anchor=useRef<HTMLElement>(null);
 const [chosen,setChosen]=useState<string[]>([]);
 useEffect(()=>{setFooter(anchor.current?.closest('.studio-content-editor')?.querySelector('.content-footer-secondary')??null);if(!active)setConfirm('');},[active]);
 useEffect(()=>{
  if(!data)return;
  onSchedule?.(data.jobs.filter(j=>j.status!=='cancelled'&&j.payload.destinationId&&j.payload.scheduledAt).map(j=>({id:j.payload.destinationId!,at:j.payload.scheduledAt!,status:j.status,approved:j.payload.approvedBy?1:0})));
 },[data,onSchedule]);
 const versionDirty=draft.dirty;
 const canPublish=canEdit&&!!data?.canPublish;
 useEffect(()=>onPermission?.(canEdit&&!!data?.canSchedule),[canEdit,data?.canSchedule,onPermission]);
 const creativeRevision=draft.snapshot?.creative.revision;
 const locked=useRef(false),stop=useRef(false),mounted=useRef(true);
 const reload=useCallback(async(signal?:AbortSignal)=>{const next=await json<Overview>(await fetch('/api/studio/publishing?content='+encodeURIComponent(content),{cache:'no-store',signal}));setData(next);return next;},[content]);
 useEffect(()=>{
  if(!active||!data?.accounts.some(account=>account.issue?.startsWith('Meta temporarily')))return;
  const abort=new AbortController();
  const refresh=()=>{if(!document.hidden&&!locked.current)void reload(abort.signal).catch(()=>{});};
  const timer=setInterval(refresh,305000);
  return()=>{clearInterval(timer);abort.abort();};
 },[active,data,reload]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop.current=true;};},[]);
 useEffect(()=>{if(!active||!content)return;const abort=new AbortController();void reload(abort.signal).catch(reason=>{if(!abort.signal.aborted)setError(reason instanceof Error?reason.message:'Could not load publishing.');});return()=>abort.abort();},[reload,active,draft.snapshot?.revision]);
 useEffect(()=>{onBusyChange(!!busy);},[busy,onBusyChange]);
 useEffect(()=>()=>{onBusyChange(false);},[onBusyChange]);
 // Check around delivery and on return to the editor, without polling idle drafts.
 useEffect(()=>{
  if(!active||busy||!data)return;
  const due=data.jobs.filter(j=>j.payload.scheduledAt&&['ready','preparing','processing','publishing','checking'].includes(j.status));
  if(!due.length)return;
  const abort=new AbortController();
  const refresh=()=>{if(!document.hidden&&!locked.current)void reload(abort.signal).catch(()=>{});};
  const delays=due.map(j=>j.payload.scheduledAt!-Date.now()).filter(ms=>ms>-300000&&ms<86400000);
  const timer=delays.length?setTimeout(refresh,Math.max(30000,Math.min(...delays)+15000)):undefined;
  document.addEventListener('visibilitychange',refresh);
  return()=>{clearTimeout(timer);abort.abort();document.removeEventListener('visibilitychange',refresh);};
 },[active,busy,data,reload]);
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
    setData(before=>before?{...before,jobs:result.jobs!}:before);window.dispatchEvent(new Event('la-work-change'));
   }catch(e){errors.push(destination.channel+' · '+destination.account+' — '+(e instanceof Error?e.message:'Refresh to check.'));}
  }
  if(errors.length){await reload().catch(()=>{});throw Error(errors.join(' '));}
 });
 const advanceOne=async(job:PublicJob,retry=false)=>{
  let current=job;
  for(let step=0;step<100&&!stop.current&&mounted.current;step++){
   const result=await request(step===0&&retry?'retry':'advance',{id:job.id});if(!result.job)throw Error('Refresh to check the saved publishing receipt.');current=result.job;updateJob(current);
   if(['published','failed','uncertain','cancelled'].includes(current.status))return;
   await new Promise(resolve=>setTimeout(resolve,1000));
  }
  if(!stop.current)throw Error('Publishing is paused. Use Continue publishing to resume the saved step.');
 };
 const publish=(jobs:PublicJob[],retry=false)=>void run('Publishing…',async()=>{
  stop.current=false;setConfirm('');
  for(const item of jobs){
   if(stop.current||!mounted.current)break;
   setBusy('Publishing to '+item.payload.platform+' · '+item.payload.account+'…');
   await advanceOne(item,retry);
  }
 });
 const jobAction=(job:PublicJob,action:string)=>void run(action==='saveLink'?'Saving live link…':'Updating publishing receipt…',async()=>{const result=await request(action,{id:job.id,...(action==='reconcile'?{url:verifyUrls[job.id]||''}:{})});if(result.job)updateJob(result.job);});
 const modeBlocked=(version:Destination)=>!!data?.jobs.some(job=>
  job.payload.platform===version.channel.toLowerCase()&&
  (job.payload.destinationId===version.id||job.payload.pageId===version.pageId)&&
  (['preparing','processing','publishing','checking','uncertain','published','failed'].includes(job.status)||job.status==='ready'&&(!canPublish||job.payload.destinationId!==version.id)));
 const protectedJob=(v:Destination)=>modeBlocked(v)||!!data?.jobs.some(j=>j.status==='ready'&&j.payload.destinationId===v.id);
 const matches=(v:Destination,j:PublicJob)=>directDestination(v)&&j.payload.platform===v.channel.toLowerCase()&&j.payload.pageId===v.pageId;
 const jobControls=(job:PublicJob,blocked:boolean)=>(canPublish||data?.canCancel)&&<div className="meta-publishing-job-actions">
    {job.checkpoint.error&&<p role="alert">{job.checkpoint.error}</p>}
    {job.checkpoint.permalink&&<a href={job.checkpoint.permalink} target="_blank" rel="noopener noreferrer">Open live post</a>}
    {data?.canCancel&&['ready','preparing','processing','failed'].includes(job.status)&&<Button type="button" variant="outline" disabled={!!busy} onClick={()=>setConfirm(job.id)}>{job.status==='ready'&&job.payload.scheduledAt?'Cancel schedule':'Cancel draft'}</Button>}
    {['publishing','checking','uncertain'].includes(job.status)&&<small>Verify the live post before changing accounts.</small>}
    {canPublish&&<>
    {['preparing','processing','publishing','checking'].includes(job.status)&&<Button type="button" disabled={blocked} onClick={()=>publish([job])}>{job.status==='checking'?'Verify live post':'Continue publishing'}</Button>}
    {job.status==='failed'&&<Button type="button" variant="outline" disabled={blocked} onClick={()=>publish([job],true)}>Retry publishing</Button>}
    {job.status==='published'&&!job.checkpoint.linkSaved&&<Button type="button" variant="outline" disabled={!!busy||!!job.checkpoint.linkSaved} onClick={()=>jobAction(job,'saveLink')}>Retry saving progress</Button>}
    {['uncertain','checking'].includes(job.status)&&<div className="meta-publishing-reconcile"><label>Existing live post link<input type="url" value={verifyUrls[job.id]||''} aria-label={'Verify live link for '+job.payload.account} onChange={event=>setVerifyUrls(before=>({...before,[job.id]:event.target.value}))}/></label><Button type="button" variant="outline" disabled={!!busy||!verifyUrls[job.id]} onClick={()=>jobAction(job,'reconcile')}>Verify existing post</Button></div>}
   </>} </div>;
 const destinationActions=(version:Destination,dirty:boolean)=>{
  if(!directDestination(version))return null;
  const platform=version.channel.toLowerCase() as 'facebook'|'instagram';
  const account=data?.accounts.find(item=>item.pageId===version.pageId);
  const job=data?.jobs.find(item=>item.payload.pageId===version.pageId&&item.payload.platform===platform&&item.status!=='cancelled');
  const disabled=!!busy||contentDirty||dirty||!canPublish||!account?.[platform]||version.approvedRevision!==creativeRevision;
  if(job)return jobControls(job,disabled||draft.assetBusy||draft.busy);
  if(version.approvedRevision!==creativeRevision||creativeRevision===undefined)return null;
  return <Button type="button" variant="outline" disabled={disabled} onClick={()=>prepare(version)}>Review to publish now</Button>;
 };
 const ready=data?.jobs.filter(j=>j.status==='ready'&&!j.payload.scheduledAt&&draft.versions.some(v=>matches(v,j)&&
  (!j.payload.destinationId||j.payload.destinationId===v.id)&&creativeRevision!==undefined&&v.approvedRevision===creativeRevision&&
  data.accounts.some(a=>a.pageId===v.pageId&&a[j.payload.platform])))??[];
 const selected=ready.filter(j=>chosen.includes(j.id));
 const release=data?.jobs.find(j=>j.id===confirm&&['ready','preparing','processing','failed'].includes(j.status));
 const blocked=!!busy||contentDirty||versionDirty||draft.assetBusy||draft.busy||!canPublish;
 const destinations=draft.snapshot?.versions??[];
 const posted=destinations.filter(v=>directDestination(v)?data?.jobs.some(j=>matches(v,j)&&j.payload.destinationId===v.id&&j.status==='published'&&j.checkpoint.permalink):v.liveUrl&&v.manualPosted).length;
 const trigger=active&&<>{data&&destinations.length>0&&<span className="delivery-count" role="status"><progress value={posted} max={destinations.length}/>{posted}/{destinations.length} Published</span>}{active&&canPublish&&ready.length>0&&<Button type="button" disabled={blocked} onClick={()=>{setChosen([]);setConfirm('publish');}}><Send size={16}/>Publish now</Button>}</>;
 return <>
  {footer?createPortal(trigger,footer):trigger}
  {active&&<Dialog open={confirm==='publish'||!!release} onOpenChange={open=>{if(!open)setConfirm('');}}>
   <DialogContent><DialogHeader><DialogTitle>{release?'Cancel this publishing job?':'Publish now'}</DialogTitle>
    <DialogDescription>{release?'This cancels the saved publishing job for '+release.payload.platform+' · '+release.payload.account+' only. Your content stays saved.':'Choose approved posts to publish immediately.'}</DialogDescription>
   </DialogHeader>
   {release?<Button type="button" disabled={!!busy||!data?.canCancel} onClick={()=>{setConfirm('');jobAction(release,'cancel');}}>Cancel {release.payload.scheduledAt?'schedule':'draft'}</Button>:<>
    {ready.map(j=><label key={j.id}><input type="checkbox" checked={chosen.includes(j.id)} onChange={e=>setChosen(e.target.checked?[...chosen,j.id]:chosen.filter(id=>id!==j.id))}/> {j.payload.platform} · {j.payload.account} · {scheduleStatus(j.status,j.payload.scheduledAt)}</label>)}
    <Button type="button" disabled={blocked||!selected.length} onClick={()=>publish(selected)}>Confirm publish now ({selected.length})</Button>
   </>}
   <Button type="button" variant="ghost" onClick={()=>setConfirm('')}>Back</Button></DialogContent>
  </Dialog>}
  {error&&<p className="meta-publishing-error" role="alert">{error}</p>}
  {active&&<DestinationVersions projectOnly={projectOnly} content={content} schedule={item=>data&&<PostSchedule current={item.id} key={item.id} approved={data.finalApprovals} versions={draft.versions} jobs={data.jobs} accounts={data.accounts}
   available={data.schedulingAvailable} canPublish={canEdit&&!!data.canSchedule} date={publishDate} revision={creativeRevision}
   dirty={contentDirty||versionDirty} busy={!!busy||draft.assetBusy||draft.busy} save={schedule}/>} connections={!projectOnly&&data&&<details><summary className="site-native-chevron">Manage accounts</summary><div className="destination-actions">
   {data.canConnect&&<a className="meta-publishing-connect" href="/api/meta/connect?mode=publishing" target="_blank" rel="noopener noreferrer">Authorize Meta publishing</a>}
   <Button type="button" variant="ghost" size="sm" disabled={!!busy} onClick={()=>void run('Checking publishing access…',async()=>{await reload();})}><RefreshCw size={16}/>Refresh accounts</Button>
  </div>
  {data.accounts.map(a=><p key={a.pageId}>{a.name} · Facebook {a.facebook?'available':'unavailable'}{a.instagramId?' · Instagram '+(a.instagram?'available':'unavailable'):''}{a.issue?' · '+a.issue:''}</p>)}
  {data.canConnect&&data.canPublish&&draft.current?.pageId&&<Button type="button" variant="outline" disabled={!!busy} onClick={()=>void run('Checking recent posts…',async()=>{
   setAudit([]);
   const report=await json<{rows:string[]}>(await fetch('/api/studio/publishing?'+new URLSearchParams({content,auditPage:draft.current!.pageId!}),{cache:'no-store'}));
   setAudit(report.rows);
  })}>Check publishing history · Owner</Button>}
  {audit.length>0&&<div style={{maxHeight:300,overflow:'auto',overflowWrap:'anywhere'}}>{audit.map((row,i)=><p key={i}>{row}</p>)}</div>}
  <p>Automatic scheduler {data.schedulingAvailable?'enabled':'unavailable'}</p>
  </details>} accounts={data?.accounts} originalBrief={originalBrief} postLinkFields={postLinkFields} draft={draft} canEdit={canEdit} actions={destinationActions} modeBlocked={protectedJob} routingBlocked={modeBlocked}/>}
 <section ref={anchor} className="meta-publishing" aria-label="Direct Facebook and Instagram publishing" aria-busy={!!busy}>

  <p className="meta-publishing-progress" role="status">{busy}</p>{busy&&<Button type="button" size="sm" variant="ghost" onClick={()=>{stop.current=true;}}>Pause after this step</Button>}
  {!data&&!error&&<p>Checking connected accounts…</p>}
  {contentDirty&&<p className="meta-publishing-note">Save your content changes before preparing a publishing review.</p>}

 </section></>;
}
