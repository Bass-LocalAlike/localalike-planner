'use client';
import {DateInput} from '@/components/ui/date-input';
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Camera,BriefcaseBusiness,SquarePlay,Music2,Globe} from 'lucide-react';
import {ChevronDown} from '@/components/ui/chevron';
import RichBrief from './rich-brief';
import CreativeReview from './creative-review';
import './destination-versions.css';
import {Button} from '@/components/ui/button';
import {autoPublishFormats,autoPublishSettings,canAutoPublish,destinationUrl,directDestination,videoFormat,type Destination} from '@/lib/studio/destinations';
import {creativeApproved,currentVersion,type CreativeState} from '@/lib/studio/creative-model';
import type {PublishingAccount} from '@/lib/studio/publishing/model';

type Snapshot = {rights?:import('@/lib/projects/function-access').Authority;versions:Destination[];revision:number;writable:boolean;canApprove:boolean;creative:{state:CreativeState;revision:number;finalApproval?:{by:string;at:string}|null};finalApprovals?:Record<string,{by:string;at:string}>};
const channels = ['Facebook','Instagram','TikTok','YouTube','LinkedIn','Other'];

export function useDestinationDraft(content:string,enabled:boolean) {
 const [snapshot,setSnapshot]=useState<Snapshot>(),[versions,setVersions]=useState<Destination[]>([]);
 const [selected,setSelected]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const saving=useRef(false);
 const [assetBusy,setAssetBusy]=useState(false);
 const assetWasBusy=useRef(false);
 const endpoint='/api/studio/destinations';
 const current=versions.find(item=>item.id===selected) ?? versions[0];
 const dirty=!!snapshot && JSON.stringify(snapshot.versions)!==JSON.stringify(versions);
 useEffect(()=>{
  if(!enabled||!content)return;
  const abort=new AbortController();
  fetch(endpoint+'?content='+encodeURIComponent(content),{signal:abort.signal}).then(async response=>{
   const body=await response.json() as Snapshot & {error?:string};
   if(!response.ok)throw Error(body.error||'Unable to load or save destinations.');
   setSnapshot(body);setVersions(body.versions);
  }).catch(reason=>{if(!abort.signal.aborted)setError(reason.message);});
  return()=>abort.abort();
 },[content,enabled]);
 useEffect(()=>{
  const justFinished=assetWasBusy.current&&!assetBusy;
  assetWasBusy.current=assetBusy;
  if(!justFinished)return;
  const abort=new AbortController();
  fetch(endpoint+'?content='+encodeURIComponent(content),{signal:abort.signal}).then(async response=>{
   if(!response.ok)return;
   const body:Snapshot=await response.json();
   setSnapshot(prior=>prior?{...prior,creative:body.creative}:prior);
  }).catch(()=>{});
  return()=>abort.abort();
 },[content,assetBusy]);
 async function save(approve?:string,markPosted=false,autoPost=false) {
  if(!snapshot?.writable||saving.current||assetBusy)return false;
  if(markPosted&&(!current?.liveUrl||!destinationUrl(current.liveUrl))){setError('Add the live post link first.');return false;}
  saving.current=true;
  setBusy(true);setError('');
  try {
   if(autoPost&&current.plannedAt&&current.plannedAt<=Date.now())throw Error('Choose a future time or clear the schedule before approving.');
   let creative=snapshot.creative;
   if(autoPost&&approve&&!creativeApproved(creative.state)){
    const media=await fetch('/api/studio/assets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content,action:'approve',revision:creative.revision,destinationId:approve})});
    const next=await media.json() as Snapshot['creative'] & {error?:string};
    if(!media.ok||!next.revision)throw Error(next.error||'Media approval unconfirmed.');
    creative=next;
    setSnapshot({...snapshot,creative});
   }
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content,revision:snapshot.revision,versions,approve,expectedCreativeRevision:approve?creative.revision:undefined,markPosted:markPosted?current?.id:undefined})});
   const body=await response.json() as Snapshot & {error?:string};
   if(!response.ok)throw Error(body.error||'Unable to load or save destinations.');
   setSnapshot(body);setVersions(body.versions);
   window.dispatchEvent(new Event('la-work-change'));
   if(autoPost&&approve&&current.plannedAt){
    const scheduledAt=current.plannedAt;
    if(scheduledAt<=Date.now())throw Error('Saved. Choose a future time before scheduling.');
    const result=await fetch('/api/studio/publishing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'prepare',content,revision:creative.revision,versionId:approve,scheduledAt})});
    const receipt=await result.json() as {error?:string;jobs?:{status:string;payload:{destinationId:string;scheduledAt:number}}[]};
    if(!result.ok||!receipt.jobs?.some((j:{status:string;payload:{destinationId:string;scheduledAt:number}})=>j.status==='ready'&&j.payload.destinationId===approve&&j.payload.scheduledAt===scheduledAt))
     throw Error(receipt.error||'Approval saved. Schedule unconfirmed. Refresh to check.');
    window.dispatchEvent(new Event('la-work-change'));
   }
   return true;
  } catch(reason){setError(reason instanceof Error?reason.message:'Unable to save destinations.');return false;}
  finally{saving.current=false;setBusy(false);}
 }
 return {snapshot,setSnapshot,versions,setVersions,selected,setSelected,current,dirty,busy,error,setError,assetBusy,setAssetBusy,save};
}

export type DestinationDraft=ReturnType<typeof useDestinationDraft>;

export default function DestinationVersions({projectOnly=false,content,schedule,connections,draft,accounts=[],canEdit=false,actions,modeBlocked,routingBlocked,originalBrief='',postLinkFields}:{projectOnly?:boolean;content:string;draft:DestinationDraft;schedule?:(item:Destination)=>ReactNode;connections?:ReactNode;accounts?:PublishingAccount[];canEdit?:boolean;actions?:(item:Destination,dirty:boolean)=>ReactNode;modeBlocked?:(item:Destination)=>boolean;routingBlocked?:(item:Destination)=>boolean;originalBrief?:string;postLinkFields?:(item:Destination)=>ReactNode}) {
 const {snapshot,setSnapshot,versions,setVersions,setSelected,current,dirty,busy,setError,assetBusy,setAssetBusy,save}=draft;
 const [choice,setChoice]=useState(''),[custom,setCustom]=useState('');
 const [autoSetup,setAutoSetup]=useState('');
 const edit=(patch:Partial<Destination>)=>setVersions(list=>list.map(item=>item.id===current?.id?{...item,...patch}:item));
 const [adding,setAdding]=useState(false);
 const add=()=>{
  const [platform,pageId]=choice.split(':');
  const account=accounts.find(item=>item.pageId===pageId);
  const channel=platform==='Other'?custom.trim():platform;
  if(!channel)return;
  const item:Destination={id:crypto.randomUUID(),channel,account:account?.name||'',pageId:pageId||'',language:'',format:pageId?'Photo':'',caption:'',copy:'',assets:[],mediaUrl:'',liveUrl:''};
  setVersions(list=>[...list,item]);setSelected(item.id);setChoice('');setCustom('');setAdding(false);
 };
 const locked=!canEdit||busy||assetBusy||!snapshot?.writable;
 // Approved by either record: the older version approval, or a final approval (Approve & schedule) still matching this package.
 const approved=!!current&&!dirty&&(current.approvedRevision!==undefined&&current.approvedRevision===snapshot?.creative.revision||!!snapshot?.finalApprovals?.[current.id]);
 const savedCurrent=snapshot?.versions.find(item=>item.id===current?.id);
 const modeChanged=!!current&&!!savedCurrent&&current.pageId!==savedCurrent.pageId;
 const discard=()=>{if(snapshot)setVersions(snapshot.versions);setSelected('');setAutoSetup('');setError('');};
 const auto=!!current&&directDestination(current);
 const configuringAuto=!!current&&autoSetup===current.id;
 const connectedAccounts=current?accounts.filter(account=>current.channel==='Facebook'?account.facebook:account.instagram):[];
 const publishingInProgress=!!current&&!!modeBlocked?.(current);
 const routingLocked=locked||!!(savedCurrent&&routingBlocked?.(savedCurrent));
 const accountAvailable=!!current&&connectedAccounts.some(account=>account.pageId===current.pageId);
 const mediaReady=!!current&&!!snapshot&&(creativeApproved(snapshot.creative.state)||!!snapshot.creative.finalApproval)&&
  (videoFormat(current.format)||current.format==='Photo'?current.assets.length===1:current.assets.length>=2)&&
  current.assets.every(id=>snapshot.creative.state.assets.some(asset=>asset.id===id&&Boolean(currentVersion(asset).mediaType)===videoFormat(current.format)));
 const label=current&&[current.channel,current.account].filter(Boolean).join(' · ');
 const isVideo=videoFormat(current?.format||'');
 const languageOptions=['Thai','English','Both'];
 const changeFormat=(format:string)=>edit({format,autoVideo:auto&&videoFormat(format),assets:current?.assets.filter(id=>{
  const asset=snapshot?.creative.state.assets.find(item=>item.id===id);
  return asset&&Boolean(currentVersion(asset).mediaType)===videoFormat(format);
 })??[]});
 return <section className="content-card destination-editor" aria-label="Publishing destinations">
  <div className="destination-tools"><strong>Destinations</strong>{connections}</div>
  {snapshot?.creative.state.mediaDeletedAt&&<p className="content-help">Published media was automatically deleted after the retention period.</p>}
  {!snapshot&&!draft.error&&<p role="status">Loading destinations…</p>}
  <div className="destination-tabs" role="group" aria-label="Destination versions">{versions.map(item=><div className="destination-tab" key={item.id}><Button type="button" variant={current?.id===item.id?'secondary':'ghost'} disabled={assetBusy} aria-pressed={current?.id===item.id} onClick={()=>setSelected(item.id)}><ChannelIcon channel={item.channel}/>{item.channel}{item.account?' · '+item.account:''}</Button>{!projectOnly&&canEdit&&snapshot?.writable&&<Button className="destination-remove" type="button" variant="ghost" aria-label={"Remove "+item.channel+(item.account?' · '+item.account:'')+" destination"} disabled={locked||!!modeBlocked?.(item)} onClick={()=>setVersions(list=>list.filter(version=>version.id!==item.id))}>×</Button>}</div>)}{!projectOnly&&canEdit&&snapshot?.writable&&<Button type="button" variant="ghost" aria-label="Add destination" title="Add destination" aria-expanded={adding} disabled={locked} onClick={()=>setAdding(!adding)}><span aria-hidden="true">＋</span>{!versions.length&&'Add destination'}</Button>}</div>
  {adding&&canEdit&&snapshot?.writable&&<div className="destination-add">
   <label>Channel<select aria-label="Channel to add" value={choice} disabled={locked} onChange={e=>setChoice(e.target.value)}>
    <option value="">Choose channel</option>
    {!!accounts.length&&<optgroup label="Connected accounts">{accounts.flatMap(account=>[
     ...(account.facebook?[<option key={account.pageId+':fb'} value={'Facebook:'+account.pageId}>{account.name} · Facebook</option>]:[]),
     ...(account.instagram?[<option key={account.pageId+':ig'} value={'Instagram:'+account.pageId}>@{account.instagramName} · Instagram</option>]:[]),
    ])}</optgroup>}
    <optgroup label="Manual channels">{channels.map(channel=><option key={channel}>{channel}</option>)}</optgroup>
   </select></label>
   {choice==='Other'&&<label>Channel name<input value={custom} maxLength={80} disabled={locked} onChange={e=>setCustom(e.target.value)}/></label>}
   <Button type="button" variant="outline" disabled={locked||!choice||(choice==='Other'&&!custom.trim())} onClick={add}>Add</Button>
  </div>}
  {current&&<article className="destination-version" key={current.id}>
   <header className="destination-heading"><ChannelIcon channel={current.channel}/><div><h4>{label}</h4><p>{directDestination(current)?(approved?'Approved for publishing':'Needs approval'):current.liveUrl&&current.manualPosted!==false&&!dirty?'Posted manually':'Manual post'}</p></div></header>
   <div className="destination-settings">
    {(!projectOnly||snapshot?.rights?.configure)&&canAutoPublish(current.channel)&&<label>Posting mode<select disabled={routingLocked} value={auto||configuringAuto?'auto':'manual'} onChange={event=>{
     if(event.target.value==='auto'){setAutoSetup(current.id);return;}
     setAutoSetup('');
     if(current.pageId)edit({pageId:'',autoVideo:false});
    }}><option value="manual">Manual</option><option value="auto">Auto-publish</option></select></label>}
    {(!auto&&!configuringAuto)&&<label>Account name or link<input value={current.account} maxLength={120} disabled={locked||auto} onChange={e=>edit({account:e.target.value})}/></label>}
    {(!projectOnly||snapshot?.rights?.configure)&&(auto||configuringAuto)&&<label>Connected account<select disabled={routingLocked} value={auto?current.pageId:''} onChange={event=>{
     const account=connectedAccounts.find(item=>item.pageId===event.target.value);
     if(!account)return;
     const assets=current.assets.filter(id=>snapshot?.creative.state.assets.some(asset=>asset.id===id&&Boolean(currentVersion(asset).mediaType)===videoFormat(current.format)));
     edit(auto?{account:current.channel==='Instagram'&&account.instagramName?'@'+account.instagramName:account.name,pageId:account.pageId}:{...autoPublishSettings({...current,assets},current.channel==='Instagram'&&account.instagramName?'@'+account.instagramName:account.name,account.pageId),assets});
     setAutoSetup('');
    }}>
     <option value="" disabled>Choose an account</option>
     {auto&&!connectedAccounts.some(account=>account.pageId===current.pageId)&&<option value={current.pageId}>Unavailable account</option>}
     {connectedAccounts.map(account=><option key={account.pageId} value={account.pageId}>{current.channel==='Instagram'&&account.instagramName?'@'+account.instagramName:account.name}</option>)}
    </select></label>}
    <label>Language<select value={current.language} disabled={locked} onChange={e=>edit({language:e.target.value})}>
     <option value="">Choose language</option>
     {current.language&&!languageOptions.includes(current.language)&&<option>{current.language}</option>}
     {languageOptions.map(language=><option key={language}>{language}</option>)}
    </select></label>
    <label>Format<select value={current.format} disabled={locked} onChange={e=>changeFormat(e.target.value)}><option value="">Choose format</option>{(auto?autoPublishFormats(current.channel):['Photo','Carousel','Video','Reel','Story','Other']).map(format=><option key={format}>{format}</option>)}</select></label>
   </div>
   <label className="content-field">Planned date & time · Bangkok
    <DateInput type="datetime-local" disabled={snapshot?.rights?.schedule===false||locked||routingLocked||publishingInProgress||!!current.liveUrl} value={current.plannedAt?new Date(current.plannedAt+25200000).toISOString().slice(0,16):''} onChange={event=>edit({plannedAt:event.target.value?Date.parse(event.target.value+'+07:00'):undefined})}/>
    <small>Save a plan before adding media. Auto-publishing requires approval and scheduling below.</small>
   </label>
   {schedule?.(current)}
   {actions?.(current,dirty)}
   {auto&&isVideo&&<p className="destination-next-step">Select one MP4 to {current.channel==='Instagram'?'publish as a Reel':'publish on Facebook'}.</p>}
   {configuringAuto&&!connectedAccounts.length&&<p className="destination-next-step">Connect a {current.channel} account to use Auto-publish.</p>}
   <details className="destination-caption"><summary>Creative brief<ChevronDown/></summary><div className="content-direct-editor"><RichBrief label="Creative brief" value={current.brief??originalBrief} onChange={brief=>edit({brief})} readOnly={locked}/></div></details>
   <details className="destination-caption"><summary>Words on visuals<ChevronDown/></summary><GrowingText label="Words on visuals" value={current.copy} maxLength={8000} readOnly={locked} onChange={copy=>edit({copy})}/></details>
   <details className="destination-caption"><summary>Caption<ChevronDown/></summary><GrowingText label={'Caption for '+label} value={current.caption} maxLength={5000} readOnly={locked} onChange={caption=>edit({caption})}/></details>

   {current.mediaUrl&&destinationUrl(current.mediaUrl)&&<a href={current.mediaUrl} target="_blank" rel="noopener noreferrer">Open linked media</a>}
   {projectOnly&&auto&&snapshot?.rights?.configure&&<label><input type="checkbox" disabled={locked||publishingInProgress} checked={!!current.rightsConfirmed} onChange={e=>edit({rightsConfirmed:e.target.checked})}/> I confirm usage rights for this media</label>}
   {savedCurrent?<CreativeReview projectOnly={projectOnly} key={current.id} content={content} destinationId={current.id} destinationLabel={label} video={isVideo} mp4Only={auto&&isVideo} selectedAssets={current.assets} onSelection={assets=>edit({assets})} selectionLocked={locked||publishingInProgress} canEdit={canEdit} onBusyChange={setAssetBusy} onUploaded={(ids,creative)=>{
    setSnapshot(prior=>prior?{...prior,creative}:prior);
    setVersions(list=>list.map(item=>item.id===current.id?{...item,assets:[...new Set([...item.assets,...ids])]}:item));
   }}/>:<Button type="button" disabled={locked} onClick={()=>void save()}>Save destination & enable uploads</Button>}
   {!projectOnly&&!auto&&!configuringAuto&&<div className="destination-manual"><p>Publish on this channel, then paste the live post link here.</p><label>Live post link<input type="url" value={current.liveUrl} disabled={locked} onChange={e=>edit({liveUrl:e.target.value})}/></label><Button type="button" disabled={locked||!current.liveUrl||(!dirty&&!!current.manualPosted)} onClick={()=>void save(undefined,true)}>{!dirty&&current.manualPosted?'Posted':'Mark Posted'}</Button></div>}
   {postLinkFields?.(current)}
   {auto&&!approved&&!publishingInProgress&&<div className="destination-review">
    {!accountAvailable?<p>Choose a connected account.</p>:dirty?<p>Save your edits before approving this version.</p>:!mediaReady?<p>{isVideo?'Select one video':current.format==='Photo'?'Select one image':'Select at least two images'} and approve the media above.</p>:snapshot?.canApprove?<Button type="button" variant="outline" disabled={locked} onClick={()=>void save(current.id)}>Approve version</Button>:<p>An authorized approver must review this version.</p>}
   </div>}



  </article>}

 </section>;
}

function ChannelIcon({channel}:{channel:string}) {
 const key=channel.toLowerCase();
 if(key==='facebook')return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 22v-8h3l.5-4H14V8c0-1 .4-2 2-2h2V2h-3c-4 0-6 2-6 6v2H6v4h3v8z"/></svg>;
 const icons:Record<string,typeof Globe>={instagram:Camera,linkedin:BriefcaseBusiness,youtube:SquarePlay,tiktok:Music2};
 const Icon=icons[key]??Globe;
 return <Icon size={18} aria-hidden="true"/>;
}

function GrowingText({label,value,maxLength,readOnly,onChange}:{label:string;value:string;maxLength:number;readOnly:boolean;onChange:(value:string)=>void}) {
 const field=useRef<HTMLTextAreaElement>(null);
 useLayoutEffect(()=>{
  const node=field.current;
  if(!node)return;
  const fit=()=>{if(!node.clientWidth)return;node.style.height='auto';node.style.height=node.scrollHeight+2+'px';};
  fit();
  const observer=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width;if(String(width)!==node.dataset.fitWidthAsNumber){node.dataset.fitWidthAsNumber=String(width);fit();}});
  if(node.parentElement)observer.observe(node.parentElement);
  return()=>observer.disconnect();
 },[value]);
 return <label className="destination-copy"><textarea aria-label={label} ref={field} rows={3} value={value} maxLength={maxLength} readOnly={readOnly} onChange={e=>onChange(e.target.value)}/></label>;
}
