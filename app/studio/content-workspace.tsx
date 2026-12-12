'use client';

import {useCallback,useEffect,useId,useImperativeHandle,useRef,useState,type ReactNode,type RefObject} from 'react';
import {Popover,Tabs} from 'radix-ui';
import {FolderOpen,ExternalLink,Maximize2,Minimize2,RefreshCw,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {dateLabel,entries,linkedTasks,value,type Dataset,type Entry,type Field} from '@/lib/studio/model';
import ContentRelations from '@/app/ugc/content-relations';
import RichBrief from './rich-brief';
import {RecordPopupHeader} from './record-popup';
import DestinationVersions,{useDestinationDraft} from './destination-versions';
import MetaPublishing from './meta-publishing';
import {contentReadiness,taskWorkflow} from '@/lib/studio/workflow';
import {taskLate,terminal} from '@/lib/studio/actions';
import {RecordStatus,recordPresentation} from './record-status';
import './content-workspace.css';

export const contentTabs=['Overview','Creative','Publishing','Tasks','Performance'] as const;
export type ContentTab=typeof contentTabs[number];

const platformOf=(name:string)=>/\b(?:FB|Facebook)\b/i.test(name)?'Facebook':/\b(?:IG|Instagram)\b/i.test(name)?'Instagram':/tiktok/i.test(name)?'TikTok':null;
const safeLink=(url:string)=>/^https?:\/\/[^\s]+$/i.test(url);
const isCreative=(name:string)=>/brief|asset|artwork|design|words on|final url|folder|note/i.test(name);
const isPublishing=(name:string)=>/publish|platform|caption|call to action|\bads?\b|advertis|\bpost\b|^mark$|^prior\/status$/i.test(name)||!!platformOf(name);

export function ContentWorkspace({entry,data,fields,form,formRef,tab,onTab,platform,onPlatform,renderField,renderTitle,taskContent,taskNavigation,ownershipContent,onPerformance,title,onSubmit,onSet,canEdit,statusActions,onCreativeBusy,contentDirty=false,onPublishingDirty,destinationSaveRef}:{
 entry:Entry;data:Dataset;fields:Field[];form:Record<string,string>;formRef:RefObject<HTMLFormElement|null>;
 tab:ContentTab;onTab:(tab:ContentTab)=>void;platform:string;onPlatform:(platform:string)=>void;renderField:(field:Field)=>ReactNode;renderTitle:ReactNode;
 taskContent:ReactNode;taskNavigation?:ReactNode;ownershipContent?:ReactNode;onPerformance?:()=>void;title:string;onSubmit:()=>void;
 onSet:(field:string,value:string)=>void;canEdit:boolean;statusActions:ReactNode;onCreativeBusy?:(busy:boolean)=>void;contentDirty?:boolean;onPublishingDirty?:(dirty:boolean)=>void;destinationSaveRef:RefObject<{save:()=>Promise<boolean>}|null>;
}){
 const [destinationVisited,setDestinationVisited]=useState(tab==='Creative'||tab==='Publishing');
 const [publishingVisited,setPublishingVisited]=useState(tab==='Publishing');
 useEffect(()=>{
  if(tab==='Creative'||tab==='Publishing')setDestinationVisited(true);
  if(tab==='Publishing')setPublishingVisited(true);
 },[tab]);
 const draft=useDestinationDraft(entry.record.id,destinationVisited);
 const platformSummary=draft.snapshot?.versions.map(item=>item.account?item.account+' · '+item.channel:item.channel).join(', ') ?? form.Platform;
 const [expanded,setExpanded]=useState<string[]>([]);
 const [publishingBusy,setPublishingBusy]=useState(false);
 const creativeBusy=publishingBusy||draft.assetBusy||draft.busy;
 useEffect(()=>{onCreativeBusy?.(creativeBusy);},[creativeBusy,onCreativeBusy]);
 useEffect(()=>{onPublishingDirty?.(draft.dirty);},[draft.dirty,onPublishingDirty]);
 useImperativeHandle(destinationSaveRef,()=>({save:()=>draft.save()}),[draft.save]);
 const positions=useRef<Partial<Record<ContentTab,number>>>({});


 const scroll=useRef<HTMLDivElement>(null);
 const panelId=useId();
 const production=contentReadiness(data,entry);
 const percent=production.total?Math.round(production.completed/production.total*100):0;
 const progressText=!production.available?'Production tasks unavailable':production.total?`${production.completed}/${production.total} tasks · ${percent}%`:'No production tasks';
 const status=recordPresentation(data,entry);
 const savedStatus=entry.status;
 const displayStatus=production.ready&&!status.quiet&&!/^ready to post$/i.test(savedStatus)?{...status,label:savedStatus||'Not posted',tone:'normal'}:status;
 const linked=linkedTasks(data,entry);
 const overdue=linked.filter(row=>taskLate(data,row)).length;
 const linkedKeys=new Set(linked.map(record=>`Tracker:${record.id}:${record.row}`));
 const blocked=entries(data).filter(task=>linkedKeys.has(task.key)&&!terminal(data,task.status,'Tracker')&&taskWorkflow(data,task).previous.length).length;
 const selectTab=(next:ContentTab)=>{if(creativeBusy)return;positions.current[tab]=scroll.current?.scrollTop||0;onTab(next);requestAnimationFrame(()=>scroll.current?.scrollTo(0,positions.current[next]||0));};
 const publishing=fields.filter(field=>isPublishing(field.name));
 const creative=fields.filter(field=>!publishing.includes(field)&&isCreative(field.name));
 const details=fields.filter(field=>!publishing.includes(field)&&!creative.includes(field)&&!['ID','Creator IDs','UGC Deliverable ID'].includes(field.name));
 const shared=publishing.filter(field=>!platformOf(field.name));
 const isCaption=(field:Field)=>/caption/i.test(field.name);
 const isPromotion=(field:Field)=>/call to action|\bads?\b|advertis/i.test(field.name);
 const additional=[...shared.filter(field=>/^mark$|^prior\/status$/i.test(field.name)),...details];
 const finalUrl=form['Final URL'];
 const isImage=safeLink(finalUrl||'')&&/\.(avif|gif|jpe?g|png|webp)(?:[?#]|$)/i.test(finalUrl);
 const isVideo=safeLink(finalUrl||'')&&/\.(mp4|webm)(?:[?#]|$)/i.test(finalUrl);
 const focusable=(field:Field)=>/brief|caption|note|instruction|words on|description/i.test(field.name)&&!field.id&&!field.formulaControlled;

 const render=(field:Field)=>{
  const id=`${panelId}-${field.column}`;
  const text=form[field.name]||'';
  const open=expanded.includes(field.name);
  const toggle=()=>setExpanded(current=>open?current.filter(name=>name!==field.name):[...current,field.name]);
  const label=field.name==='Brief or Raw Assets Link'?'Creative brief':/^notes?$/i.test(field.name)?'Editorial notes':field.name;
  const rich=field.name==='Brief or Raw Assets Link';
  const canEditField=canEdit&&field.editable;
  if(focusable(field))return <section className="content-field content-field-wide content-card content-prose-card" key={field.name}>
   <header><h4>{label}</h4><div className="content-field-tools">
    <Button type="button" variant="ghost" size="sm" aria-expanded={open} aria-controls={id} onClick={toggle}>{open?<Minimize2/>:<Maximize2/>}{open?'Collapse':'Expand'}</Button>
   </div></header>
   <div id={id} className={open?'content-direct-editor is-expanded':'content-direct-editor'}>{rich?<RichBrief value={text} onChange={next=>onSet(field.name,next)} readOnly={!canEditField}/>:<textarea aria-label={field.name} value={text} readOnly={!canEditField} onChange={event=>onSet(field.name,event.target.value)} placeholder="Nothing added yet."/>}</div>
  </section>;
  return <div className={`content-field${/^(final url)$/i.test(field.name)?' content-field-wide':''}`} key={field.name}>
   {field.name==='Platform'&&field.multiple&&field.options?.length&&canEditField&&!field.formulaControlled
    ?<PlatformPicker options={field.options} current={text} onChange={next=>onSet(field.name,next)}/>
    :renderField(field)}
  </div>;
 };
 const readiness=production.posted||/^published$/i.test(savedStatus)?'Published':/^cancell?ed$/i.test(savedStatus)?'Cancelled':!production.available?'Production status unavailable':!production.total?'No production tasks':production.ready?'Production complete':'Production in progress';
 const link=(label:string,url:string)=>safeLink(url)?<a key={label} href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>{label}</a>:null;
 const assetField=fields.find(field=>field.name==='Final URL');
 const assetEditor=<div className="content-asset-editor">{assetField&&<label className="content-field">Backup folder URL<input type="url" value={finalUrl||''} readOnly={!canEdit||!assetField.editable||assetField.formulaControlled} onChange={event=>onSet(assetField.name,event.target.value)}/></label>}<div className="content-asset-actions">{safeLink(finalUrl||'')?<a href={finalUrl} target="_blank" rel="noopener noreferrer"><FolderOpen size={16}/>Open backup folder<ExternalLink size={14}/></a>:<p className="content-help">Add a backup folder link.</p>}</div></div>;
 const track=production.total>0&&<span className="content-progress-track" role="progressbar" aria-label="Production tasks completed" aria-valuemin={0} aria-valuemax={production.total} aria-valuenow={production.completed}><span style={{width:`${percent}%`}}/></span>;

 return <Tabs.Root className="content-workspace" data-content-section={tab} value={tab} onValueChange={next=>selectTab(next as ContentTab)}>
  <RecordPopupHeader className="content-workspace-header">
   <DialogTitle title={title} aria-label={title||'Untitled content'}>{renderTitle}</DialogTitle>
   <div className="studio-entity-status"><RecordStatus status={displayStatus}/></div>
   <DialogDescription>{entry.record.id||'New content'} · Content{form['Assigned To']?' · '+form['Assigned To']:''}<span className="studio-entity-dates">{form['Publish Date']?dateLabel(form['Publish Date']):'No publish date'}</span>{platformSummary&&<span className="content-platform-meta">{Array.from(new Set(platformSummary.split(','))).map(name=><span key={name.trim()}>{name.trim()}</span>)}</span>}</DialogDescription>
   <button type="button" className={'content-progress-button'+(status.quiet?' content-progress-muted':'')} onClick={()=>selectTab('Tasks')}>
    <span><strong>Production progress</strong><small>{progressText}</small></span>{track}
   </button>
  </RecordPopupHeader>
  <Tabs.List className="content-workspace-tabs popup-nav popup-nav-primary" aria-label="Content workspace">{contentTabs.map(name=><Tabs.Trigger key={name} type="button" value={name} disabled={creativeBusy&&name!==tab}>{name}{name==='Tasks'&&<span>{linked.length}</span>}</Tabs.Trigger>)}</Tabs.List>
  {tab==='Tasks'&&taskNavigation}
  {draft.error&&<p className="studio-error" role="alert">{draft.error}</p>}
  <div ref={scroll} className="content-workspace-scroll">
   <form ref={formRef} noValidate onSubmit={event=>{event.preventDefault();onSubmit();}}>
    <Tabs.Content forceMount value="Overview" data-content-tab="Overview" className="content-workspace-panel">
     <div className="content-overview-grid">
      <section className="content-card">
       <h3>Content details</h3>
       <dl className="content-overview-summary">{[['Project',form.Project],['Assignee',form['Assigned To']],['Assigned by',form['Assigned by']],['Content type',form['Content Type']]].filter(([,text])=>text).map(([label,text])=><div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>
       {link('Backup folder',finalUrl)||<p className="content-help">No backup folder linked.</p>}
      </section>
      <section className="content-card">
       <h3>Publishing readiness</h3>
       <p className="content-readiness">{readiness}</p>
       <p className="content-help">{form['Publish Date']?dateLabel(form['Publish Date']):'No publish date'} · {platformSummary||'No platforms selected'}</p>
       <div className="content-workspace-links">{link('Facebook post',form['FB Post'])}{link('Instagram post',form['IG Post'])}</div>
       <Button type="button" variant="ghost" size="sm" onClick={()=>selectTab('Publishing')}>Review publishing</Button>
      </section>
      <section className="content-card"><h3>Next action</h3><p className="content-help">{production.posted?'Keep published links and performance up to date.':production.ready?'Production is complete. Review the publishing setup.':'Continue creative work and complete outstanding tasks.'}</p><Button type="button" variant="outline" onClick={()=>selectTab(production.posted||production.ready?'Publishing':linked.length?'Tasks':'Creative')}>{production.posted?'Update published post links':production.ready?'Review publishing':linked.length?'Continue production':'Review creative brief'}</Button></section>
      <section className="content-card content-quick-navigation"><h3>Workspace</h3>{(['Creative','Publishing','Tasks','Performance'] as ContentTab[]).map(name=><button type="button" key={name} onClick={()=>selectTab(name)}>{name==='Tasks'?`Linked tasks · ${progressText}`:name==='Creative'?'Creative brief and editorial notes':name==='Publishing'?'Publishing readiness and backup folder':name}</button>)}</section>
     </div>
     {fields.some(field=>field.name==='Creator IDs')&&<div className="content-relations-section"><ContentRelations form={form} onSet={onSet} canEdit={canEdit}/></div>}
    </Tabs.Content>
    <Tabs.Content forceMount value="Creative" data-content-tab="Creative" className="content-workspace-panel">
     {tab==='Creative'&&<DestinationVersions content={entry.record.id} draft={draft} canEdit={canEdit} originalVisualCopy={form['Words on Images/Videos']||''}/>}
     <div className="content-creative-layout"><div className="content-field-grid">{creative.filter(field=>field.name!=='Final URL'&&field.name!=='Words on Images/Videos').map(render)}</div><aside className="content-card content-creative-context"><h3>Backup folder</h3>{isImage?<img src={finalUrl} alt="Final content asset"/>:isVideo?<video controls src={finalUrl}/>:null}{tab!=='Publishing'&&assetEditor}<div className="content-context-divider"/><h3>Content details</h3><dl className="content-overview-summary">{[['Project',form.Project],['Content type',form['Content Type']],['Assigned by',form['Assigned by']]].filter(([,text])=>text).map(([label,text])=><div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl></aside></div>

    </Tabs.Content>
    <Tabs.Content forceMount value="Publishing" data-content-tab="Publishing" className="content-workspace-panel">
     {publishingVisited&&<MetaPublishing active={tab==='Publishing'} content={entry.record.id} publishDate={form['Publish Date']||''} contentDirty={contentDirty} draft={draft} canEdit={canEdit} onBusyChange={setPublishingBusy}/>}
     <section className="content-card"><h3>Publishing setup</h3><p className="content-readiness">{readiness}</p><p className="content-help">{progressText}</p><div className="content-field-grid">{shared.filter(field=>field.name!=='Platform'&&!additional.includes(field)&&!isCaption(field)&&!isPromotion(field)&&!/post|url|link/i.test(field.name)).map(render)}</div></section>
     {shared.some(isPromotion)&&<section className="content-publishing-section"><h3>Promotion</h3><div className="content-field-grid">{shared.filter(isPromotion).map(render)}</div></section>}
     {additional.length>0&&<details className="content-additional"><summary className="site-native-chevron">Additional details</summary><div className="content-field-grid">{additional.filter(field=>!/^prior\/status$/i.test(field.name)).map(render)}</div></details>}
     {publishing.some(field=>isCaption(field)&&form[field.name])&&<details className="content-additional"><summary className="site-native-chevron">Original caption</summary>{publishing.filter(field=>isCaption(field)&&form[field.name]).map(field=><div className="content-direct-editor" key={field.name}><textarea aria-label={'Original '+field.name} value={form[field.name]} readOnly/></div>)}</details>}
     <section className="content-publishing-section"><h3>Backup folder</h3>{tab==='Publishing'&&assetEditor}<div className="content-field-grid">{publishing.filter(field=>/url|link/i.test(field.name)&&!/post/i.test(field.name)).map(render)}</div></section>
     <section className="content-publishing-section"><h3>Publishing status</h3><div className="content-status-actions">{statusActions}</div></section>
     <section className="content-publishing-section"><h3>Published post links</h3><p className="content-help">Add the live post URLs after publishing.</p><div className="content-field-grid">{publishing.filter(field=>!/caption/i.test(field.name)&&!!platformOf(field.name)).map(render)}</div></section>

    </Tabs.Content>
   </form>
   {ownershipContent&&<section hidden={tab!=='Overview'} className="content-ownership-section">{ownershipContent}</section>}
   <Tabs.Content forceMount value="Tasks" className="content-workspace-panel">
    {(overdue>0||blocked>0)&&<p className="content-task-warning">{[overdue&&`${overdue} overdue`,blocked&&`${blocked} waiting on earlier tasks`].filter(Boolean).join(' · ')}</p>}
    {taskContent}
   </Tabs.Content>
   <Tabs.Content value="Performance" className="content-workspace-panel">
    <ContentPerformance entry={entry} data={data} onPerformance={onPerformance}/>
   </Tabs.Content>
  </div>


 </Tabs.Root>;
}

function PlatformPicker({options,current,onChange}:{options:string[];current:string;onChange:(value:string)=>void}){
 const [search,setSearch]=useState('');
 const selected=current.split(',').map(item=>item.trim()).filter(Boolean);
 const toggle=(item:string)=>onChange((selected.includes(item)?selected.filter(value=>value!==item):[...selected,item]).join(', '));
 return <div className="content-platform-picker">
  <span>Platform</span>
  <div className="content-selected-platforms">{selected.map(item=><button type="button" key={item} aria-label={`Remove ${item}`} onClick={()=>toggle(item)}>{item}<X size={12}/></button>)}</div>
  <Popover.Root onOpenChange={open=>{if(!open)setSearch('');}}>
   <Popover.Trigger asChild><Button type="button" variant="outline" size="sm">Add platforms</Button></Popover.Trigger>
   <Popover.Portal><Popover.Content align="start" sideOffset={6} className="content-platform-popover" aria-label="Choose platforms">
    <input type="search" aria-label="Search platforms" placeholder="Search platforms…" value={search} onChange={event=>setSearch(event.target.value)}/>
    <div className="content-platform-options">{options.filter(item=>item.toLowerCase().includes(search.trim().toLowerCase())).map(item=><label key={item}><input type="checkbox" checked={selected.includes(item)} onChange={()=>toggle(item)}/>{item}</label>)}</div>
   </Popover.Content></Popover.Portal>
  </Popover.Root>
 </div>;
}

type PostMetrics={views:number|null;viewers:number|null;interactions:number|null;clicks:number|null;spent:number|null;matched:string[];warnings:string[]};
function ContentPerformance({entry,data,onPerformance}:{entry:Entry;data:Dataset;onPerformance?:()=>void}){
 const [metrics,setMetrics]=useState<PostMetrics|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 const table=data.tables.Planner!;
 const facebookPostLink=value(table,entry.record,'FB Post'),instagramPostLink=value(table,entry.record,'IG Post');
 const linked=!!(facebookPostLink||instagramPostLink);
 const refresh=async()=>{
  setLoading(true);setError('');
  try{
   const response=await fetch('/api/meta/posts',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({posts:[{row:entry.record.row,facebookPostLink,instagramPostLink,publishDate:entry.start,topic:entry.title,caption:value(table,entry.record,'Caption')}]})});
   const payload=await response.json() as {results?:Record<string,PostMetrics>;error?:string};
   const result=payload.results?.[entry.record.row];
   if(!response.ok||!result)throw new Error(payload.error||'Performance could not be loaded.');
   setMetrics(result);
  }catch(reason){setError(reason instanceof Error?reason.message:'Performance could not be loaded.');}
  finally{setLoading(false);}
 };
 return <>
  <h3>Post performance</h3>
  <div className="content-workspace-links">{[['Facebook',facebookPostLink],['Instagram',instagramPostLink]].filter(([,url])=>safeLink(url)).map(([label,url])=><a key={label} href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>{label} post</a>)}</div>
  {!linked?<p className="content-help">No saved post links. Add a link in Publishing and save to look up performance.</p>:<>
   <Button type="button" variant="outline" disabled={loading} onClick={()=>void refresh()}><RefreshCw/>{loading?'Loading…':metrics?'Refresh metrics':'Load metrics'}</Button>
  </>}

  {error&&<p role="alert">{error}</p>}
  {metrics&&(!metrics.matched.length?<p className="content-help">{metrics.warnings[0]||'No matching post performance found.'}</p>:<dl className="content-metrics">
   {([['Views',metrics.views],['Viewers',metrics.viewers],['Interactions',metrics.interactions],['Clicks',metrics.clicks],['Ad spend',metrics.spent]] as const).map(([label,metric])=><div key={label}><dt>{label}</dt><dd>{metric===null?'Unavailable':metric.toLocaleString()}</dd></div>)}
  </dl>)}
 </>;
}
