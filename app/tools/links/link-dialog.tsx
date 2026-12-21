'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {BarChart3,Check,Copy,LoaderCircle,Pencil,Plus,QrCode,TriangleAlert,X} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import type {LinkAssociation} from '@/lib/link-associations';
import {aliasProblem,cleanDestination,finalDestination,normalizeAlias,SHORT_HOST,suggestAlias,UTM_FIELDS,type Category,type ManagedLink,type UtmKey} from '@/lib/links/model';
import {useWords} from './words';

type Draft={name:string;destinationUrl:string;alias:string;categoryId:string;tags:string[];description:string;active:boolean;associationType:string;associationId:string}&Record<UtmKey,string>;
type Change={key:string;label:string;before:string;after:string};
type Revision={id:number;at:string;actor:string;summary:string;before:Record<string,string>;after:Record<string,string>};
export type LibraryData={links:ManagedLink[];categories:Category[];baseUrl:string;unresolved?:number};
const blank=():Draft=>({name:'',destinationUrl:'',alias:'',categoryId:'',tags:[],description:'',active:true,associationType:'none',associationId:'',utmSource:'',utmMedium:'',utmCampaign:'',utmContent:'',utmTerm:''});
const fromLink=(link:ManagedLink):Draft=>({name:link.name,destinationUrl:link.destinationUrl,alias:link.slug,categoryId:link.categoryId,tags:link.tags,description:link.description,active:link.active,associationType:'none',associationId:'',utmSource:link.utmSource,utmMedium:link.utmMedium,utmCampaign:link.utmCampaign,utmContent:link.utmContent,utmTerm:link.utmTerm});
const KIND_LABEL:Record<string,string>={content:'Content',project:'Project','join-tour':'Join tour',exhibition:'Exhibition'};

/** One popup for making a link and for editing one. The short address is chosen once, when the link is made, and stays the same afterwards. */
export default function LinkDialog({link,categories,onClose,onSaved,onShare,onAnalytics}:{link:ManagedLink|null;categories:Category[];onClose:()=>void;onSaved:(data:LibraryData)=>void;onShare:(link:ManagedLink)=>void;onAnalytics:(link:ManagedLink)=>void}){
 const {t,locale}=useWords();
 const [editing,setEditing]=useState<ManagedLink|null>(link),[draft,setDraft]=useState<Draft>(()=>link?fromLink(link):blank()),[start,setStart]=useState<Draft>(()=>link?fromLink(link):blank());
 const [tab,setTab]=useState<'details'|'history'>('details'),[saving,setSaving]=useState(false),[error,setError]=useState(''),[tag,setTag]=useState(''),[made,setMade]=useState<ManagedLink|null>(null),[copied,setCopied]=useState(false);
 const [alias,setAlias]=useState<{state:'idle'|'checking'|'free'|'taken';reason:string}>({state:'idle',reason:''}),[confirm,setConfirm]=useState<Change[]|null>(null),[stale,setStale]=useState<ManagedLink|null>(null),[closing,setClosing]=useState(false);
 const [history,setHistory]=useState<Revision[]|null>(null),[choices,setChoices]=useState<LinkAssociation[]|null>(null),[choicesError,setChoicesError]=useState('');
 const requestId=useRef(crypto.randomUUID());
 const set=(change:Partial<Draft>)=>{setDraft(current=>({...current,...change}));setError('');};
 const dirty=JSON.stringify(draft)!==JSON.stringify(start);
 // The address the person would get if they type nothing: a readable one from the name.
 const suggested=useMemo(()=>suggestAlias(draft.name),[draft.name]),typedAlias=normalizeAlias(draft.alias),shownAlias=editing?editing.slug:typedAlias||suggested;
 const destination=useMemo(()=>{try{return {url:finalDestination(cleanDestination(draft.destinationUrl),draft),problem:''};}catch(reason){return {url:'',problem:draft.destinationUrl.trim()?(reason instanceof Error?reason.message:'Enter a valid URL.'):''};}},[draft]);
 useEffect(()=>{
  // Availability is checked only for an address the person typed; a suggested one is settled by the server when the link is made.
  if(editing||!draft.alias.trim()){setAlias({state:'idle',reason:''});return;}
  const problem=aliasProblem(typedAlias);if(problem){setAlias({state:'taken',reason:problem});return;}
  setAlias({state:'checking',reason:''});const controller=new AbortController();
  const timer=setTimeout(()=>{fetch('/api/links?mode=alias&value='+encodeURIComponent(typedAlias),{cache:'no-store',signal:controller.signal}).then(response=>response.json() as Promise<{available?:boolean;reason?:string}>).then(data=>setAlias(data.available?{state:'free',reason:''}:{state:'taken',reason:data.reason||'That address is already in use.'})).catch(()=>{if(!controller.signal.aborted)setAlias({state:'idle',reason:''});});},350);
  return ()=>{clearTimeout(timer);controller.abort();};
 },[editing,draft.alias,typedAlias]);
 useEffect(()=>{if(tab!=='history'||!editing||history)return;let live=true;fetch(`/api/links/${editing.id}?view=history`,{cache:'no-store'}).then(response=>response.json() as Promise<{history?:Revision[]}>).then(data=>{if(live)setHistory(data.history||[]);}).catch(()=>{if(live)setHistory([]);});return ()=>{live=false;};},[tab,editing,history]);
 function loadChoices(){if(choices||editing)return;setChoicesError('');fetch('/api/links?mode=associations',{cache:'no-store'}).then(async response=>{const data=await response.json() as {choices?:LinkAssociation[];error?:string};if(!response.ok)throw new Error(data.error||'Could not load records');setChoices(data.choices||[]);}).catch(reason=>setChoicesError(reason instanceof Error?reason.message:'Could not load records'));}
 function addTag(){const value=tag.trim().replace(/\s+/g,' ').slice(0,30);if(value&&!draft.tags.some(item=>item.toLowerCase()===value.toLowerCase())&&draft.tags.length<12)set({tags:[...draft.tags,value]});setTag('');}
 function close(){if(saving)return;if(dirty&&!made&&!closing){setClosing(true);return;}onClose();}
 async function save(confirmed=false){
  if(saving)return;
  if(!draft.name.trim()){setError('Add a link name.');return;}
  if(!destination.url){setError(destination.problem||'Add a destination URL.');return;}
  if(!editing&&alias.state==='taken'){setError(alias.reason);return;}
  setSaving(true);setError('');setStale(null);
  try{
   const body=editing?{id:editing.id,revision:editing.revision,confirm:confirmed,name:draft.name,destinationUrl:draft.destinationUrl,categoryId:draft.categoryId,tags:draft.tags,description:draft.description,active:draft.active,...Object.fromEntries(UTM_FIELDS.map(([key])=>[key,draft[key]]))}:{...draft,requestId:requestId.current};
   const response=await fetch('/api/links',{method:editing?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const data=await response.json() as LibraryData&{error?:string;needsConfirm?:boolean;changes?:Change[];latest?:ManagedLink;createdLink?:ManagedLink;saved?:ManagedLink};
   if(response.status===428&&data.needsConfirm){setConfirm(data.changes||[]);return;}
   if(response.status===409&&data.latest){setStale(data.latest);setError(data.error||'This link was changed somewhere else.');return;}
   if(!response.ok)throw new Error(data.error||'Could not save the link');
   setConfirm(null);onSaved(data);
   if(editing){toast.success('Link saved');onClose();}
   else if(data.createdLink)setMade(data.createdLink);
  }catch(reason){setError(reason instanceof Error?reason.message:'Could not save the link');}
  finally{setSaving(false);}
 }
 function another(){requestId.current=crypto.randomUUID();setMade(null);setEditing(null);const next={...blank(),categoryId:draft.categoryId};setDraft(next);setStart(next);setTab('details');}
 async function copy(value:string){try{await navigator.clipboard.writeText(value);setCopied(true);setTimeout(()=>setCopied(false),1800);}catch{toast.error('Could not copy. Select the link and copy it.');}}
 const title=made?t('Link created'):editing?t('Edit link'):t('Create link');
 return <Dialog open onOpenChange={open=>{if(!open)close();}}><DialogContent className="links-dialog links-edit" aria-describedby="links-edit-about" onInteractOutside={event=>{if(dirty&&!made)event.preventDefault();}}>
  <header className="links-dialog-head"><div><DialogTitle>{title}</DialogTitle><DialogDescription id="links-edit-about">{made?made.name:editing?<>go.localalike.com/<b>{editing.slug}</b> · this short address stays the same</>:'Only you can see and manage the links you create.'}</DialogDescription></div></header>
  {made?<>
   <div className="links-dialog-body"><div className="links-made"><span className="links-made-mark"><Check size={20}/></span><div className="links-copy"><input aria-label="Short link" readOnly value={made.shortUrl} onFocus={event=>event.currentTarget.select()}/><Button onClick={()=>void copy(made.shortUrl)}>{copied?<Check/>:<Copy/>}{copied?t('Copied'):t('Copy link')}</Button></div>
    <div className="links-made-actions"><Button variant="outline" onClick={()=>onShare(made)}><QrCode/>{t('Download QR')}</Button><Button variant="outline" onClick={()=>{const link=made;setMade(null);setEditing(link);const next=fromLink(link);setDraft(next);setStart(next);}}><Pencil/>{t('Edit details')}</Button><Button variant="outline" onClick={()=>onAnalytics(made)}><BarChart3/>{t('View analytics')}</Button><Button variant="outline" onClick={another}><Plus/>{t('Create another link')}</Button></div></div></div>
   <footer className="links-dialog-foot"><span/><Button onClick={onClose}>{t('Close')}</Button></footer>
  </>:<form className="links-form-shell" onSubmit={event=>{event.preventDefault();void save();}}>
   {editing&&<div className="links-seg" role="tablist">{(['details','history'] as const).map(value=><button type="button" role="tab" key={value} aria-selected={tab===value} className={tab===value?'active':''} onClick={()=>setTab(value)}>{t(value==='details'?'Details':'History')}</button>)}</div>}
   <div className="links-dialog-body">
    {tab==='history'&&editing?<div className="links-history">{!history?<p className="links-muted">Loading…</p>:!history.length?<p className="links-muted">No destination or tracking changes yet. Changes to where this link goes are listed here with their date.</p>:history.map(entry=><article key={entry.id}><header><strong>{entry.summary||'Change'}</strong><time dateTime={entry.at}>{new Date(entry.at).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'})}</time></header>{Object.keys(entry.after).map(key=><dl key={key}><dt>{key==='destinationUrl'?'Destination':key==='active'?'Public redirect':key==='owner'?'Owner':key.replace('utm','UTM ').toLowerCase().replace('utm','UTM')}</dt><dd><del>{entry.before[key]===undefined?'':String(entry.before[key])||'—'}</del><ins>{String(entry.after[key])||'—'}</ins></dd></dl>)}<footer>{entry.actor}</footer></article>)}</div>
    :<div className="links-form">
     <label className="links-field"><span>{t('Destination URL')}</span><Input type="url" inputMode="url" autoFocus={!editing} placeholder="https://…" value={draft.destinationUrl} aria-invalid={!!destination.problem} onChange={event=>set({destinationUrl:event.target.value})}/>{destination.problem&&<small className="is-problem">{destination.problem}</small>}</label>
     <label className="links-field"><span>{t('Link name')}</span><Input maxLength={160} placeholder="e.g. Local is Calling" value={draft.name} onChange={event=>set({name:event.target.value})}/></label>
     <div className="links-field"><span id="links-alias-label">{t('Custom short URL')}</span>
      {editing?<div className="links-alias is-fixed"><i>{SHORT_HOST}/</i><b>{editing.slug}</b></div>
      :<div className={'links-alias'+(alias.state==='taken'?' is-bad':'')}><i>{SHORT_HOST}/</i><input data-plain aria-labelledby="links-alias-label" maxLength={80} placeholder={suggested||'made for you'} value={draft.alias} onChange={event=>set({alias:event.target.value.toLowerCase().replace(/[^a-z0-9-]/g,'-')})} autoCapitalize="none" autoCorrect="off" spellCheck={false}/>{alias.state==='checking'&&<LoaderCircle size={15} className="links-spin"/>}{alias.state==='free'&&<Check size={15} className="is-good"/>}</div>}
      <small className={alias.state==='taken'?'is-problem':''}>{editing?'Printed QR codes and shared links keep working after any edit.':alias.state==='taken'?alias.reason:alias.state==='free'?'Available. It cannot be changed after the link is created.':draft.alias?'Checking…':suggested?'Leave empty to use '+suggested+'.':'Leave empty and a short code is made for you.'}</small></div>
     <div className="links-form-pair">
      <label className="links-field"><span>{t('Category')}</span><select value={draft.categoryId} onChange={event=>set({categoryId:event.target.value})}><option value="">{t('Uncategorized')}</option>{categories.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <div className="links-field"><span id="links-tags-label">{t('Tags')}</span><div className="links-tags">{draft.tags.map(item=><span key={item}>{item}<button type="button" aria-label={'Remove tag '+item} onClick={()=>set({tags:draft.tags.filter(value=>value!==item)})}><X size={12}/></button></span>)}{draft.tags.length<12&&<input data-plain aria-labelledby="links-tags-label" placeholder={'+ '+t('Add tag')} value={tag} maxLength={30} onChange={event=>setTag(event.target.value)} onBlur={addTag} onKeyDown={event=>{if(event.key==='Enter'||event.key===','){event.preventDefault();addTag();}else if(event.key==='Backspace'&&!tag&&draft.tags.length)set({tags:draft.tags.slice(0,-1)});}}/>}</div></div>
     </div>
     <details className="links-more" open={UTM_FIELDS.some(([key])=>!!start[key])||undefined}><summary>{t('UTM parameters')}<small>{UTM_FIELDS.filter(([key])=>draft[key].trim()).length?UTM_FIELDS.filter(([key])=>draft[key].trim()).length+' set':'optional'}</small></summary><div className="links-utm">{UTM_FIELDS.map(([key,param,label])=><label className="links-field" key={key}><span>{param}</span><Input maxLength={150} placeholder={label==='Source'?'facebook':label==='Medium'?'social':label==='Campaign'?'songkran-2027':'optional'} value={draft[key]} onChange={event=>set({[key]:event.target.value} as Partial<Draft>)}/></label>)}</div></details>
     <details className="links-more" onToggle={event=>{if(event.currentTarget.open)loadChoices();}}><summary>{t('Advanced settings')}</summary><div className="links-advanced">
      <label className="links-field"><span>{t('Description')}</span><textarea rows={2} maxLength={500} value={draft.description} onChange={event=>set({description:event.target.value})}/></label>
      {editing?<><label className="links-check"><input type="checkbox" checked={draft.active} onChange={event=>set({active:event.target.checked})}/>Public short link is on</label>{!draft.active&&<small className="is-problem">When off, {SHORT_HOST}/{editing.slug} stops opening for everyone, including printed QR codes. You will be asked to confirm.</small>}{editing.linkedTo&&<small>Linked to {editing.linkedTo}.</small>}</>
      :<label className="links-field"><span>Link to a record (optional)</span><select value={draft.associationId?draft.associationType+'|'+draft.associationId:''} onChange={event=>{const [type,...rest]=event.target.value.split('|');set(event.target.value?{associationType:type,associationId:rest.join('|')}:{associationType:'none',associationId:''});}}><option value="">{choices?'None':choicesError||'Loading records…'}</option>{(choices||[]).map(item=><option key={item.type+item.id} value={item.type+'|'+item.id}>{KIND_LABEL[item.type]||item.type} · {item.title}</option>)}</select></label>}
     </div></details>
     <div className="links-preview"><span>{t('Preview')}</span><strong>{shownAlias?`https://${SHORT_HOST}/${shownAlias}`:`https://${SHORT_HOST}/…`}</strong>{destination.url&&<small title={destination.url}>→ {destination.url}</small>}</div>
     {confirm&&<div className="links-confirm" role="alertdialog" aria-label="Confirm the redirect change"><p><TriangleAlert size={16}/><strong>This changes where {SHORT_HOST}/{editing?.slug} goes for everyone who already has it.</strong></p>{confirm.filter(change=>change.key==='destinationUrl'||change.key==='active').map(change=><dl key={change.key}><dt>{change.label}</dt><dd><del>{change.key==='active'?(change.before==='true'?'On':'Off'):change.before}</del><ins>{change.key==='active'?(change.after==='true'?'On':'Off'):change.after}</ins></dd></dl>)}<div><Button type="button" variant="outline" size="sm" onClick={()=>setConfirm(null)}>Keep editing</Button><Button type="button" size="sm" disabled={saving} onClick={()=>void save(true)}>Confirm and save</Button></div></div>}
    </div>}
   </div>
   <footer className="links-dialog-foot">
    <span className="links-foot-msg" role={error||closing?'alert':undefined}>{closing?'You have unsaved changes.':error}{stale&&<button type="button" className="links-text-button" onClick={()=>{setEditing(stale);const next=fromLink(stale);setDraft(next);setStart(next);setStale(null);setError('');}}>Load the latest version</button>}</span>
    {closing?<><Button type="button" variant="outline" onClick={()=>setClosing(false)}>Keep editing</Button><Button type="button" variant="destructive" onClick={onClose}>Discard changes</Button></>
    :<><Button type="button" variant="outline" onClick={close}>{t('Cancel')}</Button>{tab==='details'&&<Button type="submit" disabled={saving||!!confirm||(editing?!dirty:false)}>{saving&&<LoaderCircle className="links-spin"/>}{editing?t('Save changes'):t('Create link')}</Button>}</>}
   </footer>
  </form>}
 </DialogContent></Dialog>;
}
