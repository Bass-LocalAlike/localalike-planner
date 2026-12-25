'use client';
import ShareButton from '@/app/sharing/share-button';

import {useCallback,useEffect,useRef,useState} from 'react';
import {Archive,RefreshCw,ExternalLink,ArrowLeft,ArrowRight,Check,MessageCircle,SquarePlay} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {creativeApproved,currentVersion,type CreativeSnapshot,type CreativeCommand} from '@/lib/studio/creative-model';
import './creative-review.css';
const imageUrl=(content:string,key:string)=>'/api/studio/assets/file?content='+encodeURIComponent(content)+'&key='+encodeURIComponent(key);
async function responseJson<T>(response:Response):Promise<T>{const body=await response.json() as {error?:string};if(!response.ok)throw Error(body.error||'Please try again.');return body as T;}
export default function CreativeReview({projectOnly=false,content,canEdit,onBusyChange,onUploaded,destinationId,destinationLabel,video=false,mp4Only=false,selectedAssets=[],onSelection,selectionLocked}:{projectOnly?:boolean;content:string;canEdit:boolean;destinationId?:string;destinationLabel?:string;video?:boolean;mp4Only?:boolean;selectedAssets?:string[];onSelection?:(ids:string[])=>void;selectionLocked?:boolean;onBusyChange?:(busy:boolean)=>void;onUploaded?:(ids:string[],snapshot:CreativeSnapshot)=>void}){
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
 // A final approval (Approve & schedule) of this exact media also counts; media it did not cover still needs approving.
 const mediaDone=!!state&&(creativeApproved(state)||!!snapshot?.finalApproval);
 const types=video?(mp4Only?['video/mp4']:['video/mp4','video/webm']):['image/jpeg','image/png','image/webp'];
 const fileHelp=video?(mp4Only?'MP4 · up to 20 MB each.':'MP4 or WebM · up to 20 MB each.'):'JPEG, PNG or WebP · up to 20 MB each.';
 const noun=video?'video':'image';
 const visibleAssets=state?.assets.filter(asset=>Boolean(currentVersion(asset).mediaType)===video&&(!destinationId||asset.destinationId===destinationId||(!asset.destinationId&&(onSelection||selectedAssets.includes(asset.id))))).sort((a,b)=>{
  const rank=(id:string)=>selectedAssets.includes(id)?selectedAssets.indexOf(id):Infinity;
  return rank(a.id)-rank(b.id);
 })??[];

 const archived=state?.archived?.filter(asset=>Boolean(currentVersion(asset).mediaType)===video&&(!destinationId||asset.destinationId===destinationId))??[];
 const asset=visibleAssets.find(a=>a.id===selected)||visibleAssets[0];
 const position=asset?selectedAssets.indexOf(asset.id):-1;
 const canManageAsset=!destinationId||asset?.destinationId===destinationId;
 const version=asset&&(asset.versions.find(v=>v.id===versionId)||currentVersion(asset));

 const comments=state?.comments.filter(c=>c.asset===asset?.id&&c.version===version?.id)||[];
 const editable=canEdit&&snapshot?.writable&&!busy&&!needsRefresh;
 const run=async(label:string,operation:()=>Promise<void>)=>{
  if(locked.current)return;locked.current=true;setBusy(label);setError('');setNotice('');
  try{await operation();setNotice('Saved');}catch(reason){setError(reason instanceof Error&&reason.name==='TimeoutError'?'File verification timed out. Choose Recover upload to retry.':reason instanceof Error?reason.message:'Could not save. Refresh to check your changes.');setNeedsRefresh(true);}finally{locked.current=false;setBusy('');}
 };
 const mutate=async(command:Omit<CreativeCommand,'revision'>,revision=snapshot?.revision)=>{
  if(revision===undefined)throw Error('Load this review first.');
  if(command.action==='reorder'&&asset)setSelected(asset.id);
  const next=await responseJson<CreativeSnapshot>(await fetch('/api/studio/assets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...command,revision,content,destinationId})}));setSnapshot(next);return next;
 };
 const choose=(id:string)=>{setSelected(id);setVersionId('');setPoint(null);setText('');setAnnotating(false);};
 const complete=async(id:string)=>responseJson(await fetch('/api/private-uploads',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'complete',id}),signal:AbortSignal.timeout(45000),
 }));
 const uploadFiles=async(files:File[])=>{
  const replace=replacement.current;replacement.current=undefined;if(!files.length)return;
  if(!replace&&(snapshot?.state.assets.length||0)+files.length>20){setError('Choose up to 20 media files in this post.');return;}
  if(files.some(file=>!types.includes(file.type)||!file.size||file.size>20*1024*1024)){setError(fileHelp);return;}
  await run('Uploading '+noun+'s…',async()=>{
   let revision=snapshot!.revision;
   for(const file of files){
    const reservation=await responseJson<{id:string;key:string}>(await fetch('/api/private-uploads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'studio',recordId:content,name:file.name,size:file.size,contentType:file.type})}));
    const {upload}=await import('@vercel/blob/client');
    await upload(reservation.key,file,{access:'private',handleUploadUrl:'/api/private-uploads/token',clientPayload:JSON.stringify({id:reservation.id})});
    setPending({upload:reservation.id,asset:replace});
    await complete(reservation.id);
    const next=await mutate({action:'attach',upload:reservation.id,asset:replace},revision);revision=next.revision;setPending(null);choose(replace||reservation.id);if(!replace)onUploaded?.([reservation.id],next);
   }
  });
 };
 const move=(direction:number)=>{if(!state||!asset)return;
  if(onSelection){
   const order=[...selectedAssets],next=position+direction;
   if(position<0||next<0||next>=order.length)return;
   [order[position],order[next]]=[order[next],order[position]];
   onSelection(order);return;
  }
  const order=state.assets.map(a=>a.id),index=order.indexOf(asset.id),neighbor=visibleAssets[visibleAssets.findIndex(a=>a.id===asset.id)+direction];if(!neighbor)return;const next=order.indexOf(neighbor.id);[order[index],order[next]]=[order[next],order[index]];void run('Saving order…',async()=>{await mutate({action:'reorder',order});});};
 const saveFeedback=()=>void run('Saving feedback…',async()=>{if(!point||!asset||!version)return;await mutate({action:'comment',asset:asset.id,version:version.id,...point,text});setPoint(null);setText('');setAnnotating(false);});
 const [feedback,setFeedback]=useState(false);
 const upload=state&&canEdit&&snapshot?.writable&&snapshot.uploadsEnabled?<button type="button" className="creative-upload-area" title={fileHelp} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(editable&&!pending){replacement.current=undefined;void uploadFiles(Array.from(e.dataTransfer.files));}}} disabled={!editable||!!pending} onClick={()=>{replacement.current=undefined;if(input.current){input.current.multiple=true;input.current.click();}}}><span aria-hidden="true">＋</span>Add files</button>:state&&!visibleAssets.length&&<p>No {noun}s uploaded.</p>;
 return <section className="creative-review" aria-label={destinationLabel?'Graphics for '+destinationLabel:'Graphic review'} aria-busy={!!busy}>
  <header className="creative-review-header"><h3>Media · {selectedAssets.length} selected</h3></header>{!visibleAssets.length&&<div className="media-empty">{upload}</div>}
  <input ref={input} type="file" accept={types.join(',')} multiple hidden onChange={event=>{const files=Array.from(event.target.files||[]);event.target.value='';void uploadFiles(files);}}/>
  <div className="creative-review-save" role="status">{busy||notice}</div>
  {error&&<p className="creative-review-error" role="alert">{error}</p>}
  {pending?<Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={()=>void run('Recovering upload…',async()=>{await complete(pending.upload);const fresh=await reload();const recovered=await mutate({action:'attach',...pending},fresh.revision);if(!pending.asset)onUploaded?.([pending.upload],recovered);setPending(null);})}>Recover upload</Button>:needsRefresh&&<Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={()=>void run('Reloading media…',async()=>{await reload();})}>Retry media review</Button>}
  {!snapshot&&!error&&<p>Loading media…</p>}
  {snapshot&&!snapshot.uploadsEnabled&&<p className="creative-review-error">Private uploads are unavailable.</p>}
  {archived.length>0&&<details className="creative-review-removed"><summary className="site-native-chevron">Removed {noun}s · {archived.length}</summary>{archived.map(a=><div key={a.id}><span>{currentVersion(a).name}</span>{canEdit&&<Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={()=>void run('Restoring image…',async()=>{await mutate({action:'restore',asset:a.id});choose(a.id);})}>Restore</Button>}</div>)}</details>}
  {asset&&version&&state&&<><div className="media-desk"><div className="media-rail">
   <div className="creative-review-strip" role="group" aria-label="Media order">{visibleAssets.map((a,index)=>{const v=currentVersion(a);return <button type="button" key={a.id} className={asset.id===a.id?'is-selected':''} aria-pressed={asset.id===a.id} onClick={()=>choose(a.id)}>{video?<SquarePlay aria-label={v.name}/>:<img loading="lazy" src={imageUrl(content,v.thumbnail)} alt={v.name}/>}<span>{onSelection?(selectedAssets.includes(a.id)?selectedAssets.indexOf(a.id)+1:'–'):index+1}</span></button>;})}</div>
   {upload}</div>
   <div className="creative-review-toolbar"><div className="media-info"> {onSelection&&<label><input type="checkbox" checked={position>=0} disabled={!editable||selectionLocked} onChange={e=>onSelection(e.target.checked?[...selectedAssets,asset.id]:selectedAssets.filter(id=>id!==asset.id))}/> In post</label>}<span className="creative-review-filename"  title={version.name}>{version.name}</span><label className="media-version"><select aria-label="Media version" value={version.id} disabled={!!busy} onChange={event=>{setVersionId(event.target.value);setPoint(null);setText('');setAnnotating(false);}}>{asset.versions.map((v,index)=><option key={v.id} value={v.id}>v{index+1}{index===asset.versions.length-1?' · Current':''}</option>)}</select></label>
    <div>
    <Button type="button" size="sm" variant="ghost" disabled={!editable||selectionLocked||(onSelection?position<=0:visibleAssets[0].id===asset.id)} aria-label="Move media earlier" onClick={()=>{setSelected(asset.id);move(-1);}}><ArrowLeft size={16}/></Button>
    <Button type="button" size="sm" variant="ghost" disabled={!editable||selectionLocked||(onSelection?position<0||position===selectedAssets.length-1:visibleAssets.at(-1)?.id===asset.id)} aria-label="Move media later" onClick={()=>{setSelected(asset.id);move(1);}}><ArrowRight size={16}/></Button>
    </div></div>
    {canEdit&&<Button type="button" size="sm" variant="outline" disabled={!editable||!canManageAsset||!snapshot?.uploadsEnabled||!!pending} onClick={()=>{replacement.current=asset.id;if(input.current){input.current.multiple=false;input.current.click();}}}><RefreshCw size={15}/>Replace</Button>}
   {canEdit&&<Button type="button" size="sm" variant="ghost" disabled={!editable||selectionLocked||!canManageAsset} onClick={()=>void run('Removing image…',async()=>{await mutate({action:'remove',asset:asset.id});if(position>=0)onSelection?.(selectedAssets.filter(id=>id!==asset.id));choose('');})}><Archive size={15}/>Archive</Button>}
{!projectOnly&&asset&&version&&!video&&<ShareButton records={[{type:"studio.creative",id:content+"/"+asset.id+"/"+version.id}]}/>}
    <Button type="button" variant="ghost" size="sm" aria-expanded={feedback} onClick={()=>{setFeedback(!feedback);setAnnotating(false);}}><MessageCircle size={15}/>Comment ({comments.length})</Button>
   </div>
   <div className={'creative-review-layout'+(feedback?' with-feedback':'')}><div className="creative-review-canvas"><div className={'creative-review-stage'+(annotating?' is-annotating':'')} key={version.id}>
    {video?<video controls preload="metadata" src={imageUrl(content,version.original)} aria-label={version.name}/>:<img src={imageUrl(content,version.preview)} alt={version.name} width={version.width} height={version.height}/>}
    {annotating&&<button type="button" className="creative-review-point-target" aria-label="Place feedback pin on image; Enter places it in the centre" onClick={event=>{const box=event.currentTarget.getBoundingClientRect();setPoint(event.detail===0?{x:.5,y:.5}:{x:(event.clientX-box.left)/box.width,y:(event.clientY-box.top)/box.height});}}/>}
    {comments.map((comment,index)=><button type="button" key={comment.id} className={'creative-review-pin'+(comment.resolved?' is-resolved':'')} style={{left:`${comment.x*100}%`,top:`${comment.y*100}%`}} aria-label={`Feedback ${index+1}: ${comment.text}`} onClick={()=>{setFeedback(true);requestAnimationFrame(()=>document.getElementById('creative-comment-'+comment.id)?.focus());}}>{index+1}</button>)}
    {point&&<span className="creative-review-pin is-draft" style={{left:`${point.x*100}%`,top:`${point.y*100}%`}}>+</span>}
   </div><div className="creative-review-image-actions"><a href={imageUrl(content,version.original)} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>Open original</a></div></div>
   <aside hidden={!feedback} className="creative-review-feedback"><div className="creative-review-actions"><h4>Feedback</h4>{editable&&!video&&<Button type="button" size="sm" variant="ghost" aria-pressed={annotating} onClick={()=>{setAnnotating(!annotating);setPoint(null);}}><MessageCircle size={16}/>{annotating?'Cancel':'Add pin'}</Button>}</div>
    {annotating&&!point&&<p>Click a point on the image.</p>}
    {point&&<div className="creative-review-compose"><textarea autoFocus aria-label="Pinned feedback" maxLength={2000} value={text} onChange={event=>setText(event.target.value)} placeholder="What needs to change?"/><Button type="button" size="sm" disabled={!editable||!text.trim()} onClick={saveFeedback}>Save feedback</Button></div>}
    {!comments.length&&!point&&<p>No feedback on this version.</p>}
    {comments.map((comment,index)=><article tabIndex={-1} id={'creative-comment-'+comment.id} className={comment.resolved?'is-resolved':''} key={comment.id}><strong>{index+1} · {comment.resolved?'Resolved':comment.by}</strong><p>{comment.text}</p><small>{new Date(comment.at).toLocaleString()}</small>{canEdit&&<Button type="button" size="sm" variant="ghost" disabled={!editable} onClick={()=>void run('Saving feedback…',async()=>{await mutate({action:'resolve',comment:comment.id,resolved:!comment.resolved});})}>{comment.resolved?'Reopen':'Resolve'}</Button>}</article>)}
   </aside></div>
   </div>
   <footer className="creative-review-footer"><p>Approval covers the uploaded media and its order.</p>{snapshot?.canApprove&&<Button type="button" size="sm" variant={mediaDone?'outline':'default'} disabled={!editable||mediaDone} title={!creativeApproved(state)&&snapshot.finalApproval?'Approved & scheduled by '+snapshot.finalApproval.by:undefined} onClick={()=>void run('Approving graphics…',async()=>{await mutate({action:'approve'});})}><Check size={16}/>{mediaDone?'Media approved':'Approve media'}</Button>}</footer>
  </>}
 </section>;
}
