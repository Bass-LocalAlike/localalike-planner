'use client';

import {useCallback,useEffect,useId,useImperativeHandle,useRef,useState,type ReactNode,type RefObject} from 'react';
import {directDestination} from '@/lib/studio/destinations';
import {bangkokDay,contentPlan,planStates} from '@/lib/studio/content-plan';
import {bangkokLabel,milestones,nextDeadline,publishedCount,recalculate,type DeadlineRule} from '@/lib/studio/publishing-schedule';
import {TaskDeadlineContext,destinationName} from './publishing-schedule';
import {Tabs} from 'radix-ui';
import {FolderOpen,ExternalLink,Maximize2,Minimize2,RefreshCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {dateLabel,entries,isoDate,linkedTasks,value,type Dataset,type Entry,type Field} from '@/lib/studio/model';
import ContentRelations from '@/app/ugc/content-relations';
import RichBrief from './rich-brief';
import {RecordPopupHeader} from './record-popup';
import DestinationVersions,{useDestinationDraft} from './destination-versions';
import MetaPublishing from './meta-publishing';
import {contentReadiness,taskWorkflow} from '@/lib/studio/workflow';
import {taskLate,terminal,todayInBangkok,writeStudio} from '@/lib/studio/actions';
import {RecordStatus,recordPresentation} from './record-status';
import './content-workspace.css';

export const contentTabs=['Overview','Creative','Tasks','Creators','Performance'] as const;
export type ContentTab=typeof contentTabs[number];

const platformOf=(name:string)=>/\b(?:FB|Facebook)\b/i.test(name)?'Facebook':/\b(?:IG|Instagram)\b/i.test(name)?'Instagram':/tiktok/i.test(name)?'TikTok':null;
const safeLink=(url:string)=>/^https?:\/\/[^\s]+$/i.test(url);
const isCreative=(name:string)=>/brief|asset|artwork|design|words on|final url|folder|note/i.test(name);
const isPublishing=(name:string)=>/publish|platform|caption|call to action|\bads?\b|advertis|\bpost\b|^mark$|^prior\/status$/i.test(name)||!!platformOf(name);

export function ContentWorkspace({entry,data,fields,form,formRef,tab,onTab,renderField,renderTitle,taskContent,taskNavigation,ownershipContent,onPerformance,title,onSubmit,onSet,canEdit,onCreativeBusy,contentDirty=false,onPublishingDirty,onApproval,destinationSaveRef,destination,canEditTasks=false,onTasksSaved}:{
 destination?:string;canEditTasks?:boolean;onTasksSaved?:()=>void|Promise<void>;
 entry:Entry;data:Dataset;fields:Field[];form:Record<string,string>;formRef:RefObject<HTMLFormElement|null>;
 tab:ContentTab;onTab:(tab:ContentTab)=>void;renderField:(field:Field)=>ReactNode;renderTitle:ReactNode;
 taskContent:ReactNode;taskNavigation?:ReactNode;ownershipContent?:ReactNode;onPerformance?:()=>void;title:string;onSubmit:()=>void;
 onSet:(field:string,value:string)=>void;canEdit:boolean;onCreativeBusy?:(busy:boolean)=>void;contentDirty?:boolean;onPublishingDirty?:(dirty:boolean)=>void;onApproval:(prompt:string)=>void;destinationSaveRef:RefObject<{save:()=>Promise<boolean>;approve:()=>Promise<boolean>}|null>;
}){

 const scoped='projectOnly' in data && !!data.projectOnly;const grantHidesKpis=(data as {projectGrant?:{levels:Record<string,string>}}).projectGrant?.levels.kpis==='hide';
 const [now,setNow]=useState(Date.now);
 const draft=useDestinationDraft(entry.record.id,!!entry.record.id);
 useEffect(()=>{
  if(!draft.snapshot)return;
  draft.setVersions(current=>current.map((item,index)=>{
   const field=item.channel==='Facebook'?'FB Post':item.channel==='Instagram'?'IG Post':'';
   const first=current.findIndex(other=>other.channel===item.channel)===index;
   return first&&field&&!item.liveUrl&&item.manualPosted===undefined&&safeLink(form[field]||'')?{...item,liveUrl:form[field],manualPosted:true}:item;
  }));
 },[draft.snapshot]);
 const [jobs,setScheduled]=useState<{id:string;at:number;status:string;approved?:number}[]>();
 const scheduled=Object.fromEntries([...(jobs||[])].reverse().map(j=>[j.id,j.at]));
 // The server's saved plan evaluation (approval, tasks, checks, job) for each auto-publish destination. Every
 // recalculation below keeps it, so this card always agrees with the Tasks tab, My Approvals and the calendar.
 const serverStates=planStates(entry.record.plan?.posts??entry.record.unscheduledPosts);
 const alerts=jobs&&draft.snapshot?contentPlan(draft.snapshot.versions,jobs,draft.snapshot.creative.revision,serverStates).alerts:entry.record.plan?.alerts;
 // The content deadline is the earliest publishing time still owed; once every destination is published it stays on the first.
 const planned=draft.versions.filter(v=>scheduled[v.id]||v.plannedAt).map(v=>({at:(scheduled[v.id]||v.plannedAt)!,posted:!!(v.liveUrl||v.manualPosted)||!!jobs?.some(j=>j.id===v.id&&j.status==='published')})).sort((a,b)=>a.at-b.at);
 const owedAt=(planned.find(p=>!p.posted)||planned[0])?.at;
 const firstDay=owedAt?bangkokDay(owedAt):'';
 const [missingDestination,setMissingDestination]=useState(false);
 useEffect(()=>{
  if(!draft.snapshot||!destination)return;
  const found=draft.snapshot.versions.some(v=>v.id===destination);
  if(found)draft.setSelected(destination);
  setMissingDestination(!found);
 },[!!draft.snapshot,destination]);
 useEffect(()=>{
  const next=alerts?.map(a=>a.at).filter(at=>at>now).sort((a,b)=>a-b)[0];
  if(next){const t=setTimeout(()=>setNow(Date.now()),Math.min(2147483000,Math.max(0,next-Date.now()+10)));return()=>clearTimeout(t);}
 },[entry.record.plan,now,jobs,draft.snapshot]);
 useEffect(()=>{
  if(jobs&&draft.dirty&&canEdit&&fields.some(f=>f.name==='Publish Date'&&f.editable&&!f.formulaControlled)&&firstDay!==(form['Publish Date']||'')&&(firstDay||draft.snapshot?.versions.some(v=>v.plannedAt)))onSet('Publish Date',firstDay);
 },[firstDay,draft.dirty,!!jobs]);
 const platformSummary=draft.versions.map(item=>item.account?item.account+' · '+item.channel:item.channel).join(', ')||form.Platform;
 const [expanded,setExpanded]=useState<string[]>([]);
 const [publishingBusy,setPublishingBusy]=useState(false);
 const creativeBusy=publishingBusy||draft.assetBusy||draft.busy;
 useEffect(()=>{onCreativeBusy?.(creativeBusy);},[creativeBusy,onCreativeBusy]);
 useEffect(()=>{onPublishingDirty?.(draft.dirty);},[draft.dirty,onPublishingDirty]);

 const positions=useRef<Partial<Record<ContentTab,number>>>({});


 const scroll=useRef<HTMLDivElement>(null);
 const panelId=useId();
 const production=contentReadiness(data,entry);
 const percent=production.total?Math.round(production.completed/production.total*100):0;
 const progressText=!production.available?'Production tasks unavailable':production.total?`${production.completed}/${production.total} tasks · ${percent}%`:'No production tasks';
 const status=recordPresentation(data,entry);
 const savedStatus=entry.status;
 const [canPublish,setCanPublish]=useState(false);
 const current=draft.current;
 const versionChanged=(v:typeof current)=>JSON.stringify(v)!==JSON.stringify(draft.snapshot?.versions.find(s=>s.id===v.id));
 // An unsaved change to an approved package reads as needing a new approval until it is saved and re-checked.
 const previewStates=new Map([...serverStates].map(([id,state])=>{const v=draft.versions.find(item=>item.id===id);return [id,v&&versionChanged(v)&&!['published','publishing','cancelled'].includes(state.status)?{...state,status:'awaiting_approval',blockers:[{kind:'approval' as const,label:'Approval invalidated: unsaved changes'}]}:state];}));
 const preview=draft.snapshot?contentPlan(draft.versions.map(v=>versionChanged(v)?{...v,approvedRevision:undefined}:v),jobs||[],draft.snapshot.creative.revision,previewStates):null;
 const displayStatus=preview?recordPresentation(data,{...entry,record:{...entry.record,plan:preview}}):status;
 const eligible=canPublish&&production.available&&production.ready&&draft.snapshot?.canApprove&&draft.snapshot.writable&&
  !['cancelled','done'].includes(status.tone)&&current&&directDestination(current)&&current.caption.trim()&&current.assets.length&&
  !current.manualPosted&&!current.liveUrl&&jobs&&!jobs.some(j=>j.id===current.id)&&
  (versionChanged(current)||current.approvedRevision!==draft.snapshot.creative.revision||!!current.plannedAt);
 const prompt=eligible?'Approve shared media and '+current.channel+' · '+current.account+
  (current.plannedAt?' for automatic posting on '+new Date(current.plannedAt).toLocaleString('en-GB',{timeZone:'Asia/Bangkok'})+' Bangkok time?':' for auto-post? No time selected. This will not schedule a post.'):'';
 useEffect(()=>onApproval(prompt),[prompt,onApproval]);
 useImperativeHandle(destinationSaveRef,()=>({save:()=>draft.save(),approve:()=>eligible?draft.save(current.id,false,true):Promise.resolve(false)}));

 const linked=linkedTasks(data,entry);
 const overdue=linked.filter(row=>taskLate(data,row)).length;
 const linkedKeys=new Set(linked.map(record=>`Tracker:${record.id}:${record.row}`));
 const cancelled=/^cancell?ed$/i.test(savedStatus.trim());
 const tasksReady=!production.available||!production.total?undefined:production.ready||production.posted;
 const livePosts=preview?.posts??entry.record.plan?.posts??entry.record.unscheduledPosts;
 const schedule=milestones(livePosts,now,{tasksReady,cancelled});
 const owed=nextDeadline(livePosts,cancelled);
 const published=publishedCount(schedule);
 // Task deadline rules are checked against the saved schedule only, never against unsaved edits.
 const savedPosts=!scoped&&draft.snapshot&&jobs?contentPlan(draft.snapshot.versions,jobs,draft.snapshot.creative.revision,serverStates).posts:undefined;
 const savedSchedule=milestones(savedPosts,now,{cancelled});
 const [deadlines,setDeadlines]=useState<{rules:DeadlineRule[];writable:boolean}>();
 const [ruleBusy,setRuleBusy]=useState(''),[ruleError,setRuleError]=useState(''),[ruleVersion,setRuleVersion]=useState(0);
 const [applying,setApplying]=useState(false);
 // A schedule change that lands while dates are being written is picked up once the writes finish.
 const again=useRef(false);
 const [moved,setMoved]=useState<ReturnType<typeof recalculate>['changes']>([]);
 useEffect(()=>{
  if(!entry.record.id||scoped)return;
  const abort=new AbortController();
  fetch('/api/studio/task-deadlines?content='+encodeURIComponent(entry.record.id),{signal:abort.signal}).then(async response=>{const body=await response.json() as {rules?:DeadlineRule[];writable?:boolean};if(response.ok&&Array.isArray(body.rules))setDeadlines({rules:body.rules,writable:!!body.writable});}).catch(()=>{});
  return()=>abort.abort();
 },[entry.record.id,scoped]);
 const trackerTable=data.tables.Tracker;
 const taskRows=trackerTable?linked.map(row=>({row,id:row.id,title:value(trackerTable,row,'Task Description')||row.id,deadline:row.rawDates?.Deadline?.slice(0,10)||isoDate(value(trackerTable,row,'Deadline')),closed:terminal(data,value(trackerTable,row,'Status'),'Tracker')})):[];
 const effect=deadlines&&savedPosts?recalculate(taskRows,deadlines.rules,savedSchedule,todayInBangkok()):null;
 const pending=effect?.changes.filter(change=>!moved.some(done=>done.id===change.id&&done.to===change.to))||[];
 const applyDeadlines=async()=>{
  if(applying){again.current=true;return;}
  if(!effect?.changes.length||!trackerTable||!canEditTasks)return;
  const changes=effect.changes;
  setApplying(true);setRuleError('');
  try{
   for(const change of changes)await writeStudio(data,'Tracker',taskRows.find(task=>task.id===change.id)!.row,{Deadline:change.to});
   setMoved(changes);
   await onTasksSaved?.();
  }catch(reason){setRuleError(reason instanceof Error?reason.message:'Could not update task deadlines.');}
  finally{setApplying(false);if(again.current){again.current=false;setRuleVersion(version=>version+1);}}
 };
 // Recalculate when the saved schedule or a rule changes in this editor. What is already out of step on opening waits for the user.
 const scheduleKey=savedPosts&&deadlines?savedPosts.map(post=>post.id+':'+post.at).join('|')+'#'+ruleVersion:undefined;
 const appliedKey=useRef<string|undefined>(undefined);
 useEffect(()=>{
  if(scheduleKey===undefined)return;
  const first=appliedKey.current===undefined,same=appliedKey.current===scheduleKey;
  appliedKey.current=scheduleKey;
  if(!first&&!same)void applyDeadlines();
 },[scheduleKey]);
 const saveRule=async(task:string,days:number|null,target:string)=>{
  setRuleBusy(task);setRuleError('');
  try{
   const response=await fetch('/api/studio/task-deadlines',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:entry.record.id,task,days,destination:target})});
   const body=await response.json() as {rules?:DeadlineRule[];writable?:boolean;error?:string};
   if(!response.ok||!body.rules)throw Error(body.error||'Could not save the deadline rule.');
   setDeadlines({rules:body.rules,writable:!!body.writable});setRuleVersion(version=>version+1);
  }catch(reason){setRuleError(reason instanceof Error?reason.message:'Could not save the deadline rule.');throw reason;}
  finally{setRuleBusy('');}
 };
 const deadlineSlot=<label>Date<span className="publish-deadline">{owed?bangkokLabel(owed.at):published.complete?'Published':cancelled?'Cancelled':'Unscheduled'}<small>{owed?destinationName(owed)+' · from the schedule':published.complete?published.published+'/'+published.total+' destinations':'Set a time in Creative'}</small></span></label>;
 const blocked=entries(data).filter(task=>linkedKeys.has(task.key)&&!terminal(data,task.status,'Tracker')&&taskWorkflow(data,task).previous.length).length;
 const selectTab=(next:ContentTab)=>{if(creativeBusy)return;positions.current[tab]=scroll.current?.scrollTop||0;onTab(next);requestAnimationFrame(()=>scroll.current?.scrollTo(0,positions.current[next]||0));};
 const publishing=fields.filter(field=>isPublishing(field.name));
 const creative=fields.filter(field=>!publishing.includes(field)&&isCreative(field.name));
 const details=fields.filter(field=>!publishing.includes(field)&&!creative.includes(field)&&!['ID','Creator IDs','UGC Deliverable ID'].includes(field.name));
 const shared=publishing.filter(field=>!platformOf(field.name));
 const isCaption=(field:Field)=>/caption/i.test(field.name);
 const isPromotion=(field:Field)=>/call to action|\bads?\b|advertis/i.test(field.name);
 const additional=[...shared.filter(field=>field.name==='Mark'),...details.filter(field=>!['Project','Content Type','Assigned by'].includes(field.name))];
 const publishSetup=shared.filter(field=>field.name!=='Publish Date'&&field.name!=='Platform'&&!additional.includes(field)&&!isCaption(field)&&!isPromotion(field)&&!/post|url|link|^prior\/status$/i.test(field.name));
 const promotion=shared.filter(isPromotion);
 const publishedLinks=publishing.filter(field=>!isCaption(field)&&!!platformOf(field.name));
 const otherMediaLinks=publishing.filter(field=>!isPromotion(field)&&!publishedLinks.includes(field)&&/url|link/i.test(field.name)&&!/post/i.test(field.name));
 const finalUrl=form['Final URL'];
 const focusable=(field:Field)=>/brief|caption|note|instruction|words on|description|call to action/i.test(field.name)&&!field.id&&!field.formulaControlled;

 const render=(field:Field)=>{
  const id=`${panelId}-${field.column}`;
  const text=form[field.name]||'';
  const open=expanded.includes(field.name);
  const toggle=()=>setExpanded(current=>open?current.filter(name=>name!==field.name):[...current,field.name]);
  const label=field.name==='Brief or Raw Assets Link'?'Creative brief':field.name;
  const rich=field.name==='Brief or Raw Assets Link';
  const canEditField=canEdit&&field.editable;
  if(focusable(field))return <section className="content-field content-field-wide content-card content-prose-card" key={field.name}>
   <header><h4>{label}</h4><div className="content-field-tools">
    <Button type="button" variant="ghost" size="sm" aria-expanded={open} aria-controls={id} onClick={toggle}>{open?<Minimize2/>:<Maximize2/>}{open?'Collapse':'Expand'}</Button>
   </div></header>
   <div id={id} className={open?'content-direct-editor is-expanded':'content-direct-editor'}>{rich?<RichBrief value={text} onChange={next=>onSet(field.name,next)} readOnly={!canEditField}/>:<textarea aria-label={field.name} value={text} readOnly={!canEditField} onChange={event=>onSet(field.name,event.target.value)} placeholder="Nothing added yet."/>}</div>
  </section>;
  return <div className={`content-field${/^(final url)$/i.test(field.name)?' content-field-wide':''}`} key={field.name}>
   {renderField(field)}
  </div>;
 };
 const awaitingApproval=savedSchedule.some(m=>m.kind==='approval'),allScheduled=savedSchedule.length>0&&savedSchedule.every(m=>m.kind==='scheduled'||m.kind==='published');
 const next:{label:string;tab:ContentTab}=production.posted?{label:'Update published post links',tab:'Creative'}:awaitingApproval?{label:'Open the approval',tab:'Tasks'}:allScheduled?{label:'Publishes automatically · view schedule',tab:'Tasks'}:production.ready?{label:'Review publishing',tab:'Creative'}:linked.length?{label:'Continue production',tab:'Tasks'}:{label:'Review creative brief',tab:'Creative'};
 const readiness=production.posted||/^published$/i.test(savedStatus)?'Published':/^cancell?ed$/i.test(savedStatus)?'Cancelled':!production.available?'Production status unavailable':!production.total?'No production tasks':production.ready?'Production complete':'Production in progress';
 const link=(label:string,url:string)=>safeLink(url)?<a key={label} href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>{label}</a>:null;
 const assetField=fields.find(field=>field.name==='Final URL');
 const assetEditor=<div className="content-asset-editor">{assetField&&<label className="content-field">Backup folder<input type="url" value={finalUrl||''} readOnly={!canEdit||!assetField.editable||assetField.formulaControlled} onChange={event=>onSet(assetField.name,event.target.value)}/></label>}<div className="content-asset-actions">{safeLink(finalUrl||'')?<a aria-label="Open backup folder" title="Open backup folder" href={finalUrl} target="_blank" rel="noopener noreferrer"><FolderOpen size={18} aria-label="Open backup folder"/></a>:<p className="content-help">Add a backup folder link.</p>}</div></div>;
 const track=production.total>0&&<span className="content-progress-track" role="progressbar" aria-label="Production tasks completed" aria-valuemin={0} aria-valuemax={production.total} aria-valuenow={production.completed}><span style={{width:`${percent}%`}}/></span>;

 return <Tabs.Root className="content-workspace" data-content-section={tab} value={tab} onValueChange={next=>selectTab(next as ContentTab)}>
  <RecordPopupHeader className="content-workspace-header">
   <DialogTitle title={title} aria-label={title||'Untitled content'}>{renderTitle}</DialogTitle>
   <div className="studio-entity-status"><RecordStatus status={displayStatus}/></div>
   <DialogDescription>{entry.record.id||'New content'} · Content{form['Assigned To']?' · '+form['Assigned To']:''}<span className="studio-entity-dates">{owed?bangkokLabel(owed.at):firstDay?dateLabel(firstDay):form['Publish Date']?dateLabel(form['Publish Date']):'No publish date'}</span>{platformSummary&&<span className="content-platform-meta">{Array.from(new Set(platformSummary.split(','))).map(name=><span key={name.trim()}>{name.trim()}</span>)}</span>}</DialogDescription>
   <button type="button" className={'content-progress-button'+(status.quiet?' content-progress-muted':'')} onClick={()=>selectTab('Tasks')}>
    <span><strong>Production progress</strong><small>{progressText}</small></span>{track}
   </button>
  </RecordPopupHeader>
  <Tabs.List className="content-workspace-tabs popup-nav popup-nav-primary" aria-label="Content workspace">{contentTabs.filter(name=>(!scoped || (name!=="Performance" && name!=="Creators"))&&(name!=='Performance'||!grantHidesKpis)).map(name=><Tabs.Trigger key={name} type="button" value={name} disabled={creativeBusy&&name!==tab}>{name}{name==='Tasks'&&<span>{linked.length}</span>}</Tabs.Trigger>)}</Tabs.List>
  {tab==='Tasks'&&taskNavigation}
  {alerts?.filter(a=>a.at<=now).map(a=><p className="studio-error" role="alert" key={a.message+a.at}>{a.message}</p>)}
  {draft.error&&<p className="studio-error" role="alert">{draft.error}</p>}
  <div ref={scroll} className="content-workspace-scroll">
   <form ref={formRef} noValidate onSubmit={event=>{event.preventDefault();onSubmit();}}>
    <Tabs.Content forceMount value="Overview" data-content-tab="Overview" className="content-workspace-panel">
     <div className="content-overview-grid">
      <section className="content-card">
       <h3>Content details</h3>
       <div className="content-field-grid">{fields.filter(field=>['Project','Content Type','Assigned by'].includes(field.name)).map(render)}<div className="content-field">Destinations<strong>{platformSummary||'Not selected'}</strong></div><div className="content-field">Schedule{!draft.versions.length&&entry.record.plan?.dates.join(", ")}{draft.versions.map(v=><span key={v.id}>{v.channel} · {(scheduled[v.id]||v.plannedAt)?new Date(scheduled[v.id]||v.plannedAt!).toLocaleString('en-GB',{timeZone:'Asia/Bangkok'}):'Not planned'}</span>)}</div><div className="content-overview-backup">{link('Open backup folder',finalUrl)}</div></div>
      </section>
      <section className="content-card">
       <h3>Publishing readiness</h3>
       <div className={"content-production-status tone-"+status.tone}><strong>Production status</strong><span>{readiness}</span></div>

       {/* Each destination's publishing status, from the same saved evaluation as the header and the Tasks tab. */}
       {savedSchedule.map(m=><div key={m.id} className={"content-production-status tone-"+m.tone}><strong>{m.channel}{m.account?' · '+m.account:''}</strong><span>{m.label}{m.at&&m.kind!=='published'?' · '+bangkokLabel(m.at):''}</span></div>)}
       <div className="content-workspace-links">{link('Facebook post',form['FB Post'])}{link('Instagram post',form['IG Post'])}</div>
      <div className="content-next-action"><h4>Next action</h4><Button type="button" variant="outline" onClick={()=>selectTab(next.tab)}>{next.label}</Button></div>
      </section>

      <section className="content-card content-quick-navigation"><h3>Workspace</h3>{(['Creative','Tasks','Performance'] as ContentTab[]).filter(name=>(!scoped||name!=="Performance")&&(name!=='Performance'||!grantHidesKpis)).map(name=><button type="button" key={name} onClick={()=>selectTab(name)}>{name==='Tasks'?`Linked tasks · ${progressText}`:name==='Creative'?'Creative and publishing':name}</button>)}</section>
      <div className="content-overview-disclosures">{additional.length>0&&<details className="content-additional"><summary className="site-native-chevron">Additional details</summary><div className="content-field-grid">{additional.map(render)}</div></details>}{ownershipContent&&<div className="content-ownership-single">{ownershipContent}</div>}</div>
     </div>
    </Tabs.Content>
    <Tabs.Content forceMount value="Creative" data-content-tab="Creative" className="content-workspace-panel">
     <section className="content-card" aria-label="Publishing plan">
      <div className="content-plan-row">{publishSetup.map(render)}{fields.filter(f=>['Project','Content Type','Assigned by'].includes(f.name)||(!entry.record.id&&f.name==='Platform')).map(render)}</div>
      {otherMediaLinks.map(render)}
     </section>
     {missingDestination&&<p className="content-help" role="status">The destination in this link is no longer on this content{draft.current?'. Showing '+destinationName(draft.current)+' instead.':'.'}</p>}
     {!entry.record.id?<div className="content-card"><p>Create the content to schedule destinations and upload private media.</p></div>:scoped?<DestinationVersions projectOnly content={entry.record.id} draft={draft} canEdit={canEdit} originalBrief={form['Brief or Raw Assets Link']||''} />:<MetaPublishing onPermission={setCanPublish} onSchedule={setScheduled} active={tab==='Creative'||tab==='Overview'} content={entry.record.id} publishDate={form['Publish Date']||''} contentDirty={contentDirty} draft={draft} canEdit={canEdit} onBusyChange={setPublishingBusy} originalBrief={form['Brief or Raw Assets Link']||''} />}
     <section className="content-card content-plan-row">{promotion.map(field=><div className="content-field" key={field.name}>{renderField(field)}</div>)}{assetField&&assetEditor}</section>
     {creative.filter(field=>!['Final URL','Words on Images/Videos','Brief or Raw Assets Link'].includes(field.name)).map(render)}

    </Tabs.Content>
   </form>
   {!scoped&&<Tabs.Content forceMount value="Creators" className="content-workspace-panel"><ContentRelations form={form} onSet={onSet} canEdit={canEdit}/></Tabs.Content>}
   <Tabs.Content forceMount value="Tasks" className="content-workspace-panel">
    {(overdue>0||blocked>0)&&<p className="content-task-warning">{[overdue&&`${overdue} overdue`,blocked&&`${blocked} waiting on earlier tasks`].filter(Boolean).join(' · ')}</p>}
     <TaskDeadlineContext.Provider value={{enabled:!!deadlines&&!!entry.record.id,deadline:entry.record.id?deadlineSlot:undefined,rules:deadlines?.rules||[],list:savedPosts?savedSchedule:schedule,writable:!!deadlines?.writable&&canEdit,busy:ruleBusy,save:saveRule}}>
      {ruleError&&<p className="studio-error" role="alert">{ruleError}</p>}
      {moved.length>0&&<div className="publish-change is-quiet" role="status"><strong>Task deadlines recalculated from the new publishing time</strong><ul>{moved.map(change=><li key={change.id} className={change.overdue?'is-overdue':undefined}>{change.title} · {change.from?dateLabel(change.from):'No date'} → {dateLabel(change.to)}{change.overdue?' · now overdue':''}</li>)}</ul></div>}
      {pending.length>0&&!applying&&<div className="publish-change" role="status"><strong>{pending.length} task {pending.length===1?'deadline no longer matches':'deadlines no longer match'} the publishing schedule</strong><ul>{pending.map(change=><li key={change.id} className={change.overdue?'is-overdue':undefined}>{change.title} · {change.from?dateLabel(change.from):'No date'} → {dateLabel(change.to)}{change.overdue?' · would be overdue':''}</li>)}</ul><div className="publish-change-actions">{canEditTasks?<Button type="button" size="sm" variant="outline" onClick={()=>void applyDeadlines()}>Update task deadlines</Button>:<span>Ask someone who can edit tasks to update them.</span>}</div></div>}
      {!!effect?.review.length&&<div className="publish-change" role="status"><strong>{effect.review.length} relative {effect.review.length===1?'deadline needs':'deadlines need'} review</strong><span>{effect.review.map(task=>task.title).join(', ')} · the publishing time they follow is gone. Their saved dates are kept.</span></div>}
      {!!effect?.late.length&&<div className="publish-change" role="status"><strong>{effect.late.length} task {effect.late.length===1?'deadline falls':'deadlines fall'} after publishing</strong><span>{effect.late.map(task=>task.title).join(', ')}</span></div>}
      {taskContent}
     </TaskDeadlineContext.Provider>
    </Tabs.Content>
   <Tabs.Content value="Performance" className="content-workspace-panel">
    <ContentPerformance entry={entry} data={data} onPerformance={onPerformance}/>
   </Tabs.Content>
  </div>


 </Tabs.Root>;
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
  {!linked?<p className="content-help">No saved post links. Add a link in Creative and save to look up performance.</p>:<>
   <Button type="button" variant="outline" disabled={loading} onClick={()=>void refresh()}><RefreshCw/>{loading?'Loading…':metrics?'Refresh metrics':'Load metrics'}</Button>
  </>}

  {error&&<p role="alert">{error}</p>}
  {metrics&&(!metrics.matched.length?<p className="content-help">{metrics.warnings[0]||'No matching post performance found.'}</p>:<dl className="content-metrics">
   {([['Views',metrics.views],['Viewers',metrics.viewers],['Interactions',metrics.interactions],['Clicks',metrics.clicks],['Ad spend',metrics.spent]] as const).map(([label,metric])=><div key={label}><dt>{label}</dt><dd>{metric===null?'Unavailable':metric.toLocaleString()}</dd></div>)}
  </dl>)}
 </>;
}
