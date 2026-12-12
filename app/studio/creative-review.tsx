'use client';
import ShareButton from '@/app/sharing/share-button';

import {useCallback,useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,MessageCircle,RefreshCw,Upload} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {creativeApproved,currentVersion,type CreativeSnapshot,type CreativeCommand} from '@/lib/studio/creative-model';
import './creative-review.css';
const imageUrl=(content:string,key:string)=>'/api/studio/assets/file?content='+encodeURIComponent(content)+'&key='+encodeURIComponent(key);
async function responseJson<T>(response:Response):Promise<T>{const body=await response.json() as {error?:string};if(!response.ok)throw Error(body.error||'Please try again.');return body as T;}
export default function CreativeReview({content,canEdit,onBusyChange,onUploaded,destinationId,destinationLabel,selectedAssets=[]}:{content:string;canEdit:boolean;destinationId?:string;destinationLabel?:string;selectedAssets?:string[];onBusyChange?:(busy:boolean)=>void;onUploaded?:(ids:string[],snapshot:CreativeSnapshot)=>void}){
 const [snapshot,setSnapshot]=useState<CreativeSnapshot|null>(null),[selected,setSelected]=useState(''),[versionId,setVersionId]=useState('');
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[needsRefresh,setNeedsRefresh]=useState(false);
 const [annotating,setAnnotating]=useState(false),[point,setPoint]=useState<{x:number;y:number}|null>(null),[text,setText]=useState('');
 const [pending,setPending]=useState<{upload:string;asset?:string}|null>(null);
 const input=useRef<HTMLInputElement>(null),replacement=useRef<string|undefined>(undefined),locked=useRef(false);
 const endpoint='/api/studio/assets?content='+encodeURIComponent(content);
 useEffect(()=>{onBusyChange?.(!!busy);},[busy,onBusyChange]);
 useEffect(()=>()=>onBusyChange?.(false),[onBusyChange]);
 const reload=useCallback(async(signal?:AbortSignal)=>{
  const next=await responseJson<CreativeSnapshot>(await fetch(endpoint,{cache:'no-store',signal}));setSnapshot(next);setNeedsRefresh(false);return next;
 },[endpoint]);
 useEffect(()=>{const abort=new AbortController();void reload(abort.signal).catch(reason=>{if(!abort.signal.aborted)setError(reason instanceof Error?reason.message:'Could not load images.');});return()=>abort.abort();},[reload]);
 const state=snapshot?.state;
 const visibleAssets=state?.assets.filter(asset=>!destinationId||asset.destinationId===destinationId||(!asset.destinationId&&selectedAssets.includes(asset.id)))??[];
 const asset=visibleAssets.find(a=>a.id===selected)||visibleAssets[0];
 const canManageAsset=!destinationId||asset?.destinationId===destinationId;
 const version=asset&&(asset.versions.find(v=>v.id===versionId)||currentVersion(asset));
 const current=!!asset&&version?.id===currentVersion(asset).id;
 const comments=state?.comments.filter(c=>c.asset===asset?.id&&c.version===version?.id)||[];
 const editable=canEdit&&snapshot?.writable&&!busy&&!needsRefresh;
 const run=async(label:string,operation:()=>Promise<void>)=>{
  if(locked.current)return;locked.current=true;setBusy(label);setError('');setNotice('');
  try{await operation();setNotice('Saved');}catch(reason){setError(reason instanceof Error?reason.message:'Could not save. Refresh to check your changes.');setNeedsRefresh(true);}finally{locked.current=false;setBusy('');}
 };
 const mutate=async(command:Omit<CreativeCommand,'revision'>,revision=snapshot?.revision)=>{
  if(revision===undefined)throw Error('Load this review first.');
  if(command.action==='reorder'&&asset)setSelected(asset.id);
  const next=await responseJson<CreativeSnapshot>(await fetch('/api/studio/assets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...command,revision,content,destinationId})}));setSnapshot(next);return next;
 };
 const choose=(id:string)=>{setSelected(id);setVersionId('');setPoint(null);setText('');setAnnotating(false);};
 const uploadFiles=async(files:File[])=>{
  const replace=replacement.current;replacement.current=undefined;if(!files.length)return;
  if(!replace&&(snapshot?.state.assets.length||0)+files.length>20){setError('Choose up to 20 images in this post.');return;}
  await run('Uploading images…',async()=>{
   let revision=snapshot!.revision;
   for(const file of files){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>20*1024*1024)throw Error('Choose a JPEG, PNG or WebP image up to 20 MB.');
    const reservation=await responseJson<{id:string;key:string}>(await fetch('/api/private-uploads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'studio',recordId:content,name:file.name,size:file.size,contentType:file.type})}));
    const {upload}=await import('@vercel/blob/client');
    await upload(reservation.key,file,{access:'private',handleUploadUrl:'/api/private-uploads/token',clientPayload:JSON.stringify({id:reservation.id})});
    await responseJson(await fetch('/api/private-uploads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'complete',id:reservation.id})}));
    setPending({upload:reservation.id,asset:replace});
    const next=await mutate({action:'attach',upload:reservation.id,asset:replace},revision);revision=next.revision;setPending(null);choose(replace||reservation.id);if(!replace)onUploaded?.([reservation.id],next);
   }
  });
 };
 const move=(direction:number)=>{if(!state||!asset)return;const order=state.assets.map(a=>a.id),index=order.indexOf(asset.id),neighbor=visibleAssets[visibleAssets.findIndex(a=>a.id===asset.id)+direction];if(!neighbor)return;const next=order.indexOf(neighbor.id);[order[index],order[next]]=[order[next],order[index]];void run('Saving order…',async()=>{await mutate({action:'reorder',order});});};
 const feedback=()=>void run('Saving feedback…',async()=>{if(!point||!asset||!version)return;await mutate({action:'comment',asset:asset.id,version:version.id,...point,text});setPoint(null);setText('');setAnnotating(false);});
 return <section className="creative-review" aria-label={destinationLabel?'Graphics for '+destinationLabel:'Graphic review'} aria-busy={!!busy}>
  <header className="creative-review-header"><div><h3>{destinationLabel?'Graphics for '+destinationLabel:'Graphics'}</h3><p>{state&&visibleAssets.length?`${visibleAssets.length} images · ${creativeApproved(state)?'Graphics approved':'Awaiting graphic approval'}`:'Upload, review and approve final images.'}</p></div><div className="creative-review-actions">
   <Button type="button" size="sm" variant="ghost" disabled={!!busy} onClick={()=>void run('Refreshing…',async()=>{await reload();})} aria-label="Refresh graphic review"><RefreshCw size={16}/></Button>
   {canEdit&&snapshot?.writable&&<Button type="button" size="sm" disabled={!editable||!snapshot.uploadsEnabled||!!pending} onClick={()=>{replacement.current=undefined;if(input.current){input.current.multiple=true;input.current.click();}}}><Upload size={16}/>Upload images</Button>}
   <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={event=>{const files=Array.from(event.target.files||[]);event.target.value='';void uploadFiles(files);}}/>
  </div></header>
  <div className="creative-review-save" role="status">{busy||notice}</div>
  {error&&<p className="creative-review-error" role="alert">{error}{needsRefresh&&' Refresh before continuing.'}</p>}
  {pending&&<Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={()=>void run('Recovering uploaded image…',async()=>{const fresh=await reload();const recovered=await mutate({action:'attach',...pending},fresh.revision);if(!pending.asset)onUploaded?.([pending.upload],recovered);setPending(null);})}>Recover uploaded image</Button>}
  {!snapshot&&!error&&<p>Loading graphics…</p>}
  {snapshot&&!snapshot.uploadsEnabled&&<p className="creative-review-error">Private uploads are unavailable. Existing images can still be reviewed.</p>}
  {state&&!visibleAssets.length&&<div className="creative-review-empty"><Upload size={24}/><span>No graphics uploaded</span><p>JPEG, PNG or WebP · up to 20 MB each. Video files can stay in your final assets folder for now.</p></div>}
  {!!state?.archived?.some(a=>!destinationId||a.destinationId===destinationId)&&<details className="creative-review-removed"><summary className="site-native-chevron">Removed images · {state.archived.filter(a=>!destinationId||a.destinationId===destinationId).length}</summary>{state.archived.filter(a=>!destinationId||a.destinationId===destinationId).map(a=><div key={a.id}><span>{currentVersion(a).name}</span>{canEdit&&<Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={()=>void run('Restoring image…',async()=>{await mutate({action:'restore',asset:a.id});choose(a.id);})}>Restore</Button>}</div>)}</details>}
  {asset&&version&&state&&<><ShareButton records={[{type:"studio.creative",id:content+"/"+asset.id+"/"+version.id}]}/>
   <div className="creative-review-strip" role="group" aria-label="Carousel image order">{visibleAssets.map((a,index)=>{const v=currentVersion(a);return <button type="button" key={a.id} className={asset.id===a.id?'is-selected':''} aria-pressed={asset.id===a.id} onClick={()=>choose(a.id)}><img loading="lazy" src={imageUrl(content,v.thumbnail)} alt={`Image ${index+1}: ${v.name}`}/><span>{index+1}</span></button>;})}</div>
   <div className="creative-review-toolbar"><span className="creative-review-filename" title={version.name}>{version.name}</span><label>Version <select aria-label="Image version" value={version.id} disabled={!!busy} onChange={event=>{setVersionId(event.target.value);setPoint(null);setText('');setAnnotating(false);}}>{asset.versions.map((v,index)=><option key={v.id} value={v.id}>v{index+1}{index===asset.versions.length-1?' · Current':''}</option>)}</select></label>
    <Button type="button" size="sm" variant="ghost" disabled={!editable||visibleAssets[0].id===asset.id} aria-label="Move image earlier" onClick={()=>{setSelected(asset.id);move(-1);}}><ArrowLeft size={16}/></Button>
    <Button type="button" size="sm" variant="ghost" disabled={!editable||visibleAssets.at(-1)?.id===asset.id} aria-label="Move image later" onClick={()=>{setSelected(asset.id);move(1);}}><ArrowRight size={16}/></Button>
    {canEdit&&<Button type="button" size="sm" variant="outline" disabled={!editable||!canManageAsset||!snapshot?.uploadsEnabled||!!pending} onClick={()=>{replacement.current=asset.id;if(input.current){input.current.multiple=false;input.current.click();}}}>Upload new version</Button>}
   {canEdit&&<Button type="button" size="sm" variant="ghost" disabled={!editable||!canManageAsset} onClick={()=>void run('Removing image…',async()=>{await mutate({action:'remove',asset:asset.id});choose('');})}>Remove from post</Button>}
   </div>
   <div className="creative-review-layout"><div className="creative-review-canvas"><div className={'creative-review-stage'+(annotating?' is-annotating':'')} key={version.id}>
    <img src={imageUrl(content,version.preview)} alt={version.name} width={version.width} height={version.height}/>
    {annotating&&<button type="button" className="creative-review-point-target" aria-label="Place feedback pin on image; Enter places it in the centre" onClick={event=>{const box=event.currentTarget.getBoundingClientRect();setPoint(event.detail===0?{x:.5,y:.5}:{x:(event.clientX-box.left)/box.width,y:(event.clientY-box.top)/box.height});}}/>}
    {comments.map((comment,index)=><button type="button" key={comment.id} className={'creative-review-pin'+(comment.resolved?' is-resolved':'')} style={{left:`${comment.x*100}%`,top:`${comment.y*100}%`}} aria-label={`Feedback ${index+1}: ${comment.text}`} onClick={()=>document.getElementById('creative-comment-'+comment.id)?.focus()}>{index+1}</button>)}
    {point&&<span className="creative-review-pin is-draft" style={{left:`${point.x*100}%`,top:`${point.y*100}%`}}>+</span>}
   </div><div className="creative-review-image-actions"><a href={imageUrl(content,version.original)} target="_blank" rel="noopener noreferrer">Open original</a><span>{current?'Current version':'Previous version'}</span></div></div>
   <aside className="creative-review-feedback"><div className="creative-review-actions"><h4>Feedback</h4>{editable&&<Button type="button" size="sm" variant="ghost" aria-pressed={annotating} onClick={()=>{setAnnotating(!annotating);setPoint(null);}}><MessageCircle size={16}/>{annotating?'Cancel':'Add pin'}</Button>}</div>
    {annotating&&!point&&<p>Click a point on the image.</p>}
    {point&&<div className="creative-review-compose"><textarea autoFocus aria-label="Pinned feedback" maxLength={2000} value={text} onChange={event=>setText(event.target.value)} placeholder="What needs to change?"/><Button type="button" size="sm" disabled={!editable||!text.trim()} onClick={feedback}>Save feedback</Button></div>}
    {!comments.length&&!point&&<p>No feedback on this version.</p>}
    {comments.map((comment,index)=><article tabIndex={-1} id={'creative-comment-'+comment.id} className={comment.resolved?'is-resolved':''} key={comment.id}><strong>{index+1} · {comment.resolved?'Resolved':comment.by}</strong><p>{comment.text}</p><small>{new Date(comment.at).toLocaleString()}</small>{canEdit&&<Button type="button" size="sm" variant="ghost" disabled={!editable} onClick={()=>void run('Saving feedback…',async()=>{await mutate({action:'resolve',comment:comment.id,resolved:!comment.resolved});})}>{comment.resolved?'Reopen':'Resolve'}</Button>}</article>)}
   </aside></div>
   <footer className="creative-review-footer"><p>Graphic approval covers the current images and their order. Captions and publishing are reviewed separately.</p>{snapshot?.canApprove&&<Button type="button" size="sm" variant={creativeApproved(state)?'outline':'default'} disabled={!editable||creativeApproved(state)} onClick={()=>void run('Approving graphics…',async()=>{await mutate({action:'approve'});})}><Check size={16}/>{creativeApproved(state)?'Graphics approved':'Approve graphics'}</Button>}</footer>
  </>}
 </section>;
}
