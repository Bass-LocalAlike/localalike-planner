'use client';

import {useId,useRef,useState,type ReactNode,type RefObject} from 'react';
import {Popover,Tabs} from 'radix-ui';
import {Clipboard,ExternalLink,Maximize2,Minimize2,RefreshCw,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {dateLabel,entries,linkedTasks,value,type Dataset,type Entry,type Field} from '@/lib/studio/model';
import {contentReadiness,taskWorkflow} from '@/lib/studio/workflow';
import {taskLate,terminal} from '@/lib/studio/actions';
import {RecordStatus,recordPresentation} from './record-status';
import './content-workspace.css';

export const contentTabs=['Overview','Creative','Publishing','Tasks','Performance'] as const;
export type ContentTab=typeof contentTabs[number];

const platformOf=(name:string)=>/\b(?:FB|Facebook)\b/i.test(name)?'Facebook':/\b(?:IG|Instagram)\b/i.test(name)?'Instagram':null;
const safeLink=(url:string)=>/^https?:\/\/[^\s]+$/i.test(url);
const isCreative=(name:string)=>/brief|asset|artwork|design|words on|final url|folder|note/i.test(name);
const isPublishing=(name:string)=>/publish|platform|caption|call to action|\bads?\b|advertis|\bpost\b|^mark$|^prior\/status$/i.test(name)||!!platformOf(name);

export function ContentWorkspace({entry,data,fields,form,formRef,tab,onTab,platform,onPlatform,renderField,renderTitle,taskContent,onPerformance,title,onSubmit,onSet,canEdit}:{
 entry:Entry;data:Dataset;fields:Field[];form:Record<string,string>;formRef:RefObject<HTMLFormElement|null>;
 tab:ContentTab;onTab:(tab:ContentTab)=>void;platform:string;onPlatform:(platform:string)=>void;renderField:(field:Field)=>ReactNode;renderTitle:ReactNode;
 taskContent:ReactNode;onPerformance?:()=>void;title:string;onSubmit:()=>void;
 onSet:(field:string,value:string)=>void;canEdit:boolean;
}){
 const [expanded,setExpanded]=useState<string[]>([]);
 const [copyNote,setCopyNote]=useState('');
 const [preview,setPreview]=useState(false);
 const [showNotes,setShowNotes]=useState(false);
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
 const selectTab=(next:ContentTab)=>{onTab(next);scroll.current?.scrollTo(0,0);};
 const publishing=fields.filter(field=>isPublishing(field.name));
 const creative=fields.filter(field=>!publishing.includes(field)&&isCreative(field.name));
 const details=fields.filter(field=>!publishing.includes(field)&&!creative.includes(field)&&field.name!=='ID');
 const shared=publishing.filter(field=>!platformOf(field.name));
 const isCaption=(field:Field)=>/caption/i.test(field.name);
 const isPromotion=(field:Field)=>/call to action|\bads?\b|advertis/i.test(field.name);
 const additional=[...shared.filter(field=>/^mark$|^prior\/status$/i.test(field.name)),...details];
 const platforms=['Instagram','Facebook'].filter(name=>publishing.some(field=>platformOf(field.name)===name)||form.Platform?.toLowerCase().includes(name.toLowerCase()));
 const selectedPlatform=platforms.includes(platform)?platform:platforms[0]||'';
 const captionField=publishing.find(field=>platformOf(field.name)===selectedPlatform&&/caption/i.test(field.name))?.name||'Caption';
 const finalUrl=form['Final URL'];
 const isImage=safeLink(finalUrl||'')&&/\.(avif|gif|jpe?g|png|webp)(?:[?#]|$)/i.test(finalUrl);
 const isVideo=safeLink(finalUrl||'')&&/\.(mp4|webm)(?:[?#]|$)/i.test(finalUrl);
 const focusable=(field:Field)=>/brief|caption|note|instruction|words on|description/i.test(field.name)&&!field.id&&!field.formulaControlled;
 const render=(field:Field)=>{
  const open=expanded.includes(field.name);
  const id=`${panelId}-${field.column}`;
  return <div className={`content-field${focusable(field)?' content-field-wide content-field-long':''}${/^(final url|FB Post|IG Post)$/i.test(field.name)?' content-field-wide':''}${open?' content-field-expanded':''}`} key={field.name}>
   <div id={id}>{field.name==='Platform'&&field.multiple&&field.options?.length&&canEdit&&field.editable&&!field.formulaControlled
    ?<PlatformPicker options={field.options} current={form[field.name]||''} onChange={next=>onSet(field.name,next)}/>
    :renderField(field)}</div>
   {focusable(field)&&<div className="content-field-tools">
    <Button type="button" variant="ghost" size="sm" aria-expanded={open} aria-controls={id} onMouseDown={event=>event.preventDefault()} onClick={()=>setExpanded(current=>open?current.filter(name=>name!==field.name):[...current,field.name])}>{open?<Minimize2/>:<Maximize2/>}{open?'Collapse':'Expand'}</Button>
    <Button type="button" variant="ghost" size="sm" disabled={!form[field.name]} onClick={()=>void navigator.clipboard.writeText(form[field.name]).then(()=>setCopyNote('Copied'),()=>setCopyNote('Clipboard unavailable'))}><Clipboard/>Copy</Button>
   </div>}
  </div>;
 };
 const link=(label:string,url:string)=>safeLink(url)?<a key={label} href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>{label}</a>:null;
 const track=production.total>0&&<span className="content-progress-track" role="progressbar" aria-label="Production tasks completed" aria-valuemin={0} aria-valuemax={production.total} aria-valuenow={production.completed}><span style={{width:`${percent}%`}}/></span>;

 return <Tabs.Root className="content-workspace" value={tab} onValueChange={next=>selectTab(next as ContentTab)}>
  <DialogHeader className="content-workspace-header">
   <DialogDescription>{entry.record.id} · Edit Content</DialogDescription>
   <DialogTitle title={title}>{title||'Untitled content'}</DialogTitle>
   <div className="content-workspace-meta"><RecordStatus status={displayStatus}/><span>{form['Publish Date']?dateLabel(form['Publish Date']):'No publish date'}</span>{form.Platform&&<span>{form.Platform}</span>}</div>
   <button type="button" className={'content-progress-button'+(status.quiet?' content-progress-muted':'')} onClick={()=>selectTab('Tasks')}>
    <span><strong>Production progress</strong><small>{progressText}</small></span>{track}
   </button>
  </DialogHeader>
  <Tabs.List className="content-workspace-tabs" aria-label="Content workspace">{contentTabs.map(name=><Tabs.Trigger key={name} type="button" value={name}>{name}{name==='Tasks'&&<span>{linked.length}</span>}</Tabs.Trigger>)}</Tabs.List>
  <div ref={scroll} className="content-workspace-scroll">
   <form ref={formRef} noValidate onSubmit={event=>{event.preventDefault();onSubmit();}}>
    <Tabs.Content forceMount value="Overview" data-content-tab="Overview" className="content-workspace-panel">
     {(form.Project||form['Assigned To']||form['Assigned by']||form['Content Type'])&&<dl className="content-overview-summary">{[['Project',form.Project],['Assignee',form['Assigned To']],['Assigned by',form['Assigned by']],['Content type',form['Content Type']]].filter(([,text])=>text).map(([label,text])=><div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>}
     <div className="content-workspace-links">{link('Final assets',finalUrl)}{link('Facebook post',form['FB Post'])}{link('Instagram post',form['IG Post'])}</div>
     {(overdue>0||blocked>0)&&<p className="content-task-warning">{[overdue&&`${overdue} overdue`,blocked&&`${blocked} blocked`].filter(Boolean).join(' · ')}</p>}
     <div className="content-workspace-links">
      <Button type="button" variant="outline" size="sm" onClick={()=>selectTab('Creative')}>Open creative brief</Button>
      <Button type="button" variant="outline" size="sm" onClick={()=>selectTab('Publishing')}>Review publishing</Button>
      <Button type="button" variant="outline" size="sm" onClick={()=>selectTab('Tasks')}>View linked tasks ({linked.length})</Button>
     </div>
     {form.Note&&<section className="content-note">
      <h3>Notes</h3>
      <p id={panelId+'-notes'} className={showNotes?'':'content-note-preview'}>{form.Note}</p>
      <Button type="button" variant="ghost" size="sm" aria-expanded={showNotes} aria-controls={panelId+'-notes'} onClick={()=>setShowNotes(!showNotes)}>{showNotes?'Show less':'Read more'}</Button>
     </section>}
    </Tabs.Content>
    <Tabs.Content forceMount value="Creative" data-content-tab="Creative" className="content-workspace-panel">
     {renderTitle}<h3>Creative brief and assets</h3><div className="content-field-grid">{creative.map(render)}</div>
    </Tabs.Content>
    <Tabs.Content forceMount value="Publishing" data-content-tab="Publishing" className="content-workspace-panel">
     <h3>Publishing setup</h3><div className="content-field-grid">{shared.filter(field=>!additional.includes(field)&&!isCaption(field)&&!isPromotion(field)).map(render)}</div>
     {!!platforms.length&&<Tabs.Root value={selectedPlatform} onValueChange={onPlatform}>
      <Tabs.List className="content-platform-tabs" aria-label="Publishing platform">{platforms.map(name=><Tabs.Trigger type="button" value={name} key={name}>{name}</Tabs.Trigger>)}</Tabs.List>
      {platforms.map(name=><Tabs.Content forceMount key={name} value={name} className="content-platform-panel" data-content-platform={name}>
       <div className="content-field-grid">{publishing.filter(field=>platformOf(field.name)===name).map(render)}</div>
       {captionField==='Caption'&&<p className="content-help">This platform uses the shared caption.</p>}
      </Tabs.Content>)}
     </Tabs.Root>}
     <section className="content-publishing-section">
      <div className="content-field-grid">{shared.filter(isCaption).map(render)}</div>
     <Button type="button" variant="outline" aria-expanded={preview} aria-controls={panelId} onClick={()=>setPreview(!preview)}>{preview?'Hide preview':'Preview caption'}</Button>
     {preview&&<section id={panelId} className="content-caption-preview">
      <h3>{selectedPlatform||'Shared'} caption preview</h3><p className="content-help">Draft preview</p>
      {isImage?<img src={finalUrl} alt="Saved final asset"/>:isVideo?<video controls src={finalUrl}/>:link('Open final assets',finalUrl)||<p>No previewable asset linked.</p>}
      <p className="content-caption-text">{form[captionField]||'No caption entered.'}</p>
     </section>}
     </section>
     {shared.some(isPromotion)&&<section className="content-publishing-section"><h3>Promotion</h3><div className="content-field-grid">{shared.filter(isPromotion).map(render)}</div></section>}
     {additional.length>0&&<details className="content-additional"><summary>Additional details</summary><div className="content-field-grid">{additional.map(render)}</div></details>}
    </Tabs.Content>
   </form>
   <Tabs.Content forceMount value="Tasks" className="content-workspace-panel">
    <h3>Production breakdown</h3><p>{progressText} · {linked.length} linked in total</p>
    {(overdue>0||blocked>0)&&<p className="content-task-warning">{overdue} overdue · {blocked} blocked</p>}
    {taskContent}
   </Tabs.Content>
   <Tabs.Content value="Performance" className="content-workspace-panel">
    <ContentPerformance entry={entry} data={data} onPerformance={onPerformance}/>
   </Tabs.Content>
  </div>
  <span className="sr-only" role="status">{copyNote}</span>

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
  {onPerformance&&<Button type="button" variant="ghost" onClick={onPerformance}>View Performance report</Button>}
  {error&&<p role="alert">{error}</p>}
  {metrics&&(!metrics.matched.length?<p className="content-help">{metrics.warnings[0]||'No matching post performance found.'}</p>:<dl className="content-metrics">
   {([['Views',metrics.views],['Viewers',metrics.viewers],['Interactions',metrics.interactions],['Clicks',metrics.clicks],['Ad spend',metrics.spent]] as const).map(([label,metric])=><div key={label}><dt>{label}</dt><dd>{metric===null?'Unavailable':metric.toLocaleString()}</dd></div>)}
  </dl>)}
 </>;
}
