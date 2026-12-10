'use client';
import {useEffect,useImperativeHandle,useState,type Ref} from 'react';
import './project-creators.css';
import {Button} from '@/components/ui/button';
import {projectCreators,creatorContent,verifiedSummary} from '@/lib/ugc/integration';
import type {ProjectSectionSave} from '@/lib/studio/project-section-save';
import {useIntegration} from './use-integration';
import CreatorEditor from './creator-editor';
import CollaborationDetail from './collaboration-detail';
import {ugcRead} from './client';
import type {UGCCapabilities} from '@/lib/ugc/server';
type Linked={revision:number;ids:string[];creators:{id:string;name:string}[];canEdit:boolean};
export default function ProjectCreators({projectId,kind='Projects',onContent,onDirtyChange,saveRef,disabled=false}:{projectId:string;kind?:string;onContent:(id?:string,creatorId?:string)=>void;onDirtyChange?:(dirty:boolean)=>void;saveRef?:Ref<ProjectSectionSave>;disabled?:boolean}){
 const {data,error:integrationError,refresh}=useIntegration();const [selected,setSelected]=useState(''),[query,setQuery]=useState(''),[linked,setLinked]=useState<Linked|null>(null),[ids,setIds]=useState<string[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [creating,setCreating]=useState(false),[notice,setNotice]=useState('');
 const [creator,setCreator]=useState(''),[collab,setCollab]=useState(''),[rights,setRights]=useState<UGCCapabilities['permissions']|null>(null);
 const url='/api/studio/project-creators?'+new URLSearchParams({project:projectId,kind});
 const dirty=!!linked&&(JSON.stringify(ids)!==JSON.stringify(linked.ids)||!!selected);
 useEffect(()=>{let active=true;setLinked(null);setError('');fetch(url,{cache:'no-store'}).then(async r=>{const b=await r.json() as Linked&{error?:string};if(!r.ok)throw Error(b.error);if(active){setLinked(b);setIds(b.ids);}}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Could not load creators.');});return()=>{active=false;};},[url]);
 useEffect(()=>{onDirtyChange?.(dirty||busy||creating);},[dirty,busy,creating,onDirtyChange]);
 async function save(){if(!dirty)return;if(!linked||busy)throw Error('Wait for creators to finish loading.');setBusy(true);setError('');try{const next=[...new Set([...ids,...(selected?[selected]:[])])];const r=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:linked.revision,ids:next})}),b=await r.json() as {revision:number;error?:string};if(!r.ok)throw Error(b.error);setLinked({...linked,revision:b.revision,ids:next});setIds(next);setSelected('');}catch(e){setError(e instanceof Error?e.message:'Could not save creators.');throw e;}finally{setBusy(false);}}
 useImperativeHandle(saveRef,()=>({save}));
 const related=data?projectCreators(data,projectId):[],creators=[...related,...(linked?.creators||[]).filter(c=>ids.includes(c.id)&&!related.some(r=>r.id===c.id)),...ids.filter(id=>!related.some(r=>r.id===id)&&!linked?.creators.some(c=>c.id===id)).map(id=>({id,name:'Unavailable creator'}))];
 const content=data?.content.filter(c=>c.projectId===projectId)||[],collaborations=data?.collaborations.filter(c=>c.projectId===projectId)||[],deliverables=data?.deliverables.filter(d=>collaborations.some(c=>c.id===d.collaborationId))||[],summary=data?verifiedSummary(data,content.map(c=>c.id)):null;
 async function creatorRegistered(saved?:unknown){
  setCreating(false);setNotice('Creator registered. Choose Link creator to add them to this project.');setBusy(true);setError('');
  try{const r=await fetch(url,{cache:'no-store'}),b=await r.json() as Linked&{error?:string};if(!r.ok)throw Error(b.error||'Creator directory could not refresh.');
   // Refresh choices only: retain the original revision and any unsaved project links.
   setLinked(current=>current?{...current,creators:b.creators}:b);
   const id=saved&&typeof saved==='object'?String((saved as Record<string,unknown>)['Creator ID']||''):'';
   if(id&&b.creators.some(c=>c.id===id)){setQuery('');setSelected(id);}void refresh();
  }catch(e){setError(e instanceof Error?e.message:'Creator registered, but the directory could not refresh. Reopen Creators to load it.');}finally{setBusy(false);}
 }
 return <div className="ugc-project-creators" aria-label="Project creators">
  {error&&<p className="studio-error" role="alert">{error}</p>}{notice&&<p className="content-help" role="status">{notice}</p>}{!linked&&!error&&<p role="status">Loading project creators…</p>}
  {linked?.canEdit&&<div className="ugc-creator-toolbar" aria-label="Link project creator">
   <label htmlFor={'creator-search-'+projectId}>Creator</label><input id={'creator-search-'+projectId} aria-label="Find creator for project" value={query} placeholder="Search creators…" disabled={disabled||busy} onChange={e=>setQuery(e.target.value)}/>
   <select aria-label="Creator for project" value={selected} disabled={disabled||busy} onChange={e=>setSelected(e.target.value)}><option value="">Choose a creator…</option>{linked.creators.filter(c=>!ids.includes(c.id)&&(c.id===selected||c.name.toLowerCase().includes(query.toLowerCase()))).map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select>
   <Button type="button" variant="outline" disabled={disabled||busy||!selected} onClick={()=>{setIds(current=>[...new Set([...current,selected])]);setSelected('');setNotice('');}}>Link creator</Button><span className="ugc-creator-or">or</span><Button type="button" variant="outline" disabled={disabled||busy} onClick={()=>setCreating(true)}>Add new creator</Button>
  </div>}
  <div className="ugc-creator-summary"><p className="content-help">{creators.length} creators · {content.filter(c=>c.creatorIds.length||c.deliverableId).length} linked content{dirty?' · Unsaved changes':''}</p>{summary&&summary.deliverables>0&&<p className="content-help">Verified external creator views: {summary.views===null?'Not reported':summary.views.toLocaleString()}</p>}</div>
  <div className="ugc-creator-list">{creators.map(c=>{
   const items=data?creatorContent(data,c.id).filter(item=>item.projectId===projectId):[],published=items.filter(item=>/^(posted|published|completed|done)$/i.test(item.status.trim())).length;
   return <section className="ugc-project-creator-row" key={c.id} aria-label={'Creator '+c.name}>
    <div className="ugc-project-creator-main"><div className="ugc-project-creator-name"><Button type="button" variant="ghost" onClick={()=>setCreator(c.id)}>{c.name}</Button>{!ids.includes(c.id)&&<small className="content-help">Linked through content or collaboration</small>}</div>
     <div className="ugc-creator-progress"><span>{!data?'Progress unavailable':items.length?published+' / '+items.length+' published':'No linked content'}</span><div className="ugc-creator-meter" role="progressbar" aria-label={'Published content for '+c.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={data&&items.length?Math.round(published/items.length*100):undefined} aria-valuetext={!data?'Progress unavailable':items.length?published+' of '+items.length+' published':'No linked content'}><i style={{width:items.length?published/items.length*100+'%':'0%'}}/></div></div>
     <div className="ugc-creator-row-actions">{linked?.canEdit&&<Button type="button" variant="ghost" disabled={disabled||busy||!ids.includes(c.id)} title={ids.includes(c.id)?'Unlink this direct project relationship':'Linked through content or collaboration'} onClick={()=>setIds(current=>current.filter(id=>id!==c.id))}>Unlink</Button>}{data?.capabilities.creatorLinks&&<Button type="button" variant="outline" disabled={disabled||busy} onClick={()=>onContent(undefined,c.id)}>Create content</Button>}</div></div>
    {(items.length>0||collaborations.some(item=>item.creatorId===c.id))&&<details className="ugc-creator-content"><summary className="site-native-chevron">Content and collaborations</summary>{items.map(item=><button className="ugc-recent" type="button" key={item.id} onClick={()=>onContent(item.id)}><span>{item.title}<small>{item.status} · {item.date||'Unscheduled'}</small></span></button>)}{collaborations.filter(item=>item.creatorId===c.id).map(item=><Button type="button" variant="ghost" key={item.id} onClick={()=>{void ugcRead<UGCCapabilities>('getCapabilities').then(cap=>{setRights(cap.permissions);setCollab(item.id);}).catch(e=>setError(e instanceof Error?e.message:'Could not open collaboration.'));}}>{item.name} · {item.status}</Button>)}</details>}
   </section>;
  })}{linked&&!creators.length&&<p className="content-help">Link a creator directly. No content or task needed.</p>}</div>
  {integrationError&&<p className="content-help">Content connections are temporarily unavailable. Direct project links are shown above.</p>}
  {creating&&<CreatorEditor canEdit={!!linked?.canEdit} onClose={()=>setCreating(false)} onSaved={saved=>void creatorRegistered(saved)}/>}
  {creator&&<CreatorEditor record={{'Creator ID':creator,'Creator Name':creators.find(c=>c.id===creator)?.name||creator}} canEdit={false} onClose={()=>setCreator('')} onSaved={()=>setCreator('')}/>}{collab&&rights&&<CollaborationDetail id={collab} rights={rights} canEdit={!!rights.marketing} guidelines={[]} onClose={()=>setCollab('')} onChanged={()=>{}}/>}
 </div>;
}
