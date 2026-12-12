'use client';
import {useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {directDestination,type Destination} from '@/lib/studio/destinations';
import {currentVersion,type CreativeState} from '@/lib/studio/creative-model';
import type {PublishingAccount} from '@/lib/studio/publishing/model';

type Snapshot = {versions:Destination[];revision:number;writable:boolean;canApprove:boolean;creative:{state:CreativeState;revision:number}};
const channels = ['Facebook','Instagram','TikTok','YouTube','LinkedIn','Other'];

export default function DestinationVersions({content,accounts=[],onSaved,publishing=false,onDirtyChange,refreshAssets}:{content:string;accounts?:PublishingAccount[];onSaved?:(versions:Destination[])=>void;publishing?:boolean;refreshAssets?:boolean;onDirtyChange?:(dirty:boolean)=>void}) {
 const [snapshot,setSnapshot]=useState<Snapshot>(),[versions,setVersions]=useState<Destination[]>([]);
 const [selected,setSelected]=useState(''),[choice,setChoice]=useState(''),[custom,setCustom]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const wasRefreshing=useRef(false);
 const endpoint='/api/studio/destinations';
 const current=versions.find(item=>item.id===selected) ?? versions[0];
 const dirty=!!snapshot && JSON.stringify(snapshot.versions)!==JSON.stringify(versions);
 useEffect(()=>{onDirtyChange?.(dirty);return()=>onDirtyChange?.(false);},[dirty,onDirtyChange]);
 useEffect(()=>{
  const abort=new AbortController();
  fetch(endpoint+'?content='+encodeURIComponent(content),{signal:abort.signal}).then(async response=>{
   const body=await response.json() as Snapshot & {error?:string};
   if(!response.ok)throw Error(body.error||'Unable to load or save destinations.');
   setSnapshot(body);setVersions(body.versions);onSaved?.(body.versions);
  }).catch(reason=>{if(!abort.signal.aborted)setError(reason.message);});
  return()=>abort.abort();
 },[content,onSaved]);
 useEffect(()=>{
  const justFinished=wasRefreshing.current&&refreshAssets===false;
  wasRefreshing.current=refreshAssets===true;
  if(!justFinished)return;
  const abort=new AbortController();
  fetch(endpoint+'?content='+encodeURIComponent(content),{signal:abort.signal}).then(async response=>{
   if(!response.ok)return;
   const body:Snapshot=await response.json();
   setSnapshot(prior=>prior?{...prior,creative:body.creative}:prior);
  }).catch(()=>{});
  return()=>abort.abort();
 },[content,refreshAssets]);
 const edit=(patch:Partial<Destination>)=>setVersions(list=>list.map(item=>item.id===current?.id?{...item,...patch}:item));
 const add=()=>{
  const [platform,pageId]=choice.split(':');
  const account=accounts.find(item=>item.pageId===pageId);
  const channel=platform==='Other'?custom.trim():platform;
  if(!channel)return;
  const item:Destination={id:crypto.randomUUID(),channel,account:account?.name||'',pageId:pageId||'',language:'',format:pageId?'Photo':'',caption:'',copy:'',assets:[],mediaUrl:'',liveUrl:''};
  setVersions(list=>[...list,item]);setSelected(item.id);setChoice('');setCustom('');
 };
 async function save(approve?:string) {
  if(!snapshot||busy)return;
  setBusy(true);setError('');
  try {
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content,revision:snapshot.revision,versions,approve})});
   const body=await response.json() as Snapshot & {error?:string};
   if(!response.ok)throw Error(body.error||'Unable to load or save destinations.');
   setSnapshot(body);setVersions(body.versions);onSaved?.(body.versions);
  } catch(reason){setError(reason instanceof Error?reason.message:'Unable to save destinations.');}
  finally{setBusy(false);}
 }
 const locked=busy||!snapshot?.writable;
 const approved=current?.approvedRevision!==undefined&&current.approvedRevision===snapshot?.creative.revision&&!dirty;
 return <section className="content-card meta-publishing" aria-label="Publishing destinations">
  <h3>Destinations</h3>
  {error&&<p role="alert">{error}</p>}
  {!snapshot&&!error&&<p role="status">Loading destinations…</p>}
  {publishing&&snapshot?.writable&&<div className="content-field-grid">
   <label>Add destination<select value={choice} disabled={locked} onChange={e=>setChoice(e.target.value)}>
    <option value="">Choose channel or account</option>
    <optgroup label="Connected accounts">{accounts.flatMap(account=>[
     <option key={account.pageId+':fb'} value={'Facebook:'+account.pageId}>{account.name} · Facebook</option>,
     ...(account.instagramId?[<option key={account.pageId+':ig'} value={'Instagram:'+account.pageId}>@{account.instagramName} · Instagram</option>]:[]),
    ])}</optgroup>
    <optgroup label="Manual channels">{channels.map(channel=><option key={channel}>{channel}</option>)}</optgroup>
   </select></label>
   {choice==='Other'&&<label>Channel name<input value={custom} maxLength={80} disabled={locked} onChange={e=>setCustom(e.target.value)}/></label>}
   <Button type="button" variant="outline" disabled={locked||!choice||(choice==='Other'&&!custom.trim())} onClick={add}>Add destination</Button>
  </div>}
  <div role="group" aria-label="Destination versions">{versions.map(item=><Button key={item.id} type="button" variant={current?.id===item.id?'secondary':'ghost'} aria-pressed={current?.id===item.id} onClick={()=>setSelected(item.id)}>{item.channel}{item.account?' · '+item.account:''}{item.language?' · '+item.language:''}{!directDestination(item)?' · Manual':''}</Button>)}</div>
  {snapshot&&!versions.length&&<p>No channels listed. Add a destination in Publishing when ready.</p>}
  {current&&<div className="content-field-grid">
   <label>Account name or link<input value={current.account} maxLength={120} disabled={locked||!!current.pageId} onChange={e=>edit({account:e.target.value})}/></label>
   {publishing&&['Facebook','Instagram'].includes(current.channel)&&<label>Connected account<select disabled={locked} value={current.pageId} onChange={e=>edit({pageId:e.target.value,account:accounts.find(a=>a.pageId===e.target.value)?.name||current.account})}>
    <option value="">Manual posting</option>{accounts.filter(a=>current.channel==='Facebook'||a.instagramId).map(a=><option key={a.pageId} value={a.pageId}>{a.name}</option>)}
   </select></label>}
   <label>Language<input value={current.language} maxLength={40} disabled={locked} onChange={e=>edit({language:e.target.value})}/></label>
   <label>Format<select value={current.format} disabled={locked} onChange={e=>edit({format:e.target.value})}><option value="">Choose format</option>{['Photo','Carousel','Video','Reel','Story','Other'].map(format=><option key={format}>{format}</option>)}</select></label>
   <label>Words on images or video<textarea value={current.copy} maxLength={8000} disabled={locked} onChange={e=>edit({copy:e.target.value})}/></label>
   <label>Media folder or video link<input type="url" value={current.mediaUrl} disabled={locked} onChange={e=>edit({mediaUrl:e.target.value})}/></label>
   <fieldset><legend>Images</legend>{snapshot?.creative.state.assets.map(asset=>{
    const version=currentVersion(asset),index=current.assets.indexOf(asset.id);
    return <label key={asset.id}><input type="checkbox" checked={index>=0} disabled={locked} onChange={e=>edit({assets:e.target.checked?[...current.assets,asset.id]:current.assets.filter(id=>id!==asset.id)})}/>{version.name}{index>=0?' · '+(index+1):''}</label>;
   })}{current.assets.length>1&&<ol>{current.assets.map((id,index)=><li key={id}>{snapshot?.creative.state.assets.find(asset=>asset.id===id)?.versions.at(-1)?.name ?? 'Unavailable image'}{index>0&&<Button type="button" variant="ghost" size="sm" disabled={locked} onClick={()=>{const order=[...current.assets];[order[index-1],order[index]]=[order[index],order[index-1]];edit({assets:order});}}>Move up</Button>}</li>)}</ol>}</fieldset>
   {publishing&&!directDestination(current)&&<div><strong>{current.liveUrl&&!dirty?'Posted manually':'Manual post'}</strong><p>Publish on this channel, then paste the live post link here.</p><label>Live post link<input type="url" value={current.liveUrl} disabled={locked} onChange={e=>edit({liveUrl:e.target.value})}/></label></div>}
   <p>{approved?'Version approved':'Needs version approval'}</p>
   {publishing&&snapshot?.writable&&<Button type="button" variant="ghost" disabled={locked} onClick={()=>setVersions(list=>list.filter(item=>item.id!==current.id))}>Remove destination</Button>}
  </div>}
  {current&&<section className="content-card content-prose-card">
   <header><h4>Caption · {[current.channel,current.account,current.language].filter(Boolean).join(' · ')}</h4></header>
   <label className="content-direct-editor"><textarea aria-label={'Caption for '+[current.channel,current.account,current.language].filter(Boolean).join(' · ')} value={current.caption} maxLength={5000} readOnly={locked} placeholder="Write the caption for this destination…" onChange={e=>edit({caption:e.target.value})}/></label>
  </section>}
  {snapshot?.writable&&<Button type="button" disabled={locked||!dirty} onClick={()=>void save()}>Save destinations</Button>}
  {snapshot&&dirty&&<Button type="button" variant="ghost" disabled={busy} onClick={()=>{setVersions(snapshot.versions);setSelected('');setError('');}}>Discard destination edits</Button>}
  {current&&snapshot?.canApprove&&<Button type="button" variant="outline" disabled={locked||approved} onClick={()=>void save(current.id)}>Approve version</Button>}
 </section>;
}
