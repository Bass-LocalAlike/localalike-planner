'use client';
import { askConfirm } from '@/components/ui/ask';
import {DateInput} from '@/components/ui/date-input';
import {openAssignWork} from '../assignments/assign-work-popup';
import {ProjectTripLink} from '../website/trip-departures';
import {LinkedPost} from './post-card';
import {useShareView} from '@/app/sharing/view-context';
import ShareButton from '@/app/sharing/share-button';
import {studioReference} from '@/lib/sharing/presentation';

import OwnershipPanel from '@/app/work/ownership-panel';
import RequesterField from '@/app/work/requester-field';
import FollowupPanel from '@/app/work/followup-panel';
import {postPublicationTask} from '@/lib/studio/task-phase';
import {queueSubscribe,queueSnapshot,enqueueSave,waitForSave} from '@/lib/save-queue';
import {useEffect,useLayoutEffect,useRef,useState,type PointerEvent} from 'react';
import {Link2, Plus, Mail, CheckCircle2, ClipboardPlus, ExternalLink, FolderOpen, MoreHorizontal, Eye, X, Info, Users, Megaphone, Target, ListChecks, CalendarDays, Wallet, Handshake, FileText, History} from "lucide-react";
import {ChevronDown} from "@/components/ui/chevron";
import {TITLE_FIELD,EDITOR_GROUPS} from './editor-layout';
import {completed,completionValue,parentOf,taskLate,writeStudio,terminal} from '@/lib/studio/actions';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {dateLabel,entries,projectCategory,isoDate,linkedTasks,relationship,value,type Entry,type Field,type RecordRow,type Source} from '@/lib/studio/model';
import ProjectCreators from '@/app/ugc/project-creators';
import ProjectTeam from './project-team';
import ProjectSetup from '@/app/projects/project-setup';
import ProjectLinkedWork from '@/app/projects/project-linked-work';
import ProjectFinancePanel from '@/app/projects/project-finance-panel';
import {projectEntries,contentProjectId} from '@/lib/studio/project-scope';
import {PROJECT_SECTIONS,INITIAL_PROJECT_CATEGORIES,type ProjectSection} from '@/lib/projects/category-catalog';
import {newProjectCategories} from '@/lib/projects/department-categories';
import type {ProjectSectionSave} from '@/lib/studio/project-section-save';
import KpiPanel from './kpi-panel';
import ReminderDialog from './reminder-dialog';
import {RecordStatus,StudioStatusSelect,recordPresentation} from './record-status';
import WorkflowNotice from './workflow-notice';
import {taskWorkflow} from '@/lib/studio/workflow';
import './task-timeline.css';
import {isMyTask} from '@/lib/studio/task-owner';
import {insertionSequence,planTaskMove} from '@/lib/studio/task-order';
import {ContentWorkspace,type ContentTab} from './content-workspace';
import RichBrief from './rich-brief';
import TaskRecommendations from './task-recommendations';
import RecordPopup,{RecordPopupHeader} from './record-popup';
import TaskEditFields from './task-edit-fields';
import {TaskCard,TaskSectionTabs} from './task-presentation';
import TaskDeadlineRow from './task-deadline-row';
import {TaskKindMark} from './task-kind';
import {ApprovalEditor,ApprovalReview,ApprovalStepInfo,ReassignDialog,StepMenu,TemplateDialog,approvalAction,useRecordApprovals,type StepTask} from './approval-step';
import {TaskForAi,TaskForPerson} from './task-assign';
import PersonPicker from './person-picker';
import AgentCharacter from '@/app/workforce/agent-character';
import {AGENT_IDENTITIES} from '@/app/workforce/agent-identity';
import type {ProfileId} from '@/lib/workforce/model';
import {cancelsParent} from '@/lib/studio/cancel-cascade';
import {ShieldCheck} from 'lucide-react';
import {stateLabel} from '@/lib/approvals/model';
import {ContentDeadline,TaskDeadlineField,TaskDeadlineRule} from './publishing-schedule';
import {requiresExplicitTaskAction} from '@/lib/studio/workflow-order.mjs';
import PublishSchedule from './publish-schedule';
import type {StudioData} from './use-studio';
const PROJECT_TAB_ICONS:Record<string,typeof Eye>={Details:Info,Team:Users,Creators:Megaphone,KPIs:Target,Tasks:ListChecks,Timeline:CalendarDays,Budget:Wallet,Partners:Handshake,Documents:FileText,History};
// Project grant holders see only the sections their access includes. Sections stay the same shared components.
const GRANT_TAB:Record<string,string>={Team:'team',Creators:'content',KPIs:'kpis',Tasks:'tasks',Timeline:'timeline',Budget:'budget',Partners:'partners',Documents:'documents',History:'history'};
export function grantTab(data:{projectGrant?:{levels:Record<string,string>}},tab:string){const g=data.projectGrant;const fn=GRANT_TAB[tab];return !g||!fn||g.levels[fn]!=='hide';}
export type EditTarget={programTask?:boolean;approval?:string;destination?:string;focusTaskId?:string;placement?:{type:string;id:string;before?:string;after?:string};followup?:boolean;tab?:'Creative'|'Details'|'KPIs'|'Tasks'|'History'|'Creators'|'Team'|'Timeline'|'Budget'|'Partners'|'Documents';source:Source;record?:RecordRow;parent?:Entry;assign?:boolean;defaults?:Record<string,string>;/** A new task's department, chosen with the person (Department › person). Saved with the task. */taskDepartment?:string};
const refField='Content Reference / Planner Row',typeField='Related Record Type';
const protectedContent=new Set(['ID','Preference ID','Prior/Status']);
export function FieldControl({field,current,onChange,label=field.name}:{label?:string;field:Field;current:string;onChange:(value:string)=>void}){
 const date=isoDate(current),datetime=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(current),isDatetime=/date.*time/i.test(field.name),[textMode,setTextMode]=useState(!!current&&!date&&!datetime);
 if(field.name==='Brief or Raw Assets Link')return <RichBrief value={current} onChange={onChange}/>;
 if(/url|link|folder|^FB Post$|^IG Post$/i.test(field.name))return <div className="studio-link-field"><Input aria-label={field.name} type="url" value={current} onChange={e=>onChange(e.target.value)}/>{/^https?:\/\//i.test(current)&&<a href={current} target="_blank" rel="noopener noreferrer" aria-label={'View '+field.name}><ExternalLink/></a>}</div>;
 if(field.options?.length){if(field.multiple){const chosen=current.split(',').map(v=>v.trim());return <details className="studio-editor-multiple"><summary>{chosen.filter(Boolean).join(', ')||'Select…'}<ChevronDown/></summary><div className="studio-multiselect">{field.options.map(option=><label key={option}><input type="checkbox" checked={chosen.includes(option)} onChange={()=>onChange((chosen.includes(option)?chosen.filter(v=>v!==option):[...chosen.filter(Boolean),option]).join(', '))}/>{option}</label>)}</div></details>;}return <select value={current} onChange={e=>onChange(e.target.value)}><option value="">Select…</option>{current&&!field.options.includes(current)&&<option value={current}>{current}</option>}{field.options.map(option=><option key={option}>{option}</option>)}</select>;}
 if(field.type==='date'&&isDatetime&&!textMode)return <div className="studio-date-control"><Input aria-label={label} type="datetime-local" value={datetime?current:date?date+'T12:00':''} onInput={e=>onChange(e.currentTarget.value)} onChange={e=>onChange(e.target.value)}/><details className="studio-date-options"><summary aria-label="Date options"><MoreHorizontal size={16}/></summary><button type="button" onClick={e=>{setTextMode(true);e.currentTarget.closest('details')?.removeAttribute('open');}}>Enter provisional date text</button></details></div>;
 if(field.type==='date')return <div className="studio-date-control"><Input aria-label={label} type={textMode?'text':'date'} value={textMode?current:date} onInput={e=>onChange(e.currentTarget.value)} onChange={e=>onChange(e.target.value)}/><details className="studio-date-options"><summary aria-label="Date options"><MoreHorizontal size={16}/></summary><button type="button" onClick={e=>{setTextMode(!textMode);e.currentTarget.closest('details')?.removeAttribute('open');}}>{textMode?'Use date picker':'Enter provisional date text'}</button></details></div>;
 if(/description|remark|note|caption|objective|brief|word|audience|result|equipment|logistic|staffing|about|kpi|material|plan/i.test(field.name))return <Textarea aria-label={label} value={current} onChange={e=>onChange(e.target.value)}/>;
 const numeric=/pax|sequence|budget|cost|leads|visitors|value \(thb\)|size \(sqm\)/i.test(field.name);
 return <Input type={numeric?'number':/url|link|folder|^FB Post$|^IG Post$/i.test(field.name)?'url':'text'} value={current} onChange={e=>onChange(e.target.value)} min={numeric?0:undefined} step={numeric?'any':undefined}/>;
}
// Resolve from original source rows, never a planner projection or a title match.
export default function RecordEditor(props:Parameters<typeof RecordEditorForm>[0]){
 const {target,data}=props;
 const task=target.source==='Tracker'&&target.record?entries(data).find(e=>e.source==='Tracker'&&e.record.id===target.record?.id&&e.record.row===target.record.row):undefined;
 const parent=!data.projectOnly&&!props.inline&&task?parentOf(data,task):undefined;
 const resolved=parent?{source:parent.source,record:parent.record,tab:'Tasks' as const,focusTaskId:task!.record.id}:target;
 return <RecordEditorForm key={resolved.source+':'+(resolved.record?.id||'new')} {...props} target={resolved}/>;
}
function RecordEditorForm({inline=false,onDirtyChange,taskFooter,sharedProject,target,data,onClose,onSaved,onOpen,onPerformance,recommendTasks=true,externalAssignment=false,saveOverride}:{taskFooter?:React.ReactNode;inline?:boolean;onDirtyChange?:(dirty:boolean)=>void;sharedProject?:{kpi?:(history:boolean,onDirtyChange:(dirty:boolean)=>void,budgetRequest:number)=>React.ReactNode;initialDetailTab?:string};contentWorkspace?:boolean;saveOverride?:(payload:Record<string,unknown>)=>Promise<{id?:string;row?:number;values?:string[]}>;recommendTasks?:boolean;externalAssignment?:boolean;target:EditTarget;data:StudioData;onClose:()=>void;onSaved:()=>Promise<void>;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void}){
 const table=data.tables[target.source],shared=!!data.sharedView||!!data.projectOnly;
 const [ownershipRequester,setOwnershipRequester]=useState('self');
 const departmentCreation=target.source==='Project'&&!target.record&&!!data.projectCategories&&!data.projectCategories.some(c=>c.id==='marketing');
 // A new project offers only its department's key categories, and starts in the folder it was added from.
 const projectCategoryChoices=target.source==='Project'&&!target.record?data.projectCategories?.filter(category=>!category.archived)||(data.categoryCatalog?.length?newProjectCategories(data.categoryCatalog,target.defaults?.__projectDepartment||'Marketing',target.defaults?.__projectCategoryId):INITIAL_PROJECT_CATEGORIES):[];
 const [newProjectCategory,setNewProjectCategory]=useState(()=>{if(departmentCreation)return '';const wanted=target.defaults?.__projectCategoryId||(/exhibition|booth|fair/i.test(target.defaults?.['Project Type']||'')?'exhibition-event':'marketing');return projectCategoryChoices.some(category=>category.id===wanted)||!projectCategoryChoices.length?wanted:projectCategoryChoices[0].id;});
 const [kpiDirty,setKpiDirty]=useState(false),[categorySlot,setCategorySlot]=useState<HTMLElement|null>(null);
 const [teamDirty,setTeamDirty]=useState(false);
 const [creatorDirty,setCreatorDirty]=useState(false);
 const [settingsDirty,setSettingsDirty]=useState(false);
 const [projectLinks,setProjectLinks]=useState<string[]>([]);
 const [financeDirty,setFinanceDirty]=useState(false),[financeVisited,setFinanceVisited]=useState(target.tab==='Budget');const financeSave=useRef<ProjectSectionSave|null>(null);const cascadeConfirmed=useRef(false);
 const [projectSections,setProjectSections]=useState<ProjectSection[]>([...PROJECT_SECTIONS]);
 const settingsSave=useRef<ProjectSectionSave|null>(null);
 const teamSave=useRef<ProjectSectionSave|null>(null),creatorSave=useRef<ProjectSectionSave|null>(null);
 const [creatorsVisited,setCreatorsVisited]=useState(target.tab==='Creators');
 const [teamVisited,setTeamVisited]=useState(target.tab==='Team');
 const [creativeBusy,setCreativeBusy]=useState(false);
 const [publishingDirty,setPublishingDirty]=useState(false);
 const [approvalPrompt,setApprovalPrompt]=useState('');
 const destinationSave=useRef<{save:()=>Promise<boolean>;approve:()=>Promise<boolean>}|null>(null);
 const [parentTab,setParentTab]=useState(shared&&(target.tab==='Team'||target.tab==='Creators'||(target.tab==='KPIs'||target.tab==='History')&&!sharedProject?.kpi)?'Details':!shared&&target.followup?'Tasks':target.tab||'Details');
 useEffect(()=>{if(parentTab==='Budget')setFinanceVisited(true);if(parentTab==='Team')setTeamVisited(true);if(parentTab==='Creators')setCreatorsVisited(true);},[parentTab]);
 const [detailTab,setDetailTab]=useState(sharedProject?.initialDetailTab||'');
 const [budgetRequest,setBudgetRequest]=useState(0);
 const openBudget=()=>{setBudgetRequest(n=>n+1);setParentTab('KPIs');};
 const [kpiVisited,setKpiVisited]=useState(target.tab==='KPIs');
 useEffect(()=>{if(parentTab==='KPIs'||parentTab==='History')setKpiVisited(true);},[parentTab]);
 const parentWorkspace=!!target.record&&['Project','Exhibition'].includes(target.source);
 const [contentTab,setContentTab]=useState<ContentTab>(target.followup||target.focusTaskId||target.tab==='Tasks'?'Tasks':target.source==='Planner'&&(!target.record||String(target.tab)==='Creative')?'Creative':'Overview');
 const [taskSection,setTaskSection]=useState(target.followup?'My follow-up':'Linked tasks'),[followupVisited,setFollowupVisited]=useState(!!target.followup);
 const [linkedEditor,setLinkedEditor]=useState<EditTarget|null>(null);
 const [childDirty,setChildDirty]=useState<Record<string,boolean>>({});
 const dirtyCallbacks=useRef(new Map<string,(dirty:boolean)=>void>());
 const dirtyCallback=(id:string)=>{const callback=(dirty:boolean)=>setChildDirty(current=>current[id]===dirty?current:{...current,[id]:dirty});dirtyCallbacks.current.set(id,callback);return callback;};
 const hasChildChanges=Object.values(childDirty).some(Boolean);
 const [visitedTasks,setVisitedTasks]=useState<string[]>([]);
 const [expandedTasks,setExpandedTasks]=useState<string[]>([]);
 const toggleTask=(id:string)=>{setVisitedTasks(ids=>ids.includes(id)?ids:[...ids,id]);setExpandedTasks(ids=>ids.includes(id)?ids.filter(value=>value!==id):[...ids,id]);};
 useEffect(()=>{
  if(!target.focusTaskId)return;
  setParentTab('Tasks');setContentTab('Tasks');setTaskSection('Linked tasks');
  let frame=0;const until=performance.now()+3000;
  const reveal=()=>{
   const node=Array.from(taskList.current?.querySelectorAll<HTMLElement>('[data-timeline-task]')||[]).find(node=>node.dataset.timelineTask===target.focusTaskId)?.querySelector<HTMLElement>('article');
   if(!node){if(performance.now()<until)frame=requestAnimationFrame(reveal);return;}
   node.scrollIntoView({block:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
   node.classList.remove('task-selected-pulse');void node.offsetWidth;node.classList.add('task-selected-pulse');node.focus({preventScroll:true});
  };frame=requestAnimationFrame(reveal);
  return()=>cancelAnimationFrame(frame);
 },[target.focusTaskId]);
 // Shared approval steps for this record's timeline (Content or Project).
 const approvalRecord=target.record&&(target.source==='Planner'||target.source==='Project')?(target.source==='Planner'?'Content:':'Project:')+target.record.id:null;
 const [approvalVersion,setApprovalVersion]=useState(0);
 const approvalState=useRecordApprovals(contentTab==='Tasks'||parentTab==='Tasks'||!!target.approval?approvalRecord:null,approvalVersion+':'+String(data.syncedAt||''));
 const [taskPick,setTaskPick]=useState<{mode:'person'|'ai';index:number}|null>(null);
 const [approvalDialog,setApprovalDialog]=useState<null|{kind:'create';placement?:{before?:string;after?:string;index:number};preselect?:string[]}|{kind:'templates'}|{kind:'reassign';task:string}>(null);
 const [reviewing,setReviewing]=useState<string|null>(target.approval||null);
 const [approvalNotice,setApprovalNotice]=useState('');

 const [invalidInput,setInvalidInput]=useState<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|null>(null);
 useEffect(()=>{if(invalidInput){invalidInput.reportValidity();invalidInput.focus();setInvalidInput(null);}},[invalidInput,contentTab,parentTab,detailTab]);
 const [notification,setNotification]=useState<{task:Entry;waiting?:Entry}|null>(null),[lastNotified,setLastNotified]=useState<Record<string,string>>({});
 const [createdParent,setCreatedParent]=useState<Entry|null>(null);
 const initial=useRef(Object.fromEntries((table?.schema.fields||[]).map(field=>[field.name,target.record?target.record.rawDates?.[field.name]||target.record.values[field.column-1]||'':target.source==='Planner'&&field.name==='Publish Date'?'':target.defaults?.[field.name]||(target.source==='Planner'&&field.name==='Assigned by'?data.currentUser?.email:'')||(target.source==='Planner'&&field.name==='Project'&&(data as {projectGrant?:unknown}).projectGrant&&field.options?.length===1?field.options[0]:'')||'']))).current;
 const [waiting,setWaiting]=useState(false);
 const [confirmed,setConfirmed]=useState<RecordRow>();
 useEffect(()=>{
  if(confirmed||target.record||target.source!=='Planner')return;
  let handled=false;
  const done=(event:Event)=>{
   const job=(event as CustomEvent<import('@/lib/save-queue').SaveJob>).detail;
   if(job?.url!=='/api/studio'||job.payload?.requestId!==requestId.current)return;
   if(job.state!=='saved'){setError(job.error||'Check the save queue.');return;}
   if(handled)return;
   handled=true;
   const r=job.result;
   if(!r?.id||!r.row){void onSaved();onClose();return;}
   setConfirmed({id:String(r.id),row:Number(r.row),values:Array.isArray(r.values)?r.values:table!.schema.fields.map(f=>f.id?String(r.id):form[f.name]||'')});void onSaved();
  };
  const reconcile=()=>{
   const job=queueSnapshot().find(j=>j.payload.requestId===requestId.current);
   if(job?.state==='saved')done(new CustomEvent('la-save-complete',{detail:job}));
   if(job?.state==='failed'||job?.state==='stopped')setError(job.error||'Save stopped. Check the save queue.');
  };
  const unsubscribe=queueSubscribe(reconcile);
  if(waiting&&!confirmed)reconcile();
  window.addEventListener('la-save-complete',done);return()=>{unsubscribe();window.removeEventListener('la-save-complete',done);};
 });
 const [editableForm,setForm]=useState(initial),[saving,setSaving]=useState(false),[error,setError]=useState(''),[assigning,setAssigning]=useState(!!target.assign),[existingTask,setExistingTask]=useState(''),[marking,setMarking]=useState(false),[taskBusy,setTaskBusy]=useState(''),[discardAction,setDiscardAction]=useState<(()=>void)|null>(null);
 const [linkingTask,setLinkingTask]=useState(false);
 const [groupAction,setGroupAction]=useState<{mode:'complete'|'cancel';requestId:string;rows:RecordRow[]}|null>(null);
 const [groupError,setGroupError]=useState('');
 const [cancelling,setCancelling]=useState(false),[cascadeConfirm,setCascadeConfirm]=useState(false),[dragTask,setDragTask]=useState('');
 const liveDragOrder=useRef<string[]>([]);
 const dragPreview=useRef<HTMLElement|null>(null),pointerDrag=useRef<{id:string;x:number;y:number;pointerId:number;node:HTMLElement;active:boolean}|null>(null),taskList=useRef<HTMLElement|null>(null),taskRects=useRef(new Map<string,DOMRect>());
 const [previewOrder,setPreviewOrder]=useState<string[]|null>(null);
 useLayoutEffect(()=>{const previous=taskRects.current;if(previous.size&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)for(const node of taskList.current?.querySelectorAll<HTMLElement>('[data-timeline-task]')||[]){const before=previous.get(node.dataset.timelineTask||'');for(const animation of node.getAnimations())animation.cancel();const after=node.getBoundingClientRect();if(before&&Math.abs(before.top-after.top)>1)node.animate([{transform:`translateY(${before.top-after.top}px)`},{transform:'translateY(0)'}],{duration:180,easing:'cubic-bezier(.2,.7,.2,1)'});}previous.clear();},[previewOrder,dragTask]);
 const [dropIndex,setDropIndex]=useState<number|null>(null);
 useEffect(()=>()=>{dragPreview.current?.remove();},[]);
 const posting=useRef(false);
 const savedValues=useRef(target.record?.values);
 const requestId=useRef(crypto.randomUUID()),formElement=useRef<HTMLFormElement>(null);
 const form=data.sharedView?Object.fromEntries((table?.schema.fields||[]).map(field=>[field.name,target.record?.rawDates?.[field.name]||target.record?.values[field.column-1]||''])):editableForm;
 const changed=!data.sharedView&&Object.keys(form).some(key=>form[key]!==initial[key]);
 useEffect(()=>{onDirtyChange?.(changed);return()=>onDirtyChange?.(false);},[changed,onDirtyChange]);
 useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(changed||hasChildChanges||kpiDirty||teamDirty||creatorDirty||settingsDirty||financeDirty||creativeBusy||publishingDirty){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[changed,hasChildChanges,kpiDirty,teamDirty,creatorDirty,settingsDirty,financeDirty,creativeBusy,publishingDirty]);
 const close=()=>{if(createdParent){onClose();return;}if(saving||creativeBusy||isContentWorkspace&&taskBusy)return;if(changed||hasChildChanges||kpiDirty||teamDirty||creatorDirty||settingsDirty||financeDirty||publishingDirty)setDiscardAction(()=>onClose);else onClose();};
 const set=(name:string,next:string)=>{requestId.current=crypto.randomUUID();setForm(current=>({...current,[name]:next}));};
 const all=entries(data),entry=target.record?all.find(item=>item.source===target.source&&item.record.id===target.record?.id&&item.record.row===target.record?.row):target.source==='Planner'&&table?entries({...data,tables:{...data.tables,Planner:{...table,rows:[{id:'',row:0,values:table.schema.fields.map(field=>form[field.name]||'')}]}}}).find(item=>item.source==='Planner'):undefined;
 const isContentWorkspace=!!entry&&target.source==='Planner';
 const taskRows=entry&&entry.source!=='Tracker'?linkedTasks(data,entry):[];
 const visibleTaskRows=previewOrder&&(dragTask||taskBusy)?previewOrder.map(id=>taskRows.find(row=>row.id===id)).filter((row):row is RecordRow=>!!row):taskRows;
 const taskTable=data.tables.Tracker;
 const duplicate=!!target.record&&table?.rows.filter(row=>row.id===target.record?.id).length!==1;
 const editorCategory=target.source==='Project'?projectCategory(form['Project Type']||'Project'):null;const missingIdentity=!!target.record&&!target.record.id;const canEdit=data.projectOnly?!!saveOverride&&!missingIdentity&&!duplicate&&!!target.record&&target.source!=='Project':!shared&&!missingIdentity&&!!(externalAssignment&&!target.record?data.permissions[target.source]?.edit:editorCategory&&data.categoryPermissions?data.categoryPermissions[editorCategory]?.edit:data.permissions[target.source]?.edit)&&!duplicate;
 const open=(next:EditTarget)=>{if(changed||hasChildChanges||teamDirty||creatorDirty||settingsDirty||financeDirty||publishingDirty)setDiscardAction(()=>()=>onOpen(next));else onOpen(next);};
 useShareView({tab:parentWorkspace?parentTab:contentTab,detailTab,popup:parentWorkspace&&entry?studioReference(entry.source,entry.record.id,entry.category):undefined,project:parentWorkspace?target.record?.id:undefined},undefined,!shared,10);
 const save=async(mark=false,cancelStatus?:string,approvePost=false)=>{if(departmentCreation&&(!newProjectCategory||editorCategory!=='Projects')){setError('Choose a project type and a Project Teams category.');return;}if(hasChildChanges){setError('Save the task edits before saving or completing the parent record.');return;}if(!table||saving||creativeBusy||posting.current||!formElement.current)return;
 if(!String(form[TITLE_FIELD[target.source]]||'').trim()){setError('Enter a name before saving.');return;}
 if(isContentWorkspace||parentWorkspace){
  const invalid=(isContentWorkspace&&!changed?null:formElement.current.querySelector('input:invalid,select:invalid,textarea:invalid')) as (HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|null);
  if(invalid){
   const panel=invalid.closest<HTMLElement>('[data-content-tab]');
   for(let disclosure=invalid.closest('details');disclosure;disclosure=disclosure.parentElement?.closest('details')||null)disclosure.open=true;
   if(parentWorkspace){setParentTab('Details');const group=invalid.closest<HTMLElement>('[data-detail-tab]');if(group)setDetailTab(group.dataset.detailTab||'');}
   if(panel)setContentTab(panel.dataset.contentTab as ContentTab);
   setInvalidInput(invalid);setError('Check the highlighted field before saving.');return;
  }
 }else if(!formElement.current.reportValidity())return;const fields=table.schema.fields.filter(field=>field.editable&&!field.id&&!field.formulaControlled&&!(target.source==='Planner'&&protectedContent.has(field.name)));
 const changes=Object.fromEntries(fields.filter(field=>form[field.name]!==initial[field.name]||(!target.record&&!!form[field.name])).map(field=>[field.name,form[field.name]]));
 if(target.parent){const ref=relationship(target.parent);changes[typeField]=ref.type;changes[refField]=ref.id;}
 if(cancelStatus)changes['Prior/Status']=cancelStatus;
 if(mark)changes[target.source==='Planner'?'Prior/Status':'Status']=target.source==='Planner'?'Posted':completionValue(table);
 // Cancelling a project (or content) through its status cancels every open linked task: confirm first, naming them.
 if(!cancelStatus&&!cascadeConfirmed.current&&target.record&&cancelsParent({sheet:target.source,id:target.record.id,changes})&&cascadeRows.length){setCascadeConfirm(true);return;}
 cascadeConfirmed.current=false;
 if(approvePost&&(!approvalPrompt||!isContentWorkspace||!target.record||!await askConfirm(approvalPrompt)))return;
 if(!approvePost&&publishingDirty&&isContentWorkspace){
  setSaving(true);setError('');
  try {if(!await destinationSave.current?.save())return;}
  finally{setSaving(false);}
  if(!Object.keys(changes).length){await onSaved();return;}
 }
 if(!approvePost&&!Object.keys(changes).length){if(teamDirty||creatorDirty||settingsDirty||financeDirty){setSaving(true);setError('');try{await financeSave.current?.save();await settingsSave.current?.save();await teamSave.current?.save();await creatorSave.current?.save();await onSaved();onClose();}catch(reason){setError(reason instanceof Error?reason.message:'Could not save project changes.');}finally{setSaving(false);}return;}onClose();return;}if(target.source==='Tracker'&&Object.keys(changes).some(key=>[typeField,refField].includes(key))&&!!form[refField]&&!form[typeField]){setError('Choose a related record, or choose No linked record for a standalone task.');return;}
 const standaloneChange=target.source==='Tracker'&&!!target.record&&!!initial[refField]&&!form[refField];if(standaloneChange){changes[typeField]=form[typeField]||'';changes[refField]='';}
 const postWithTasks=mark&&isContentWorkspace;
 if(postWithTasks)posting.current=true;
 setSaving(true);setError('');try{if(parentWorkspace){await financeSave.current?.save();await settingsSave.current?.save();await teamSave.current?.save();await creatorSave.current?.save();}const payload={...(target.source==='Project'&&!target.record&&!/^(Join Tour|Long-Term Partnership)$/i.test(form['Project Type']||'')?{projectCategoryId:newProjectCategory}:{}),...(target.placement?{placement:target.placement}:{}),...(target.taskDepartment&&!target.record?{taskDepartment:target.taskDepartment}:{}),ownershipRequester:!target.record?ownershipRequester:undefined,sheet:target.source,id:target.record?.id,changes,expectedValues:target.record?Object.fromEntries([...new Set([...Object.keys(changes),...(target.source==='Tracker'&&/^(completed|done)$/i.test(String(changes.Status||''))?['Related Record Type','Content Reference / Planner Row','Workflow Stage','Sequence']:[])])].map(key=>[key,savedValues.current?.[(table.schema.fields.find(field=>field.name===key)?.column||1)-1]||''])):undefined,requestId:requestId.current,externalAssignment,intent:standaloneChange?'standaloneTask':postWithTasks?'markPostedWithTasks':mark&&target.source==='Planner'?'markPosted':undefined};if(approvePost){
  if(Object.keys(changes).length){
   if(saveOverride)await saveOverride(payload);
   else{
    const response=await fetch('/api/studio',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const result=await response.json() as {ok?:boolean;error?:string};
    if(!response.ok||response.status===202||result.ok!==true)throw Error(result.error||'Save unconfirmed. Refresh before approving.');
   }
   Object.assign(initial,form);requestId.current=crypto.randomUUID();
  }
  if(!await destinationSave.current?.approve()){setContentTab('Creative');setError('Auto-post not confirmed. Check Creative before retrying.');return;}
  await onSaved();onClose();return;
 }if(!saveOverride){await enqueueSave({url:'/api/studio',payload,fieldColumns:Object.fromEntries(table.schema.fields.map(f=>[f.name,f.column-1])),label:(mark?'Complete ':'Save ')+(entry?.title||String(form[TITLE_FIELD[target.source]]||'new record')),entity:target.source+':'+(target.record?.id||requestId.current),href:target.record?'/studio?item='+encodeURIComponent(target.source+':'+target.record.id):'/studio'});if(isContentWorkspace&&!target.record){setWaiting(true);return;}if(inline){Object.assign(initial,form);savedValues.current=table.schema.fields.map(field=>form[field.name]||'');requestId.current=crypto.randomUUID();await onSaved();}else onClose();return;}const result=await saveOverride(payload);
 if(inline&&data.projectOnly){
  Object.assign(initial,form);
  savedValues.current=table.schema.fields.map(field=>form[field.name]||'');
  requestId.current=crypto.randomUUID();
  await onSaved();
  return;
 }
 if(!target.record&&recommendTasks&&target.source!=='Tracker'&&data.permissions.Tracker?.edit&&result.id&&result.row&&result.values){
  const record={id:result.id,row:result.row,values:result.values,rawDates:Object.fromEntries(table.schema.fields.filter(f=>f.type==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(form[f.name]||'')).map(f=>[f.name,form[f.name]]))};
  const parent=entries({...data,tables:{...data.tables,[target.source]:{...table,rows:[record]}}}).find(e=>e.source===target.source)!;setCreatedParent(parent);void onSaved();
 }else if(postWithTasks){
  Object.assign(initial,form);
  if(result.values)savedValues.current=result.values;
  requestId.current=crypto.randomUUID();
  await onSaved();
 }else{void onSaved();onClose();}}catch(reason){
  setError(reason instanceof Error?reason.message:'Could not save');
  if(postWithTasks)void onSaved().catch(()=>{});
 }finally{posting.current=false;setSaving(false);}};
 useEffect(()=>{const keyboard=(event:KeyboardEvent)=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='s'){if(formElement.current?.closest('[role=dialog]')!==Array.from(document.querySelectorAll('[role=dialog]')).at(-1))return;event.preventDefault();if((changed||teamDirty||creatorDirty||settingsDirty||financeDirty||publishingDirty)&&canEdit&&!saving)void save();}};window.addEventListener('keydown',keyboard);return()=>window.removeEventListener('keydown',keyboard);});
 const attachExisting=async()=>{if(!entry||!existingTask||!taskTable)return;const task=taskTable.rows.find(row=>row.id===existingTask);if(!task)return;const ref=relationship(entry);setSaving(true);setError('');try{await enqueueSave({url:'/api/studio',payload:{sheet:'Tracker',id:task.id,changes:{[typeField]:ref.type,[refField]:ref.id},expectedValues:{[typeField]:value(taskTable,task,typeField),[refField]:value(taskTable,task,refField)},requestId:crypto.randomUUID()},fieldColumns:Object.fromEntries(taskTable.schema.fields.map(f=>[f.name,f.column-1])),label:'Link task '+task.id,entity:'Tracker:'+task.id,href:'/studio?item='+encodeURIComponent('Tracker:'+task.id)});await onSaved();setExistingTask('');}catch(reason){setError(reason instanceof Error?reason.message:'Could not link task');}finally{setSaving(false);}};
 const updateTask=async(row:RecordRow,status:string)=>{if(taskBusy||!taskTable)return;setTaskBusy(row.id);setError('');try{await writeStudio(data,'Tracker',row,{Status:status});await onSaved();}catch(reason){setError(reason instanceof Error?reason.message:'Could not update task');}finally{setTaskBusy('');}};
 const updateTaskField=async(row:RecordRow,name:string,next:string)=>{if(shared||taskBusy||!taskTable||next===value(taskTable,row,name))return;setTaskBusy(row.id);setError('');try{await writeStudio(data,'Tracker',row,{[name]:next});await onSaved();}catch(reason){setError(reason instanceof Error?reason.message:'Could not update task');}finally{setTaskBusy('');}};
 if(!table)return null;
 const renderField=(field:Field)=>{
 const locked=!canEdit||!field.editable||field.id||field.formulaControlled||target.source==='Planner'&&protectedContent.has(field.name)||!!target.parent&&[typeField,refField].includes(field.name);
 const label=field.name==='No Ads'?'Ads Status':target.source==='Project'&&field.name==='KPI / Target'?'KPI Summary':target.source==='Project'&&field.name==='Actual Result'?'Result Summary':field.name;
 if(parentWorkspace&&field.name==='Budget (THB)')return <div className="studio-budget-summary" key={field.name}><span>Saved project budget · reference</span><div><output aria-label="Project budget summary">{form[field.name]?Number.isFinite(Number(form[field.name]))?Number(form[field.name]).toLocaleString()+' THB':form[field.name]:'Not set'}</output>{(!shared||sharedProject?.kpi)&&<Button type="button" variant="outline" onClick={openBudget}>View structure<ExternalLink size={14}/></Button>}</div></div>;
 if(target.source==='Tracker'&&field.name==='Task Brief')return <label className="studio-field-wide" key={field.name}>{label}<Textarea aria-label={label} rows={5} value={form[field.name]||''} readOnly={locked} placeholder={locked?'No task brief added':'Describe the requirements, instructions and expected result…'} onChange={e=>set(field.name,e.target.value)}/></label>;
 if(field.name==='Brief or Raw Assets Link')return <div className="studio-field-wide studio-rich-field" key={field.name}><span>{label}</span><RichBrief value={form[field.name]||''} onChange={next=>set(field.name,next)} readOnly={locked}/></div>;
 if(target.source==='Tracker'&&field.name===refField&&!target.parent){const type=form[typeField],source=type==='Content'?'Planner':type==='Project'?'Project':type==='Exhibition'?'Exhibition':null;const choices=all.filter(item=>item.source===source&&all.filter(other=>other.source===source&&other.record.id===item.record.id).length===1);return <label className={/description|remark|note|caption|objective|brief|word|audience|result|equipment|logistic|staffing|kpi|material|plan/i.test(field.name)&&!/platform/i.test(field.name)?'studio-field-wide':''} key={field.name}>{label} (optional)<select disabled={locked||!source} aria-label={label} value={form[field.name]} onChange={e=>set(field.name,e.target.value)}><option value="">Optional · select related record…</option>{choices.map(item=><option key={item.key} value={item.record.id}>{item.title} · {item.record.id}</option>)}</select></label>;}
 if(target.source==='Tracker'&&field.name===typeField&&!target.parent)return <label className={/description|remark|note|caption|objective|brief|word|audience|result|equipment|logistic|staffing|kpi|material|plan/i.test(field.name)&&!/platform/i.test(field.name)?'studio-field-wide':''} key={field.name}>{label}<select disabled={locked} aria-label={label} value={form[field.name]} onChange={e=>{set(field.name,e.target.value);set(refField,'');}}><option value="">No linked record (standalone task)</option>{['General','Branding'].includes(form[field.name])&&<option value={form[field.name]}>{form[field.name]} · standalone task</option>}{['Content','Project','Exhibition'].filter(type=>!field.options?.length||field.options.includes(type)).map(type=><option key={type}>{type}</option>)}</select></label>;
 return <label data-field={field.name} className={/description|remark|note|caption|objective|brief|word|audience|result|equipment|logistic|staffing|kpi|material|plan/i.test(field.name)&&!/platform/i.test(field.name)?'studio-field-wide':''} key={field.name}>{label}{field.formulaControlled||field.derived?<small>Calculated automatically</small>:null}{locked?<div className="studio-link-field"><Input value={(isContentWorkspace&&field.name==='Prior/Status'?entry?.status:form[field.name])|| (field.id?'Generated automatically':'')} readOnly/>{/^https?:\/\//i.test(form[field.name]||'')&&<a href={form[field.name]} target="_blank" rel="noopener noreferrer" aria-label={'View '+label}><ExternalLink/></a>}</div>:<FieldControl label={label} field={isContentWorkspace&&field.name==='Assigned by'?{...field,options:undefined}:field} current={form[field.name]||''} onChange={next=>set(field.name,next)}/>}</label>;
 };
 const visibleFields=table.schema.fields.filter(field=>field.name&&!field.name.startsWith('[Help]'));
 const titleField=TITLE_FIELD[target.source],titleSchema=visibleFields.find(f=>f.name===titleField);
 const LEGACY_TOUR_FIELDS=['Departure Date','Booking Deadline','Minimum Pax','Maximum Pax','Confirmed Pax'];
 const isTour=target.source==='Project'&&form['Project Type']?.trim().toLowerCase()==='join tour';
 const layout=EDITOR_GROUPS[target.source].filter(g=>g.title!=='Tour & booking'||isTour||g.fields.some(f=>!!form[f])).map(g=>({...g,title:editorCategory==='Exhibitions'&&g.title==='Project details'?'Event details':g.title,fields:[...g.fields]}));
 if(isTour){const tour=layout.find(g=>g.title==='Tour & booking');if(tour){tour.fields=['Booking / CTA Link'];/* Departure, booking close and other dates are Important dates in Timeline; pax is an optional Progress highlight. */layout.forEach(g=>{if(g!==tour)g.fields=g.fields.filter(f=>f!=='Booking Deadline');});layout.splice(layout.indexOf(tour),1);layout.unshift(tour);}}
 const groups=layout.map(group=>({...group,fields:group.fields.map(name=>visibleFields.find(f=>f.name===name&&f.name!==titleField&&f.name!==(target.source==='Planner'?'Prior/Status':'Status'))).filter((f):f is Field=>!!f)}));
 const used=new Set(groups.flatMap(g=>g.fields.map(f=>f.name)));if(!isTour&&!layout.some(g=>g.title==='Tour & booking'))for(const field of (EDITOR_GROUPS.Project.find(g=>g.title==='Tour & booking')?.fields||[]))used.add(field);const remaining=visibleFields.filter(f=>!(isTour&&LEGACY_TOUR_FIELDS.includes(f.name)&&!form[f.name]))/* older tours keep showing values already filled in */.filter(f=>f.name!==titleField&&f.name!==(target.source==='Planner'?'Prior/Status':'Status')&&!used.has(f.name));if(remaining.length)groups.push({title:'Additional details',fields:remaining});
 const activeDetailTab=!shared&&['Assignment ownership',...(target.source==='Project'?['Project setup']:[])].includes(detailTab)?detailTab:groups.some(g=>g.title===detailTab&&g.fields.length)?detailTab:groups.find(g=>g.fields.length)?.title;
 const taskParent=entry?parentOf(data,entry):undefined;
 const statusField=visibleFields.find(f=>f.name===(target.source==='Planner'?'Prior/Status':'Status'));
 const reconcileParent=!!entry&&['Planner','Project'].includes(entry.source)&&completed(data,entry.status,entry.source)&&!!data.permissions.Tracker?.edit&&linkedTasks(data,entry).some(row=>!terminal(data,value(taskTable!,row,'Status'),'Tracker')&&!(entry.source==='Planner'&&postPublicationTask(data,entry.record,row)));
 const canMark=!data.projectOnly&&entry&&!!target.record&&canEdit&&statusField?.editable&&!statusField.formulaControlled&&(reconcileParent||!completed(data,entry.status,entry.source))&&(target.source==='Planner'?statusField.options?.includes('Posted')||!statusField.options?.length:!!completionValue(table));
 const openTask=(next:EditTarget)=>{if(next.record&&taskRows.some(row=>row.id===next.record?.id)){setVisitedTasks(ids=>ids.includes(next.record!.id)?ids:[...ids,next.record!.id]);setExpandedTasks(ids=>ids.includes(next.record!.id)?ids:[...ids,next.record!.id]);const node=Array.from(taskList.current?.querySelectorAll<HTMLElement>('[data-timeline-task]')||[]).find(node=>node.dataset.timelineTask===next.record!.id)?.querySelector<HTMLElement>('article');node?.scrollIntoView({block:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});node?.focus({preventScroll:true});}else open(next);};
 const taskStatusField=taskTable?.schema.fields.find(field=>field.name==='Status');
 const sequenceField=taskTable?.schema.fields.find(field=>field.name==='Sequence');
 const canSequence=!shared&&!!sequenceField?.editable&&!sequenceField.formulaControlled&&!!data.permissions.Tracker?.edit;

 const moveTask=async(row:RecordRow,index:number)=>{
  if(!entry||taskBusy||!canSequence)return;
  setTaskBusy(row.id);try{const order=planTaskMove(data,entry,row,index);await enqueueSave({url:'/api/studio',payload:{sheet:'Tracker',id:row.id,order,requestId:crypto.randomUUID()},label:'Reorder tasks',entity:'Tracker:'+row.id,href:'/studio?item='+encodeURIComponent(entry.source+':'+entry.record.id)});await onSaved();}catch(reason){setError(reason instanceof Error?reason.message:'Could not reorder task');}finally{setTaskBusy('');}
 };
 const captureTaskRects=()=>{taskRects.current=new Map(Array.from(taskList.current?.querySelectorAll<HTMLElement>('[data-timeline-task]')||[]).map(node=>[node.dataset.timelineTask||'',node.getBoundingClientRect()]));};
 const endTaskDrag=(cancel=true)=>{if(cancel){captureTaskRects();setPreviewOrder(null);}const pointer=pointerDrag.current;pointerDrag.current=null;if(pointer?.node.hasPointerCapture(pointer.pointerId))pointer.node.releasePointerCapture(pointer.pointerId);dragPreview.current?.remove();dragPreview.current=null;setDragTask('');setDropIndex(null);};
 const startTaskDrag=(event:PointerEvent<HTMLElement>,row:RecordRow)=>{
  if(!canSequence||taskBusy||event.button!==0||(event.target as HTMLElement).closest('input,textarea,select,button,a,summary,label,form'))return;
  if(event.pointerType==='touch'&&!(event.target as HTMLElement).closest('.task-timeline-number'))return;
  event.stopPropagation();event.preventDefault();event.currentTarget.focus({preventScroll:true});event.currentTarget.setPointerCapture(event.pointerId);liveDragOrder.current=taskRows.map(task=>task.id);pointerDrag.current={id:row.id,x:event.clientX,y:event.clientY,pointerId:event.pointerId,node:event.currentTarget,active:false};
 };
 const moveTaskDrag=(event:PointerEvent<HTMLElement>)=>{
  const pointer=pointerDrag.current;if(!pointer||pointer.pointerId!==event.pointerId)return;event.stopPropagation();event.preventDefault();
  if(!pointer.active){if(Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)<6)return;pointer.active=true;setPreviewOrder(liveDragOrder.current);setDragTask(pointer.id);const rect=pointer.node.getBoundingClientRect(),preview=pointer.node.cloneNode(true) as HTMLElement;preview.className+=' task-drag-preview';preview.style.cssText=`position:fixed;left:0;top:0;width:${Math.min(rect.width,640)}px;pointer-events:none;margin:0;z-index:1000;`;preview.removeAttribute('tabindex');preview.setAttribute('aria-hidden','true');document.body.appendChild(preview);dragPreview.current=preview;}
  const preview=dragPreview.current;if(preview){const width=preview.getBoundingClientRect().width;preview.style.left=Math.max(8,Math.min(event.clientX+14,window.innerWidth-width-8))+'px';preview.style.top=Math.min(event.clientY+14,window.innerHeight-preview.getBoundingClientRect().height-8)+'px';}
  const list=taskList.current;if(!list)return;const rect=list.getBoundingClientRect();if(event.clientX<rect.left-40||event.clientX>rect.right+40)return;
  const other=liveDragOrder.current.filter(id=>id!==pointer.id),nodes=new Map(Array.from(list.querySelectorAll<HTMLElement>('[data-timeline-task]')).map(node=>[node.dataset.timelineTask,node]));
  const index=other.filter(id=>{const r=nodes.get(id)?.getBoundingClientRect();return r&&event.clientY>r.top+r.height/2;}).length;setDropIndex(index);
  const ids=[...other];ids.splice(index,0,pointer.id);if(ids.join('|')!==liveDragOrder.current.join('|')){captureTaskRects();liveDragOrder.current=ids;setPreviewOrder(ids);}
 };
 const dropTaskDrag=(event:PointerEvent<HTMLElement>)=>{
  const pointer=pointerDrag.current;if(!pointer||pointer.pointerId!==event.pointerId)return;event.stopPropagation();event.preventDefault();const rect=taskList.current?.getBoundingClientRect(),inside=rect&&event.clientX>=rect.left-40&&event.clientX<=rect.right+40&&event.clientY>=rect.top-30&&event.clientY<=rect.bottom+30;
  const next=liveDragOrder.current.indexOf(pointer.id),from=taskRows.findIndex(row=>row.id===pointer.id),moving=taskRows[from];if(pointer.active&&inside&&canSequence&&moving&&next>=0&&next!==from){void moveTask(moving,next);endTaskDrag(false);}else endTaskDrag();
 };
 const insertTask=(index:number,assignee='',department='')=>{
  if(!entry||!target.record)return;
  setError('');let sequence='';try{sequence=insertionSequence(data,taskRows,index);}catch{sequence=String((index+1)*1024);}
  setLinkedEditor({source:'Tracker',parent:entry,placement:{...relationship(entry),before:taskRows[index]?.id,after:taskRows[index-1]?.id},defaults:{Status:taskStatusField?.options?.find(option=>/^not started$/i.test(option))||'',Sequence:sequence,'Workflow Stage':taskTable&&taskRows.length?value(taskTable,taskRows[Math.min(index,taskRows.length-1)],'Workflow Stage'):'',[typeField]:relationship(entry).type,[refField]:entry.record.id,...(assignee?{'Assigned To':assignee}:{})},...(department?{taskDepartment:department}:{})});
 };
 const aiParent=entry&&target.record&&(entry.source==='Planner'||entry.source==='Project')?{source:entry.source as 'Planner'|'Project',id:entry.record.id,title:entry.title}:null;
 const approvals=approvalState.data?.approvals.filter(a=>a.state!=='cancelled')||[];
 const approvalFor=(id:string)=>approvals.find(a=>a.task===id);
 const stepTasks:StepTask[]=taskTable?taskRows.map(row=>({id:row.id,title:approvalFor(row.id)?.title||value(taskTable,row,'Task Description')||row.id,index:visibleTaskRows.findIndex(task=>task.id===row.id),done:completed(data,value(taskTable,row,'Status'),'Tracker'),approval:!!(approvalFor(row.id)||row.approval)})):[];
 const afterApproval=async(message='')=>{setApprovalDialog(null);setApprovalNotice(message);await onSaved();setApprovalVersion(v=>v+1);};
 // Never send an approval for unsaved or failed edits: the approver must see what is saved.
 const requestApproval=(dialog:{placement?:{before?:string;after?:string;index:number};preselect?:string[]})=>{if(changed||hasChildChanges){setError('Save your edits before requesting approval, so the approver sees the saved version.');return;}setError('');setApprovalDialog({kind:'create',...dialog});};
 const runApprovalAction=async(task:string,action:'send'|'remind'|'cancel'|'reassign')=>{const a=approvalFor(task);if(!a)return;if(action==='reassign'){setApprovalDialog({kind:'reassign',task});return;}if(action==='cancel'&&!await askConfirm('Cancel this approval request? It stays in history.','Cancel request',true))return;try{await approvalAction(task,action,a.revision);await afterApproval(action==='remind'?'Reminder sent in the app.':'');}catch(e){setError(e instanceof Error?e.message:'Could not update the approval.');}};
 const reviewed=reviewing?approvals.find(a=>a.task===reviewing):undefined;
 const production=stepTasks.filter(t=>!t.approval),openApprovals=approvals.filter(a=>['planned','active','changes','rejected','attention'].includes(a.state));
 const approvalPanel=<>{approvalNotice&&<p className="approval-note" role="status">{approvalNotice}</p>}{approvalState.error&&approvalRecord&&<p className="approval-note" role="alert">Approval steps could not be loaded. Tasks are unaffected. <button type="button" onClick={()=>void approvalState.reload()}>Retry</button></p>}
  {approvals.length>0&&<p className="approval-progress-line"><span>Production <b>{production.filter(t=>t.done).length}/{production.length} tasks</b></span><span>Approval <b>{openApprovals.length?openApprovals.map(a=>stateLabel(a,a.progress)+' · '+a.approverName).join(', '):'All decided'}</b></span></p>}
  {reviewed&&!stepTasks.some(t=>t.id===reviewed.task)&&<ApprovalReview approval={reviewed} events={approvalState.data?.events||[]} tasks={stepTasks} me={data.currentUser?.email||''} onClose={()=>setReviewing(null)} onDone={()=>void afterApproval('Decision saved.')} onOpenCreative={isContentWorkspace?()=>{setReviewing(null);setContentTab('Creative');}:undefined}/>}
  {taskPick?.mode==='person'&&<TaskForPerson project={entry?.source==='Project'&&target.record?{id:entry.record.id,title:entry.title}:undefined} onClose={()=>setTaskPick(null)} onPick={(name,department)=>{const at=taskPick.index;setTaskPick(null);insertTask(at,name,department);}}/>}
  {taskPick?.mode==='ai'&&aiParent&&<TaskForAi parent={aiParent} onClose={()=>setTaskPick(null)} onSaved={async()=>{setTaskPick(null);setApprovalNotice('AI task assigned. It appears in the timeline and in AI Workforce.');await onSaved();}}/>}
  {approvalDialog?.kind==='create'&&approvalRecord&&<ApprovalEditor record={approvalRecord} tasks={stepTasks} people={approvalState.data?.people||[]} placement={approvalDialog.placement} preselect={approvalDialog.preselect} publishingAllowed={isContentWorkspace} onClose={()=>setApprovalDialog(null)} onSaved={warning=>void afterApproval(warning||'Approval step added.')}/>}
  {approvalDialog?.kind==='templates'&&approvalRecord&&<TemplateDialog record={approvalRecord} people={approvalState.data?.people||[]} hasSteps={taskRows.length>0} onClose={()=>setApprovalDialog(null)} onApplied={warnings=>void afterApproval(warnings.length?warnings.join(' '):'Template applied.')}/>}
  {approvalDialog?.kind==='reassign'&&approvalFor(approvalDialog.task)&&<ReassignDialog approval={approvalFor(approvalDialog.task)!} people={approvalState.data?.people||[]} onClose={()=>setApprovalDialog(null)} onDone={()=>void afterApproval('Approval reassigned.')}/>}
 </>;
 const insertion=(index:number)=>!shared&&!duplicate&&canSequence&&!!target.record&&data.permissions.Tracker?.edit&&<div className={'content-task-insert'+(dragTask&&dropIndex===index?' task-drop-gap':'')}><StepMenu compact variant="ghost" label="Insert step" position={index+1} onTask={()=>setTaskPick({mode:'person',index})} onAiTask={aiParent?()=>setTaskPick({mode:'ai',index}):undefined} onApproval={approvalState.data?.canManage?()=>requestApproval({placement:{before:taskRows[index]?.id,after:taskRows[index-1]?.id,index}}):undefined}/></div>;

 const attachTaskControls=<>{linkingTask&&!!target.record&&data.permissions.Tracker?.edit&&!duplicate&&<><div className="studio-attach-task"><select aria-label="Link an existing task" value={existingTask} onChange={e=>setExistingTask(e.target.value)}><option value="">Link an existing task…</option>{taskTable?.rows.filter(row=>!taskRows.some(task=>task.id===row.id)).map(row=><option key={row.id} value={row.id}>{value(taskTable,row,'Task Description')} · {row.id}</option>)}</select><Button variant="outline" disabled={!existingTask||saving} onClick={()=>void attachExisting()}>Link task</Button></div></>}</>;
 const activeTaskRows=taskRows.filter(row=>taskTable&&!terminal(data,value(taskTable,row,'Status'),'Tracker'));
 // A cancelled project also cancels the open tasks of content under it (the content keeps its own status).
 const projectContent=target.source==='Project'&&target.record&&data.tables.Planner?new Set(data.tables.Planner.rows.filter(r=>contentProjectId(data,r)===target.record!.id).map(r=>r.id)):null;
 const contentTaskRows=projectContent&&taskTable?taskTable.rows.filter(row=>value(taskTable,row,'Related Record Type').trim()==='Content'&&projectContent.has(value(taskTable,row,'Content Reference / Planner Row').trim())&&!terminal(data,value(taskTable,row,'Status'),'Tracker')):[];
 const cascadeRows=[...activeTaskRows,...contentTaskRows.filter(row=>!activeTaskRows.some(a=>a.id===row.id))];
 // Named in both cancel dialogs: exactly which open tasks the cancellation also cancels.
 const cascadeList=cascadeRows.length?<div className="studio-cascade-list"><p><b>{cascadeRows.length} open task{cascadeRows.length===1?' is':'s are'} cancelled too</b>, including approval and AI tasks{contentTaskRows.length?', and tasks of content under this project':''}. Finished tasks, KPI records{target.source==='Project'?' and the content items themselves':''} stay as they are.</p><ul>{cascadeRows.slice(0,8).map(row=><li key={row.id}><TaskKindMark row={row} size={18}/>{approvalFor(row.id)?.title||value(taskTable!,row,'Task Description')||row.id}</li>)}</ul>{cascadeRows.length>8&&<p>and {cascadeRows.length-8} more</p>}</div>:<p>No linked tasks are open, so no tasks change.</p>;
 const groupProtected=groupAction?.mode==='complete'&&groupAction.rows.some(row=>taskTable&&requiresExplicitTaskAction((task:RecordRow,name:string)=>value(taskTable,task,name),row));
 const startGroup=(mode:'complete'|'cancel')=>{if(changed||hasChildChanges){setError('Save your task and record edits before changing the group.');return;}setGroupError('');setGroupAction({mode,rows:[...taskRows],requestId:crypto.randomUUID()});};
 const saveGroup=async()=>{if(!entry||!groupAction||!taskTable||groupProtected||taskBusy)return;setTaskBusy('group');setGroupError('');try{
  await enqueueSave({url:'/api/studio',payload:{sheet:entry.source,id:entry.record.id,changes:{},taskGroup:{mode:groupAction.mode,expected:groupAction.rows.map(row=>({id:row.id,values:Object.fromEntries(['Status','Related Record Type','Content Reference / Planner Row','Workflow Stage','Sequence'].map(name=>[name,value(taskTable,row,name)]))}))},requestId:groupAction.requestId},label:(groupAction.mode==='complete'?'Complete remaining tasks for ':'Cancel remaining tasks for ')+entry.title,entity:entry.source+':'+entry.record.id,href:'/studio?item='+encodeURIComponent(entry.source+':'+entry.record.id)+'&tab=Tasks'});
  // Keep the action busy until the server confirms: the editor then shows the saved statuses, not the old ones.
  const job=await waitForSave(groupAction.requestId);
  if(job?.state==='failed'||job?.state==='stopped'){setGroupError(job.error||'The task group was not saved. Check the save queue.');return;}
  setGroupAction(null);await onSaved();
 }catch(reason){setGroupError(reason instanceof Error?reason.message:'Could not save the task group.');}finally{setTaskBusy('');}};
 const finalDateName=entry?.source==='Planner'?'Publish Date':isTour?'Departure Date':'End Date';
 const finalDateField=visibleFields.find(field=>field.name===finalDateName);
 const finalOwnerField=visibleFields.find(field=>field.name===(entry?.source==='Planner'?'Assigned To':'Owner'));
 const finalTaskCard=entry&&entry.source!=='Tracker'&&<TaskDeadlineRow title={entry.source==='Planner'?'Content deadline':'Project deadline'} subtitle={entry.title} owner={finalOwnerField?renderField(finalOwnerField):<label>Owner<span>Unassigned</span></label>} date={entry.source==='Planner'&&entry.record.id?<ContentDeadline fallback={<label>Date<time>{entry.end?dateLabel(entry.end):'Unscheduled'}</time></label>}/>:finalDateField?renderField(finalDateField):<label>Date<time>{dateLabel(entry.end)}</time></label>} status={isContentWorkspace?<label>Status<RecordStatus status={recordPresentation(data,entry)}/></label>:<label>Status{statusField?<StudioStatusSelect value={form[statusField.name]||entry.status} options={statusField.options||[]} disabled={entry.source==='Planner'||!canEdit||!statusField.editable||statusField.formulaControlled||saving} label="Final milestone status" onChange={next=>set(statusField.name,next)}/>:<span>{entry.status}</span>}</label>} disabled={!canEdit||!data.permissions.Tracker?.edit||!taskStatusField?.editable||!!taskStatusField.formulaControlled||!activeTaskRows.length||!!taskBusy} completeDisabled={activeTaskRows.some(row=>!!row.workforceRevision)} shared={shared} onComplete={()=>startGroup('complete')} onCancel={()=>startGroup('cancel')} reason={activeTaskRows.some(row=>!!row.workforceRevision)?'Open AI tasks are accepted one by one, so they must be finished before completing the rest. Cancelling remaining tasks still cancels all of them.':undefined}>
   {/* The content's last step: when and where it publishes, each destination's status and what still blocks it. Shown once. */}
   {isContentWorkspace&&!!target.record&&!duplicate&&<PublishSchedule content={entry.record.id} version={approvalVersion+':'+String(data.syncedAt||'')} onOpenTask={id=>{const row=taskRows.find(task=>task.id===id);if(row)openTask({source:'Tracker',record:row} as EditTarget);}}/>}
  </TaskDeadlineRow>;
 const linkedTaskContent=entry&&entry.source!=='Tracker'&&<section ref={taskList} className="studio-linked-tasks">
  <div className="content-timeline-toolbar"><div><h3>{isContentWorkspace?'Production tasks':'Linked tasks'}</h3>{isContentWorkspace&&<p>Assignments, deadlines and workflow order</p>}</div>{!!target.record&&data.permissions.Tracker?.edit&&!duplicate&&<div className="content-timeline-actions"><StepMenu label="Add step" onTask={()=>setTaskPick({mode:'person',index:taskRows.length})} onAiTask={aiParent?()=>setTaskPick({mode:'ai',index:taskRows.length}):undefined} onApproval={approvalState.data?.canManage?()=>requestApproval({}):undefined} onTemplate={approvalState.data?.canManage?()=>setApprovalDialog({kind:'templates'}):undefined}/><Button type="button" variant="ghost" aria-expanded={linkingTask} onClick={()=>setLinkingTask(!linkingTask)}><Link2 size={15}/>Link existing</Button></div>}</div>
  {attachTaskControls}{approvalPanel}
  {insertion(0)}{taskTable&&taskRows.map(row=>{
   const index=visibleTaskRows.findIndex(task=>task.id===row.id);
   const read=(name:string)=>value(taskTable,row,name);
   const status=read('Status');
   const done=completed(data,status,'Tracker');
   const quiet=done||/^cancell?ed$/i.test(status.trim());
   const title=read('Task Description')||row.id;
   const stage=read('Workflow Stage')||'—';
   const owner=read('Assigned To')||'Unassigned';
   const mine=isMyTask(read('Assigned Email'),read('Assigned To'),data.currentUser?.email||'',data.assigneeNames||[]);
   const deadline=dateLabel(row.rawDates?.Deadline||read('Deadline'))||'No deadline';
   const approval=approvalFor(row.id),approvalRow=!!(approval||row.approval);
   // An open approval review closes from the same expand control: the card has one close action, not two.
     const editTask=()=>{if(approval&&reviewing===approval.task){setReviewing(null);return;}toggleTask(row.id);};
   const statusControl=<select className={done?'is-completed':''} aria-label={'Status for '+row.id} title={approvalRow?'Approval steps change status through Review':undefined} disabled={approvalRow||shared||!!taskBusy||!data.permissions.Tracker?.edit||!taskStatusField?.editable||taskStatusField.formulaControlled} value={status} onChange={event=>void updateTask(row,event.target.value)}>{Array.from(new Set([status,...(taskStatusField?.options||[])])).map(option=><option key={option} value={option}>{option||'No status'}</option>)}</select>;
   const linked=all.find(e=>e.source==='Tracker'&&e.record.id===row.id&&e.record.row===row.row),flow=linked?taskWorkflow(data,linked):undefined;
   const ready=flow?.label==='Ready to proceed',state=done?'done':quiet?'cancelled':ready?'ready':'blocked';
   const canUpdate=!shared&&!!data.permissions.Tracker?.edit;
   const removeTask=async()=>{if(!await askConfirm('Permanently delete this task? It will be removed from all work views and cannot be restored as a task.','Delete task',true))return;setTaskBusy(row.id);try{await enqueueSave({url:'/api/studio',payload:{sheet:'Tracker',id:row.id,changes:{},intent:'deleteTask',expectedValues:Object.fromEntries(taskTable.schema.headers.map(name=>[name,name==='Remarks'&&row.workforceBaseRaw!==undefined?row.workforceBaseRaw:value(taskTable,row,name)])),requestId:crypto.randomUUID()},label:'Delete task',entity:'Tracker:'+row.id,href:'/studio'});setExpandedTasks(current=>current.filter(id=>id!==row.id));await onSaved();}catch(e){setError(e instanceof Error?e.message:'Could not delete task');}finally{setTaskBusy('');}};
   return <div className="task-timeline-step" style={{order:index}} data-timeline-task={row.id} data-last={index===visibleTaskRows.length-1} data-flow={state} data-approval={approvalRow?approval?.state||row.approval?.state||'planned':undefined} data-task-kind={approvalRow?'approval':row.aiAgent?'ai':undefined} key={row.id+':'+row.row}>
    <TaskCard tabIndex={0} title={canSequence?'Drag to reorder. Use Alt and arrow keys to move with the keyboard.':undefined} onKeyDown={event=>{if(event.target!==event.currentTarget||!event.altKey||!canSequence||pointerDrag.current)return;const next=event.key==='ArrowUp'?index-1:event.key==='ArrowDown'?index+1:-1;if(next>=0&&next<taskRows.length){event.preventDefault();void moveTask(row,next);}}} draggable={false} data-reorderable={canSequence&&!taskBusy} onDragStart={event=>event.preventDefault()} onPointerDown={event=>startTaskDrag(event,row)} onPointerMove={moveTaskDrag} onPointerUp={dropTaskDrag} onPointerCancel={()=>endTaskDrag()} onLostPointerCapture={()=>{if(pointerDrag.current)endTaskDrag();}} className={'task-timeline-card'+(mine?' task-timeline-mine':'')+(dragTask===row.id?' task-dragging':'')+(dragTask&&dragTask!==row.id&&dropIndex===index?' task-drop-target':'')} aria-label={'Task '+row.id}>
     <span className="task-timeline-number" aria-label={'Step '+(index+1)}>{index+1}</span>
     <div className="task-timeline-stage">{approvalRow?<span>Approval request · </span>:stage!=='—'&&<span>{stage} · </span>}{approvalRow&&approval?stateLabel(approval,approval.progress):done?'Done':quiet?'Cancelled':ready?'Ready to proceed':flow?.label||'Linked record unavailable'}{mine&&<b>{approvalRow?'My approval':'My task'}</b>}</div>
     <div className="task-timeline-main"><strong className="task-timeline-title">{approvalRow?<TaskKindMark row={{...row,approval:row.approval||(approval as RecordRow['approval'])||({} as NonNullable<RecordRow['approval']>)}}/>:<TaskKindMark row={row} size={26}/>}{approval?.title||title}<TaskDeadlineRule task={row.id} closed={done||quiet}/></strong><div className="task-timeline-controls">
      {row.aiAgent?<div className="task-timeline-owner task-timeline-ai-owner"><small>AI member</small><span><AgentCharacter profile={row.aiAgent as ProfileId} size={22}/><b>{AGENT_IDENTITIES[row.aiAgent as keyof typeof AGENT_IDENTITIES]?.name||row.aiAgent}</b></span><small>Accountable: {owner}</small></div>
       :<div className="task-timeline-owner"><small>Assigned to</small>{canUpdate&&taskTable.schema.fields.some(f=>f.name==='Assigned To'&&f.editable&&!f.formulaControlled)?<PersonPicker label={'Assigned to for '+row.id} title={approvalRow?'Change the approver with Reassign':undefined} disabled={approvalRow||!!taskBusy} value={read('Assigned To')} allowEmpty fallback={Array.from(new Set([read('Assigned To'),...(taskTable.schema.fields.find(f=>f.name==='Assigned To')?.options||[])])).filter(Boolean)} onPick={(name,department)=>{void updateTaskField(row,'Assigned To',name);if(department)void fetch('/api/work/task-department',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task:row.id,department})});}}/>:owner}</div>}<label className="task-timeline-deadline"><small>Deadline</small><TaskDeadlineField task={row.id} label={deadline}>{canUpdate&&taskTable.schema.fields.some(f=>f.name==='Deadline'&&f.editable&&!f.formulaControlled)?<DateInput key={read('Deadline')} aria-label={'Deadline for '+row.id} type={isoDate(read('Deadline'))||!read('Deadline')?'date':'text'} defaultValue={isoDate(read('Deadline'))||read('Deadline')} disabled={!!taskBusy} onBlur={e=>void updateTaskField(row,'Deadline',e.currentTarget.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/>:deadline}</TaskDeadlineField>{taskLate(data,row)&&<b className="studio-overdue">Overdue</b>}</label>
      {statusControl}<Button type="button" variant="ghost" size="icon" aria-label={'View task '+row.id} title="Expand or collapse task" aria-expanded={expandedTasks.includes(row.id)} onClick={editTask}><Eye size={17}/></Button>
      <Button type="button" variant="ghost" size="icon" aria-label={'Complete task '+row.id} title={approvalRow?'Approval steps are decided through Review, never by completing':done?'Completed':'Complete this task and earlier ordinary steps'} disabled={approvalRow||!canUpdate||!!taskBusy||quiet||!completionValue(taskTable)} onClick={()=>void updateTask(row,completionValue(taskTable))}><CheckCircle2 size={18}/></Button>
      {canUpdate?<Button type="button" variant="ghost" size="icon" aria-label={'Delete task '+row.id} title="Permanently delete task" disabled={!!taskBusy} onClick={()=>void removeTask()}><X size={16}/></Button>:<span className="task-action-space" aria-hidden="true"/>}
     </div></div>
     {approval&&reviewing===approval.task&&<ApprovalReview inCard approval={approval} events={approvalState.data?.events||[]} tasks={stepTasks} me={data.currentUser?.email||''} onClose={()=>setReviewing(null)} onDone={()=>void afterApproval('Decision saved.')} onOpenCreative={isContentWorkspace?()=>{setReviewing(null);setContentTab('Creative');}:undefined}/>}
     {approval&&reviewing!==approval.task&&<ApprovalStepInfo approval={approval} tasks={stepTasks} me={data.currentUser?.email||''} canManage={!!approvalState.data?.canManage} onReview={()=>setReviewing(approval.task)} onAction={action=>void runApprovalAction(approval.task,action)}/>}
     {<div className="task-timeline-details" hidden={!expandedTasks.includes(row.id)}>

      {visitedTasks.includes(row.id)&&<RecordEditor inline target={{source:'Tracker',record:row}} data={data} onClose={()=>toggleTask(row.id)} onSaved={onSaved} onOpen={open} saveOverride={saveOverride} onDirtyChange={dirtyCallbacks.current.get(row.id)||dirtyCallback(row.id)} taskFooter={linked&&<WorkflowNotice entry={linked} data={data} detail compactDetails onView={previous=>openTask({source:'Tracker',record:previous.record})} onNotify={canUpdate?(task,waiting)=>setNotification({task,waiting}):undefined}/>}/>}


      {!approvalRow&&approvalState.data?.canManage&&canSequence&&<Button variant="outline" onClick={()=>requestApproval({placement:{after:row.id,before:taskRows[index+1]?.id,index:index+1},preselect:[row.id]})}><ShieldCheck size={15}/>Request approval</Button>}
      {linked&&taskLate(data,row)&&canUpdate&&<Button variant="outline" onClick={()=>setNotification({task:linked})}><Mail/>Notify owner</Button>}{lastNotified[row.id]&&<small>Last notified: {new Date(lastNotified[row.id]).toLocaleString()}</small>}
     </div>}
    </TaskCard>{insertion(index+1)}</div>;
  })}
  {!taskRows.length&&<p>{target.record?'No linked tasks.':'Save the content before assigning or linking tasks.'}</p>}{finalTaskCard}</section>;
 const selectTaskSection=(section:string)=>{setTaskSection(section);if(section==='My follow-up')setFollowupVisited(true);};
 const taskNavigation=!shared&&<TaskSectionTabs value={taskSection} onChange={selectTaskSection}/>;
 const taskWorkspace=<><div hidden={!shared&&taskSection!=='Linked tasks'}>{linkedTaskContent}</div>{!shared&&followupVisited&&entry&&<div className="task-followup-content" hidden={taskSection!=='My follow-up'}><FollowupPanel initialOpen reference={'marketing:'+entry.source+':'+entry.record.id} onSaved={onSaved}/></div>}</>;
 const titleInput=titleSchema&&<div className="studio-editor-title"><label>Content Title<Input aria-label={titleSchema.name} required placeholder={target.source==='Planner'?'Name this content':target.source==='Project'?'Name this project':'Name this task'} value={form[titleSchema.name]} readOnly={!canEdit||!titleSchema.editable||titleSchema.formulaControlled} onChange={event=>set(titleSchema.name,event.target.value)}/></label></div>;
 const cancelValue=statusField?.options?.find(option=>/^cancell?ed$/i.test(option));
 const cancelButton=!!target.record&&canEdit&&statusField?.editable&&!statusField.formulaControlled&&!/^cancell?ed$/i.test(entry?.status||'')&&<Button type="button" variant="ghost" className="content-cancel-button" disabled={!cancelValue||saving} title={cancelValue?'Cancel this content':'Cancellation is unavailable in the sheet status options'} onClick={()=>setCancelling(true)}>Cancel Content</Button>;
 const markButton=canMark&&(!isContentWorkspace||reconcileParent||!/^published$|^cancell?ed$/i.test(entry.status.trim()))&&<Button type="button" className="studio-mark-button" disabled={saving||creativeBusy||!!taskBusy} onClick={()=>setMarking(true)}><CheckCircle2/>{reconcileParent?'Complete remaining tasks':target.source==='Planner'?'Mark Posted':'Mark Complete'}</Button>;
 const taskField=(name:string)=>{const field=visibleFields.find(field=>field.name===name);return field?renderField(field):null;};
 const taskForm=<form ref={formElement} className="studio-editor-form task-inline-form" onSubmit={event=>{event.preventDefault();if(canEdit)void save();}}>
  <TaskEditFields id={target.record?.id} title={inline&&titleSchema?renderField(titleSchema):undefined} render={taskField}/>
  {error&&<p className="studio-error" role="alert">{error}</p>}
  <div className="task-inline-actions"><div className="task-inline-workflow">{taskFooter}</div>{inline&&canEdit&&<Button className="task-save-button" type="submit" disabled={!changed||saving}>{saving?'Saving…':'Save Changes'}</Button>}</div>
 </form>;
 if(inline)return taskForm;
 if(target.source==='Tracker')return <RecordPopup onClose={close} className="studio-task-editor task-standalone-workspace"><RecordPopupHeader><DialogTitle><Input aria-label={titleSchema?.name||'Task Description'} value={form[titleField]||''} placeholder={target.record?'Task title':'New task'} readOnly={!canEdit||!titleSchema?.editable||titleSchema.formulaControlled} onChange={event=>set(titleField,event.target.value)}/></DialogTitle>{statusField&&<div className="studio-entity-status"><StudioStatusSelect value={form[statusField.name]||''} options={statusField.options||[]} disabled={!canEdit||!statusField.editable||statusField.formulaControlled||saving} label="Workflow status" onChange={next=>set(statusField.name,next)}/></div>}<DialogDescription>Task · {target.programTask?'Tour program':taskParent||target.parent?'Linked record':'Unlinked'}{form['Assigned To']?' · '+form['Assigned To']:''}</DialogDescription></RecordPopupHeader>
 {!target.programTask&&!shared&&<TaskSectionTabs standalone value={taskSection} onChange={selectTaskSection}/>}
 <div className="studio-editor-scroll"><div hidden={taskSection!=='Linked tasks'} className="studio-linked-tasks"><TaskCard aria-label="Task details"><div className="task-timeline-details">{!target.programTask&&!target.record&&<RequesterField value={ownershipRequester} onChange={setOwnershipRequester} disabled={saving}/>}{taskForm}</div></TaskCard></div>{!target.programTask&&!shared&&followupVisited&&entry&&<div hidden={taskSection!=='My follow-up'}><FollowupPanel initialOpen reference={'marketing:'+entry.source+':'+entry.record.id} onSaved={onSaved}/></div>}</div>
 <div className="studio-editor-actions task-editor-footer"><div className="task-footer-secondary">{!target.programTask&&!shared&&entry&&<ShareButton records={[studioReference(entry.source,entry.record.id,entry.category)]}/>}{canMark&&<Button type="button" disabled={saving} onClick={()=>void save(true)}><CheckCircle2/>Mark Complete</Button>}{taskParent&&<Button type="button" variant="outline" onClick={()=>open({source:taskParent.source,record:taskParent.record})}><ExternalLink/>View linked record</Button>}</div><div className="task-footer-primary"><Button type="button" variant="outline" disabled={saving} onClick={close}>Cancel</Button>{canEdit&&<Button className="studio-save-button" disabled={!changed||saving} onClick={()=>void save()}>{saving?'Saving…':'Save Changes'}</Button>}</div></div>
 {discardAction&&<Dialog open onOpenChange={open=>{if(!open)setDiscardAction(null);}}><DialogContent><DialogHeader><DialogTitle>Discard unsaved changes?</DialogTitle></DialogHeader><Button onClick={()=>{const action=discardAction;setDiscardAction(null);action();}}>Discard changes</Button><Button variant="outline" onClick={()=>setDiscardAction(null)}>Keep editing</Button></DialogContent></Dialog>}
 </RecordPopup>;
 if(waiting&&!confirmed)return <RecordPopup onClose={onClose}><DialogTitle>{error?'Check the save queue':'Saving content'}</DialogTitle>{error?<p className="studio-error" role="alert">{error}</p>:<p role="status">Destinations open after confirmation. Check the save queue if this takes longer than expected.</p>}<Button onClick={onClose}>Close</Button></RecordPopup>;
 if(confirmed&&table)return <RecordEditor key={confirmed.id} data={{...data,tables:{...data.tables,Planner:{...table,rows:[...table.rows.filter(r=>r.id!==confirmed.id),confirmed]}}}} target={{source:'Planner',record:confirmed,tab:'Creative'} as EditTarget} onClose={onClose} onSaved={onSaved} onOpen={onOpen} onPerformance={onPerformance}/>;
 if(createdParent)return <Dialog open onOpenChange={isOpen=>{if(!isOpen)onClose();}}><DialogContent className="studio-record-editor sm:max-w-4xl" showCloseButton={false}><DialogHeader><DialogTitle>Suggested tasks</DialogTitle><DialogDescription>The record is saved. Tasks are created only when you add them.</DialogDescription></DialogHeader><TaskRecommendations parent={createdParent} data={data} onDone={onClose} onSaved={onSaved}/></DialogContent></Dialog>;
 return <RecordPopup onClose={close} data-popup-section={parentWorkspace?parentTab==='Tasks'&&shared?'SharedTasks':parentTab:undefined} onEscapeKeyDown={event=>{if(pointerDrag.current){event.preventDefault();event.stopPropagation();endTaskDrag();}}} className={isContentWorkspace?'studio-content-editor':parentWorkspace?'studio-parent-workspace'+(shared?' studio-shared-project':''):'studio-task-editor'}>{isContentWorkspace&&entry?<><ContentWorkspace entry={entry} data={data} fields={visibleFields.filter(field=>field.name!==titleField&&!/^(editorial )?notes?$/i.test(field.name))} form={form} formRef={formElement} tab={contentTab} onTab={setContentTab} renderField={renderField} renderTitle={titleInput} taskContent={taskWorkspace} taskNavigation={taskNavigation} ownershipContent={!shared&&target.record?.id?<OwnershipPanel reference={'marketing:'+target.source+':'+target.record.id}/>:undefined} onPerformance={onPerformance?()=>{if(changed||publishingDirty)setDiscardAction(()=>()=>onPerformance(entry));else onPerformance(entry);}:undefined} title={form[titleField]||entry.title} onSubmit={()=>{if(canEdit)void save();}} onSet={set} canEdit={canEdit} onCreativeBusy={setCreativeBusy} contentDirty={changed} onPublishingDirty={setPublishingDirty} onApproval={setApprovalPrompt} destinationSaveRef={destinationSave} destination={target.destination} canEditTasks={!shared&&!!data.permissions.Tracker?.edit&&!!data.tables.Tracker?.schema.fields.some(f=>f.name==='Deadline'&&f.editable&&!f.formulaControlled)} onTasksSaved={onSaved}/>{duplicate&&<p className="studio-error" role="alert">This content ID is duplicated. Editing is unavailable.</p>}{error&&<p className="studio-error" role="alert">{error}</p>}
 <div className="content-workspace-footer"><div className="content-footer-secondary">{!target.record&&<RequesterField value={ownershipRequester} onChange={setOwnershipRequester} disabled={saving}/>}{!shared&&entry.record.id&&<ShareButton records={[studioReference(entry.source,entry.record.id,entry.category)]}/>}{(reconcileParent&&markButton)||(/^(posted|published)$/i.test(entry.status.trim())&&<span className="content-posted-state"><CheckCircle2 size={16}/>Posted</span>)}{cancelButton}</div><div className="content-footer-primary"><span className="content-save-state" role="status">{creativeBusy?'Saving…':changed||publishingDirty?'Unsaved changes':hasChildChanges?'Unsaved task details':'No unsaved changes'}</span><Button type="button" variant="outline" onClick={close} disabled={saving||creativeBusy||!!taskBusy}>Cancel</Button>{canEdit&&<Button className="content-save-button" type="button" onClick={()=>void save(false,undefined,!!approvalPrompt)} disabled={(!approvalPrompt&&!changed&&!publishingDirty)||saving||creativeBusy||!!taskBusy}>{saving?'Saving…':approvalPrompt?'Save + approve auto-post':target.record?'Save Changes':'Create & continue'}</Button>}</div></div></>:<><RecordPopupHeader><DialogTitle aria-label={form[titleField]||'New record'}><Input tabIndex={shared?-1:undefined} aria-label={titleSchema?.name||'Entity name'} value={form[titleField]||''} placeholder={target.record?'Untitled record':'New '+(isTour?'tour':target.source.toLowerCase())} readOnly={!canEdit||!titleSchema?.editable||titleSchema?.formulaControlled} onChange={e=>set(titleField,e.target.value)}/></DialogTitle><div className="studio-entity-status">{/^https?:\/\//i.test(form['Drive Folder / Brief']||form['Drive Folder / Documents']||'')&&<a className="studio-folder-link" href={form['Drive Folder / Brief']||form['Drive Folder / Documents']} target="_blank" rel="noopener noreferrer" aria-label="Open project folder"><FolderOpen size={19}/></a>}{statusField&&<StudioStatusSelect value={form[statusField.name]||''} options={statusField.options||[]} disabled={!canEdit||!statusField.editable||statusField.formulaControlled||saving} label="Workflow status" onChange={next=>set(statusField.name,next)}/>}</div><DialogDescription>{target.record?.id||'New record'} · {isTour?'Join Tour':editorCategory==='Exhibitions'?'Exhibition':target.source==='Project'?'Project':'Exhibition'}{form.Owner?' · '+form.Owner:form['Assigned To']?' · '+form['Assigned To']:''}{(form['Start Date']||form.Deadline||form['End Date']||form['Departure Date'])&&<span className="studio-entity-dates">{[form['Start Date'],form['Departure Date']||form['End Date']||form.Deadline].filter(Boolean).map(d=>dateLabel(d)).join(' – ')}</span>}</DialogDescription></RecordPopupHeader>{parentWorkspace&&<nav className="studio-parent-tabs popup-nav popup-nav-primary" aria-label="Item sections">{((['Details',...(target.source==='Project'?['Team']:[]),'Creators','KPIs','Tasks',...(!shared&&target.source==='Project'?['Timeline','Budget','Partners','Documents']:[]),'History'] as NonNullable<EditTarget['tab']>[])).filter(tab=>grantTab(data,tab)).filter(tab=>shared||tab==='Details'||tab==='History'||projectSections.includes(({Team:'team',Creators:'marketing',KPIs:'kpis',Tasks:'tasks',Timeline:'timeline',Budget:'budget',Partners:'communities',Documents:'documents'} as Record<string,ProjectSection>)[tab])).map(tab=>{const SectionIcon=PROJECT_TAB_ICONS[tab]||Eye;return <button type="button" key={tab} aria-label={tab==='Creators'&&target.source==='Project'?'Marketing & content':tab} aria-current={parentTab===tab?'page':undefined} disabled={shared&&(tab==='Team'||tab==='Creators'||(tab==='KPIs'||tab==='History')&&!sharedProject?.kpi)} title={shared&&(tab==='Team'||tab==='Creators')?'Not included in this shared view':undefined} onClick={()=>{setParentTab(tab);const url=new URL(location.href);url.searchParams.set('tab',tab);history.replaceState({},'',url);}}><SectionIcon size={15} aria-hidden="true"/>{tab==='Creators'&&target.source==='Project'?'Content':tab}</button>;})}</nav>}{parentWorkspace&&parentTab==='Tasks'&&taskNavigation}{!shared&&parentWorkspace&&isTour&&parentTab==='Details'&&<a href="/programs/departures">Sales · Departures</a>}{!shared&&parentWorkspace&&!isTour&&target.source==='Project'&&target.record?.id&&parentTab==='Details'&&<ProjectTripLink projectId={target.record.id}/>}{!shared&&parentWorkspace&&target.source==='Project'&&<div className={'studio-parent-settings'+(parentTab==='History'?' project-history-summary':'')} hidden={!(parentTab==='Details'&&detailTab==='Project setup'||['Timeline','Partners','Documents','History'].includes(parentTab))}><ProjectSetup mode={parentTab==='Timeline'?'timeline':parentTab==='Partners'?'links':parentTab==='Documents'?'documents':parentTab==='History'?'history':'setup'} projectId={target.record!.id} kind={entry?.category||'Projects'} categorySlot={categorySlot} onDirtyChange={setSettingsDirty} onSections={setProjectSections} onLinks={setProjectLinks} saveRef={settingsSave} disabled={saving}/></div>}{!shared&&parentWorkspace&&target.source==='Project'&&financeVisited&&<div hidden={parentTab!=='Budget'} className="studio-parent-settings"><ProjectFinancePanel projectId={target.record!.id} kind={entry?.category||'Projects'} onDirtyChange={setFinanceDirty} saveRef={financeSave}/></div>}{parentWorkspace&&kpiVisited&&<div hidden={parentTab!=='KPIs'&&parentTab!=='History'} className="studio-parent-kpis">{shared?sharedProject?.kpi?.(parentTab==='History',setKpiDirty,budgetRequest):<KpiPanel budgetRequest={budgetRequest} shareActive={parentTab==='KPIs'} embedded historyOnly={parentTab==='History'} onDirtyChange={setKpiDirty} projectId={target.record!.id} parentKind={entry?.category==='Join-Tour'?'Join-Tour':entry?.category==='Exhibitions'?'Exhibitions':'Projects'} parentDates={{start:isoDate(form['Start Date']||''),end:isoDate(form[isTour?'Departure Date':'End Date']||'')}}/>}</div>}{!shared&&parentWorkspace&&teamVisited&&target.source==='Project'&&<div className="project-team-panel" hidden={parentTab!=='Team'}><ProjectTeam projectId={target.record!.id} kind={entry?.category||'Projects'} onDirtyChange={setTeamDirty} saveRef={teamSave} disabled={saving}/></div>}{!shared&&parentWorkspace&&creatorsVisited&&<div hidden={parentTab!=='Creators'} className="studio-parent-tasks project-creators-panel">{target.source==='Project'&&<section className="project-related-content"><h3>Linked content</h3>{entries(data).filter(item=>item.source==='Planner'&&(projectEntries(data,target.record!.id).some(linked=>linked.key===item.key)||projectLinks.includes('marketing:Planner:'+item.record.id))).map(item=><button type="button" key={item.key} onClick={()=>open({source:'Planner',record:item.record})}><LinkedPost entry={item} data={data}/></button>)}</section>}<ProjectCreators projectId={target.record!.id} kind={entry?.category||'Projects'} onDirtyChange={setCreatorDirty} saveRef={creatorSave} disabled={saving} onContent={(id,creatorId)=>{if(id){const record=data.tables.Planner?.rows.find(row=>row.id===id);if(record)setLinkedEditor({source:'Planner',record});}else setLinkedEditor({source:'Planner',defaults:{'Creator IDs':creatorId||'',Project:entry?.title||''}});}}/></div>}{parentWorkspace&&<div hidden={parentTab!=='Tasks'} className="studio-parent-tasks">{taskWorkspace}{!shared&&target.source==='Project'&&parentTab==='Tasks'&&<ProjectLinkedWork projectId={target.record!.id} kind={entry?.category||'Projects'} links={projectLinks}/>}</div>}<div hidden={parentWorkspace&&parentTab!=='Details'} className="studio-parent-details" >{duplicate&&<p className="studio-error">This permanent ID is duplicated in the database. Editing and task assignment are blocked until the conflict is resolved.</p>}{parentWorkspace&&<nav className="studio-detail-tabs popup-nav popup-nav-secondary" aria-label="Details sections">{groups.filter(g=>g.fields.length).map(g=><button type="button" key={g.title} aria-current={activeDetailTab===g.title?'page':undefined} onClick={()=>setDetailTab(g.title)}>{g.title}</button>)}{!shared&&target.source==='Project'&&<button type="button" aria-current={activeDetailTab==='Project setup'?'page':undefined} onClick={()=>setDetailTab('Project setup')}>Project setup</button>}{!shared&&<button type="button" aria-current={activeDetailTab==='Assignment ownership'?'page':undefined} onClick={()=>setDetailTab('Assignment ownership')}>Assignment ownership</button>}</nav>}<div className="studio-editor-scroll"> {!shared&&parentWorkspace&&<div hidden={activeDetailTab!=='Assignment ownership'} className="studio-ownership-section"><OwnershipPanel reference={'marketing:'+target.source+':'+target.record!.id}/></div>}{entry?.source==='Tracker'&&<><WorkflowNotice entry={entry} data={data} detail onView={previous=>open({source:'Tracker',record:previous.record})} onNotify={data.permissions.Tracker?.edit?(task,waiting)=>setNotification({task,waiting}):undefined}/>{taskLate(data,entry.record)&&data.permissions.Tracker?.edit&&<div className="studio-own-notify"><Button variant="outline" onClick={()=>setNotification({task:entry})}><Mail/>Notify owner</Button>{lastNotified[entry.record.id]&&<small>Last notified: {new Date(lastNotified[entry.record.id]).toLocaleString()}</small>}</div>}</>}{!shared&&parentWorkspace&&target.source==='Project'&&<div ref={setCategorySlot} className="project-overview-category-slot" hidden={activeDetailTab!==groups.find(g=>g.fields.length)?.title}/>}{target.source==='Project'&&!target.record&&!/^(Join Tour|Long-Term Partnership)$/i.test(form['Project Type']||'')&&<label className="project-creation-category">Project category<select aria-label="New project category" disabled={!canEdit} value={newProjectCategory} onChange={event=>{requestId.current=crypto.randomUUID();setNewProjectCategory(event.target.value);}}>{departmentCreation&&<option value="" disabled>Choose category</option>}{projectCategoryChoices.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>}<form ref={formElement} className="studio-editor-form" onSubmit={event=>event.preventDefault()}>{groups.filter(g=>g.fields.length).map(group=><fieldset hidden={parentWorkspace&&group.title!==activeDetailTab} data-detail-tab={group.title} key={group.title} className={'studio-editor-group '+(isTour&&group.title==='Tour & booking'?'studio-tour-booking':'')}><legend>{group.title}</legend><div className="studio-form-grid">{group.fields.map(renderField)}</div></fieldset>)}</form>{entry&&entry.source==='Planner'&&onPerformance&&<Button variant="outline" onClick={()=>onPerformance(entry)}>View Performance</Button>}
 {!parentWorkspace&&linkedTaskContent}
 {taskParent&&<section className="studio-parent-reference"><small>Linked {value(table,entry!.record,typeField)}</small><strong>{taskParent.title}</strong></section>}
 {!shared&&!parentWorkspace&&!isContentWorkspace&&target.record?.id&&<OwnershipPanel reference={'marketing:'+target.source+':'+target.record.id}/>}
 {!shared&&!parentWorkspace&&!isContentWorkspace&&target.record?.id&&<FollowupPanel initialOpen={target.followup} reference={'marketing:'+target.source+':'+target.record.id} onSaved={onSaved}/>}
 </div></div>{error&&<p className="studio-error" role="alert">{error}</p>}<div className="studio-editor-actions">{!shared&&parentWorkspace&&target.source==='Project'&&<button type="button" className="project-assign-link" onClick={()=>openAssignWork({source:{system:'Marketing',kind:'Project',id:target.record!.id}})}>Assign department work</button>}{!shared&&entry&&<ShareButton records={[studioReference(entry.source,entry.record.id,entry.category)]}/>}{canMark&&<Button className="studio-mark-button" disabled={saving||kpiDirty} onClick={()=>setMarking(true)}><CheckCircle2/>{reconcileParent?'Complete remaining tasks':target.source==='Planner'?'Mark Posted':'Mark Complete'}</Button>}{taskParent&&<Button type="button" variant="outline" className="studio-linked-record-button" onClick={()=>open({source:taskParent.source,record:taskParent.record})}><ExternalLink/>View linked record</Button>}{entry&&entry.source!=='Tracker'&&data.permissions.Tracker?.edit&&!duplicate&&<Button className="studio-assign-button" disabled={saving} onClick={()=>setAssigning(true)}><ClipboardPlus/>Assign Task</Button>}<Button variant="outline" onClick={close} disabled={saving}>{shared?'Close':'Cancel'}</Button>{canEdit&&<Button className="studio-save-button" onClick={()=>void save()} disabled={saving||kpiDirty||!!target.record&&!changed&&!teamDirty&&!creatorDirty&&!settingsDirty&&!financeDirty}>{saving?'Saving…':'Save Changes'}</Button>}</div>
 </>}
 {notification&&<ReminderDialog task={notification.task} waiting={notification.waiting} onClose={()=>setNotification(null)} onSent={at=>setLastNotified(current=>({...current,[notification.task.record.id]:at}))}/>}
 {groupAction&&<Dialog open onOpenChange={open=>{if(!open&&!taskBusy)setGroupAction(null);}}><DialogContent className="studio-confirm-dialog"><DialogHeader><DialogTitle>{groupAction.mode==='complete'?'Complete':'Cancel'} remaining tasks?</DialogTitle><DialogDescription>Only active linked tasks change. Completed and cancelled history stays intact. The parent record's status and publishing remain separate.</DialogDescription></DialogHeader><ul>{groupAction.rows.filter(row=>taskTable&&!terminal(data,value(taskTable,row,'Status'),'Tracker')).map(row=><li key={row.id}>{value(taskTable!,row,'Task Description')}</li>)}</ul>{groupProtected&&<p role="alert">Complete required approval, verification, review or publishing tasks individually first.</p>}{groupError&&<p role="alert">{groupError}</p>}<Button type="button" variant="outline" disabled={!!taskBusy} onClick={()=>setGroupAction(null)}>Keep tasks</Button><Button type="button" disabled={!!groupProtected||!!taskBusy} onClick={()=>void saveGroup()}>{taskBusy?'Saving…':'Confirm task changes'}</Button></DialogContent></Dialog>}
 {marking&&<Dialog open onOpenChange={setMarking}><DialogContent className="studio-confirm-dialog"><DialogHeader><DialogTitle>{reconcileParent?'Complete remaining tasks':target.source==='Planner'?'Mark Posted':'Mark Complete'}?</DialogTitle></DialogHeader><p>{reconcileParent?'This completes the remaining applicable linked tasks and refreshes progress. The parent stays completed or posted. Separate payment, rights and post-publication actions are preserved.':isContentWorkspace?'This saves your edits, completes applicable production and publishing tasks, and marks the content Posted after verification. Creator performance collection and rights-review tasks remain open.':'This saves your edits and completes earlier ordinary steps, or linked tasks when completing a project. Required approval, verification and publishing actions must be completed explicitly.'}</p><Button variant="outline" onClick={()=>setMarking(false)}>Cancel</Button><Button disabled={saving} onClick={()=>{setMarking(false);void save(true);}}>Confirm</Button></DialogContent></Dialog>}
 {cancelling&&<Dialog open onOpenChange={setCancelling}><DialogContent className="studio-confirm-dialog"><DialogHeader><DialogTitle>Cancel Content?</DialogTitle><DialogDescription>The content and its history will remain. Your edits will also be saved.</DialogDescription></DialogHeader>{cascadeList}<Button variant="outline" onClick={()=>setCancelling(false)}>Keep content</Button><Button disabled={saving} onClick={()=>{setCancelling(false);void save(false,cancelValue);}}>Confirm cancellation</Button></DialogContent></Dialog>}

 {cascadeConfirm&&<Dialog open onOpenChange={setCascadeConfirm}><DialogContent className="studio-confirm-dialog"><DialogHeader><DialogTitle>Cancel this {target.source==='Project'?'project':'content'}?</DialogTitle><DialogDescription>The record and its history will remain. Your edits will also be saved.</DialogDescription></DialogHeader>{cascadeList}<Button variant="outline" onClick={()=>setCascadeConfirm(false)}>Keep it open</Button><Button disabled={saving} onClick={()=>{setCascadeConfirm(false);cascadeConfirmed.current=true;void save();}}>Cancel it and {cascadeRows.length} task{cascadeRows.length===1?'':'s'}</Button></DialogContent></Dialog>}
 {discardAction&&<Dialog open onOpenChange={isOpen=>{if(!isOpen)setDiscardAction(null);}}><DialogContent className="studio-confirm-dialog"><DialogHeader><DialogTitle>Discard unsaved changes?</DialogTitle></DialogHeader><p>Your changes have not been saved.</p><Button variant="outline" onClick={()=>setDiscardAction(null)}>Keep Editing</Button><Button disabled={(!changed&&!teamDirty&&!creatorDirty&&!settingsDirty&&!financeDirty&&!publishingDirty)||saving} onClick={()=>{setDiscardAction(null);void save();}}>Save Changes</Button><Button onClick={()=>{const action=discardAction;setDiscardAction(null);action();}}>Discard Changes</Button></DialogContent></Dialog>}
 {!isContentWorkspace&&!target.record&&<RequesterField value={ownershipRequester} onChange={setOwnershipRequester} disabled={saving}/>}
 {missingIdentity&&<p className="studio-error" role="alert">This existing record has no permanent ID. It is read only to prevent accidental duplication. Its original ID needs evidence before repair.</p>}


 {linkedEditor&&<RecordEditor key={linkedEditor.record?.id} target={linkedEditor} data={data} onClose={()=>setLinkedEditor(null)} onSaved={onSaved} onOpen={next=>{if(next.source==='Tracker')setLinkedEditor(next);else if(next.record?.id===entry?.record.id)setLinkedEditor(null);else open(next);}}/>}
 {assigning&&entry&&<RecordEditor target={{source:'Tracker',parent:entry,defaults:{[typeField]:relationship(entry).type,[refField]:entry.record.id}}} data={data} onClose={()=>setAssigning(false)} onSaved={onSaved} onOpen={onOpen}/>}</RecordPopup>;
}
