'use client';
import {useShareView} from '@/app/sharing/view-context';
import ShareButton from '@/app/sharing/share-button';
import {studioReference} from '@/lib/sharing/presentation';

import OwnershipPanel from '@/app/work/ownership-panel';
import RequesterField from '@/app/work/requester-field';
import FollowupPanel from '@/app/work/followup-panel';
import {enqueueSave} from '@/lib/save-queue';
import {useEffect,useRef,useState} from 'react';
import {ArrowDown, ArrowUp, Link2, Plus, Mail, CheckCircle2, ClipboardPlus, ExternalLink, Pencil} from "lucide-react";
import {ChevronDown} from "@/components/ui/chevron";
import {TITLE_FIELD,EDITOR_GROUPS} from './editor-layout';
import {completed,completionValue,parentOf,taskLate,writeStudio} from '@/lib/studio/actions';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {dateLabel,entries,projectCategory,isoDate,linkedTasks,relationship,value,type Entry,type Field,type RecordRow,type Source} from '@/lib/studio/model';
import ProjectCreators from '@/app/ugc/project-creators';
import ProjectTeam from './project-team';
import type {ProjectSectionSave} from '@/lib/studio/project-section-save';
import KpiPanel from './kpi-panel';
import ReminderDialog from './reminder-dialog';
import {RecordStatus,recordPresentation,StudioStatusSelect} from './record-status';
import WorkflowNotice from './workflow-notice';
import {isMyTask} from '@/lib/studio/task-owner';
import {insertionSequence,planTaskMove} from '@/lib/studio/task-order';
import {ContentWorkspace,type ContentTab} from './content-workspace';
import RichBrief from './rich-brief';
import TaskRecommendations from './task-recommendations';
import './popup-workspace.css';
import type {StudioData} from './use-studio';
export type EditTarget={followup?:boolean;tab?:'Details'|'KPIs'|'Tasks'|'History'|'Creators'|'Team';source:Source;record?:RecordRow;parent?:Entry;assign?:boolean;defaults?:Record<string,string>};
const refField='Content Reference / Planner Row',typeField='Related Record Type';
const protectedContent=new Set(['ID','Preference ID','Prior/Status']);
function FieldControl({field,current,onChange}:{field:Field;current:string;onChange:(value:string)=>void}){
 const date=isoDate(current),datetime=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(current),isDatetime=/date.*time/i.test(field.name),[textMode,setTextMode]=useState(!!current&&!date&&!datetime);
 if(field.name==='Brief or Raw Assets Link')return <RichBrief value={current} onChange={onChange}/>;
 if(/url|link|folder|^FB Post$|^IG Post$/i.test(field.name))return <div className="studio-link-field"><Input aria-label={field.name} type="url" value={current} onChange={e=>onChange(e.target.value)}/>{/^https?:\/\//i.test(current)&&<a href={current} target="_blank" rel="noopener noreferrer" aria-label={'View '+field.name}><ExternalLink/></a>}</div>;
 if(field.options?.length){if(field.multiple){const chosen=current.split(',').map(v=>v.trim());return <details className="studio-editor-multiple"><summary>{chosen.filter(Boolean).join(', ')||'Select…'}<ChevronDown/></summary><div className="studio-multiselect">{field.options.map(option=><label key={option}><input type="checkbox" checked={chosen.includes(option)} onChange={()=>onChange((chosen.includes(option)?chosen.filter(v=>v!==option):[...chosen.filter(Boolean),option]).join(', '))}/>{option}</label>)}</div></details>;}return <select value={current} onChange={e=>onChange(e.target.value)}><option value="">Select…</option>{current&&!field.options.includes(current)&&<option value={current}>{current}</option>}{field.options.map(option=><option key={option}>{option}</option>)}</select>;}
 if(field.type==='date'&&isDatetime&&!textMode)return <div><Input type="datetime-local" value={datetime?current:date?date+'T12:00':''} onInput={e=>onChange(e.currentTarget.value)} onChange={e=>onChange(e.target.value)}/><button className="studio-text-link" type="button" onClick={()=>setTextMode(true)}>Keep provisional text</button></div>;
 if(field.type==='date')return <div><Input type={textMode?'text':'date'} value={textMode?current:date} onInput={e=>onChange(e.currentTarget.value)} onChange={e=>onChange(e.target.value)}/><button className="studio-text-link" type="button" onClick={()=>setTextMode(!textMode)}>{textMode?'Use date picker':'Keep provisional text'}</button></div>;
 if(/description|remark|note|caption|objective|brief|word|audience|result|equipment|logistic|staffing|about|kpi|material|plan/i.test(field.name))return <Textarea value={current} onChange={e=>onChange(e.target.value)}/>;
 const numeric=/pax|sequence|budget|cost|leads|visitors|value \(thb\)|size \(sqm\)/i.test(field.name);
 return <Input type={numeric?'number':/url|link|folder|^FB Post$|^IG Post$/i.test(field.name)?'url':'text'} value={current} onChange={e=>onChange(e.target.value)} min={numeric?0:undefined} step={numeric?'any':undefined}/>;
}
export default function RecordEditor({sharedProject,target,data,onClose,onSaved,onOpen,onPerformance,recommendTasks=true,externalAssignment=false,saveOverride,contentWorkspace=false}:{sharedProject?:{kpi?:(history:boolean,onDirtyChange:(dirty:boolean)=>void)=>React.ReactNode;initialDetailTab?:string};contentWorkspace?:boolean;saveOverride?:(payload:Record<string,unknown>)=>Promise<{id?:string;row?:number;values?:string[]}>;recommendTasks?:boolean;externalAssignment?:boolean;target:EditTarget;data:StudioData;onClose:()=>void;onSaved:()=>Promise<void>;onOpen:(target:EditTarget)=>void;onPerformance?:(entry:Entry)=>void}){
 const table=data.tables[target.source],shared=!!data.sharedView;
 const [ownershipRequester,setOwnershipRequester]=useState('self');
 const [publishingPlatform,setPublishingPlatform]=useState('Instagram');
 const [kpiDirty,setKpiDirty]=useState(false);
 const [teamDirty,setTeamDirty]=useState(false);
 const [creatorDirty,setCreatorDirty]=useState(false);
 const teamSave=useRef<ProjectSectionSave|null>(null),creatorSave=useRef<ProjectSectionSave|null>(null);
 const [creatorsVisited,setCreatorsVisited]=useState(target.tab==='Creators');
 const [teamVisited,setTeamVisited]=useState(target.tab==='Team');
 const [creativeBusy,setCreativeBusy]=useState(false);
 const [publishingDirty,setPublishingDirty]=useState(false);
 const [parentTab,setParentTab]=useState(shared&&(target.tab==='Team'||target.tab==='Creators'||(target.tab==='KPIs'||target.tab==='History')&&!sharedProject?.kpi)?'Details':target.tab||'Details');
 useEffect(()=>{if(parentTab==='Team')setTeamVisited(true);if(parentTab==='Creators')setCreatorsVisited(true);},[parentTab]);
 const [detailTab,setDetailTab]=useState(sharedProject?.initialDetailTab||'');
 const [kpiVisited,setKpiVisited]=useState(target.tab==='KPIs');
 useEffect(()=>{if(parentTab==='KPIs'||parentTab==='History')setKpiVisited(true);},[parentTab]);
 const parentWorkspace=!!target.record&&['Project','Exhibition'].includes(target.source);
 const [contentTab,setContentTab]=useState<ContentTab>('Overview');
 const [linkedEditor,setLinkedEditor]=useState<EditTarget|null>(null);
 const [invalidInput,setInvalidInput]=useState<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|null>(null);
 useEffect(()=>{if(invalidInput){invalidInput.reportValidity();invalidInput.focus();setInvalidInput(null);}},[invalidInput,contentTab,parentTab,detailTab]);
 const [notification,setNotification]=useState<{task:Entry;waiting?:Entry}|null>(null),[lastNotified,setLastNotified]=useState<Record<string,string>>({});
 const [createdParent,setCreatedParent]=useState<Entry|null>(null);
 const initial=useRef(Object.fromEntries((table?.schema.fields||[]).map(field=>[field.name,target.record?target.record.rawDates?.[field.name]||target.record.values[field.column-1]||'':target.defaults?.[field.name]||'']))).current;
 const [editableForm,setForm]=useState(initial),[saving,setSaving]=useState(false),[error,setError]=useState(''),[assigning,setAssigning]=useState(!!target.assign),[existingTask,setExistingTask]=useState(''),[marking,setMarking]=useState(false),[taskBusy,setTaskBusy]=useState(''),[discardAction,setDiscardAction]=useState<(()=>void)|null>(null);
 const [linkingTask,setLinkingTask]=useState(false);
 const [cancelling,setCancelling]=useState(false),[dragTask,setDragTask]=useState('');
 const posting=useRef(false);
 const savedValues=useRef(target.record?.values);
 const requestId=useRef(crypto.randomUUID()),formElement=useRef<HTMLFormElement>(null);
 const form=shared?Object.fromEntries((table?.schema.fields||[]).map(field=>[field.name,target.record?.rawDates?.[field.name]||target.record?.values[field.column-1]||''])):editableForm;
 const changed=!shared&&Object.keys(form).some(key=>form[key]!==initial[key]);
 useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(changed||kpiDirty||teamDirty||creatorDirty||creativeBusy||publishingDirty){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[changed,kpiDirty,teamDirty,creatorDirty,creativeBusy,publishingDirty]);
 const close=()=>{if(createdParent){onClose();return;}if(saving||creativeBusy||isContentWorkspace&&taskBusy)return;if(changed||kpiDirty||teamDirty||creatorDirty||publishingDirty)setDiscardAction(()=>onClose);else onClose();};
 const set=(name:string,next:string)=>{requestId.current=crypto.randomUUID();setForm(current=>({...current,[name]:next}));};
 const all=entries(data),entry=target.record?all.find(item=>item.source===target.source&&item.record.id===target.record?.id&&item.record.row===target.record?.row):target.source==='Planner'&&table?entries({...data,tables:{...data.tables,Planner:{...table,rows:[{id:'',row:0,values:table.schema.fields.map(field=>form[field.name]||'')}]}}}).find(item=>item.source==='Planner'):undefined;
 const isContentWorkspace=!!entry&&target.source==='Planner';
 const taskRows=entry&&entry.source!=='Tracker'?linkedTasks(data,entry):[];
 const taskTable=data.tables.Tracker;
 const duplicate=!!target.record&&table?.rows.filter(row=>row.id===target.record?.id).length!==1;
 const editorCategory=target.source==='Project'?projectCategory(form['Project Type']||'Project'):null;const missingIdentity=!!target.record&&!target.record.id;const canEdit=!shared&&!missingIdentity&&!!(externalAssignment&&!target.record?data.permissions[target.source]?.edit:editorCategory&&data.categoryPermissions?data.categoryPermissions[editorCategory]?.edit:data.permissions[target.source]?.edit)&&!duplicate;
 const open=(next:EditTarget)=>{if(changed||teamDirty||creatorDirty)setDiscardAction(()=>()=>onOpen(next));else onOpen(next);};
 useShareView({tab:parentWorkspace?parentTab:contentTab,detailTab,popup:parentWorkspace&&entry?studioReference(entry.source,entry.record.id,entry.category):undefined,project:parentWorkspace?target.record?.id:undefined},undefined,!shared,10);
 const save=async(mark=false,cancelStatus?:string)=>{if(!table||saving||creativeBusy||posting.current||!formElement.current)return;
 if(!String(form[TITLE_FIELD[target.source]]||'').trim()){setError('Enter a name before saving.');return;}
 if(isContentWorkspace||parentWorkspace){
  const invalid=formElement.current.querySelector('input:invalid,select:invalid,textarea:invalid') as (HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|null);
  if(invalid){
   const panel=invalid.closest<HTMLElement>('[data-content-tab]');
   const subpanel=invalid.closest<HTMLElement>('[data-content-platform]');
   for(let disclosure=invalid.closest('details');disclosure;disclosure=disclosure.parentElement?.closest('details')||null)disclosure.open=true;
   if(parentWorkspace){setParentTab('Details');const group=invalid.closest<HTMLElement>('[data-detail-tab]');if(group)setDetailTab(group.dataset.detailTab||'');}
   if(panel)setContentTab(panel.dataset.contentTab as ContentTab);
   if(subpanel?.dataset.contentPlatform)setPublishingPlatform(subpanel.dataset.contentPlatform);
   setInvalidInput(invalid);setError('Check the highlighted field before saving.');return;
  }
 }else if(!formElement.current.reportValidity())return;const fields=table.schema.fields.filter(field=>field.editable&&!field.id&&!field.formulaControlled&&!(target.source==='Planner'&&protectedContent.has(field.name)));
 const changes=Object.fromEntries(fields.filter(field=>form[field.name]!==initial[field.name]||(!target.record&&!!form[field.name])).map(field=>[field.name,form[field.name]]));
 if(target.parent){const ref=relationship(target.parent);changes[typeField]=ref.type;changes[refField]=ref.id;}
 if(cancelStatus)changes['Prior/Status']=cancelStatus;
 if(mark)changes[target.source==='Planner'?'Prior/Status':'Status']=target.source==='Planner'?'Posted':completionValue(table);
 if(!Object.keys(changes).length){if(teamDirty||creatorDirty){setSaving(true);setError('');try{await teamSave.current?.save();await creatorSave.current?.save();await onSaved();onClose();}catch(reason){setError(reason instanceof Error?reason.message:'Could not save project changes.');}finally{setSaving(false);}return;}onClose();return;}if(target.source==='Tracker'&&(!form[typeField]||!form[refField])&&!(target.record&&(!form[typeField]||form[typeField]==='General')&&!form[refField]&&Object.keys(changes).every(name=>name==='Status'))){setError('Select a record type and its related record.');return;}
 const postWithTasks=mark&&isContentWorkspace;
 if(postWithTasks)posting.current=true;
 setSaving(true);setError('');try{if(parentWorkspace){await teamSave.current?.save();await creatorSave.current?.save();}const payload={ownershipRequester:!target.record?ownershipRequester:undefined,sheet:target.source,id:target.record?.id,changes,expectedValues:target.record?Object.fromEntries(Object.keys(changes).map(key=>[key,savedValues.current?.[(table.schema.fields.find(field=>field.name===key)?.column||1)-1]||''])):undefined,requestId:requestId.current,externalAssignment,intent:postWithTasks?'markPostedWithTasks':mark&&target.source==='Planner'?'markPosted':undefined};if(!saveOverride){await enqueueSave({url:'/api/studio',payload,fieldColumns:Object.fromEntries(table.schema.fields.map(f=>[f.name,f.column-1])),label:(mark?'Complete ':'Save ')+(entry?.title||String(form[TITLE_FIELD[target.source]]||'new record')),entity:target.source+':'+(target.record?.id||requestId.current),href:target.record?'/studio?item='+encodeURIComponent(target.source+':'+target.record.id):'/studio'});onClose();return;}const result=await saveOverride(payload);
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
 useEffect(()=>{const keyboard=(event:KeyboardEvent)=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='s'){if(formElement.current?.closest('[role=dialog]')!==Array.from(document.querySelectorAll('[role=dialog]')).at(-1))return;event.preventDefault();if((changed||teamDirty||creatorDirty)&&canEdit&&!saving)void save();}};window.addEventListener('keydown',keyboard);return()=>window.removeEventListener('keydown',keyboard);});
 const attachExisting=async()=>{if(!entry||!existingTask||!taskTable)return;const task=taskTable.rows.find(row=>row.id===existingTask);if(!task)return;const ref=relationship(entry);setSaving(true);setError('');try{await enqueueSave({url:'/api/studio',payload:{sheet:'Tracker',id:task.id,changes:{[typeField]:ref.type,[refField]:ref.id},expectedValues:{[typeField]:value(taskTable,task,typeField),[refField]:value(taskTable,task,refField)},requestId:crypto.randomUUID()},fieldColumns:Object.fromEntries(taskTable.schema.fields.map(f=>[f.name,f.column-1])),label:'Link task '+task.id,entity:'Tracker:'+task.id,href:'/studio?item='+encodeURIComponent('Tracker:'+task.id)});await onSaved();setExistingTask('');}catch(reason){setError(reason instanceof Error?reason.message:'Could not link task');}finally{setSaving(false);}};
 const updateTask=async(row:RecordRow,status:string)=>{if(taskBusy||!taskTable)return;setTaskBusy(row.id);setError('');try{await writeStudio(data,'Tracker',row,{Status:status});await onSaved();}catch(reason){setError(reason instanceof Error?reason.message:'Could not update task');}finally{setTaskBusy('');}};
 if(!table)return null;
 const renderField=(field:Field)=>{
 const locked=!canEdit||!field.editable||field.id||field.formulaControlled||target.source==='Planner'&&protectedContent.has(field.name)||!!target.parent&&[typeField,refField].includes(field.name);
 const label=field.name==='No Ads'?'Ads Status':field.name;
 if(target.source==='Tracker'&&field.name==='Task Brief')return <label className="studio-field-wide" key={field.name}>{label}<Textarea aria-label={label} rows={5} value={form[field.name]||''} readOnly={locked} placeholder={locked?'No task brief added':'Describe the requirements, instructions and expected result…'} onChange={e=>set(field.name,e.target.value)}/></label>;
 if(field.name==='Brief or Raw Assets Link')return <div className="studio-field-wide studio-rich-field" key={field.name}><span>{label}</span><RichBrief value={form[field.name]||''} onChange={next=>set(field.name,next)} readOnly={locked}/></div>;
 if(target.source==='Tracker'&&field.name===refField&&!target.parent){const type=form[typeField],source=type==='Content'?'Planner':type==='Project'?'Project':type==='Exhibition'?'Exhibition':null;const choices=all.filter(item=>item.source===source&&all.filter(other=>other.source===source&&other.record.id===item.record.id).length===1);return <label className={/description|remark|note|caption|objective|brief|word|audience|result|equipment|logistic|staffing|kpi|material|plan/i.test(field.name)&&!/platform/i.test(field.name)?'studio-field-wide':''} key={field.name}>{label}<select disabled={locked||!source} aria-label={label} value={form[field.name]} onChange={e=>set(field.name,e.target.value)}><option value="">Select related record…</option>{choices.map(item=><option key={item.key} value={item.record.id}>{item.title} · {item.record.id}</option>)}</select></label>;}
 if(target.source==='Tracker'&&field.name===typeField&&!target.parent)return <label className={/description|remark|note|caption|objective|brief|word|audience|result|equipment|logistic|staffing|kpi|material|plan/i.test(field.name)&&!/platform/i.test(field.name)?'studio-field-wide':''} key={field.name}>{label}<select disabled={locked} aria-label={label} value={form[field.name]} onChange={e=>{set(field.name,e.target.value);set(refField,'');}}><option value="">Select record type…</option>{['Content','Project','Exhibition'].filter(type=>!field.options?.length||field.options.includes(type)).map(type=><option key={type}>{type}</option>)}</select></label>;
 return <label className={/description|remark|note|caption|objective|brief|word|audience|result|equipment|logistic|staffing|kpi|material|plan/i.test(field.name)&&!/platform/i.test(field.name)?'studio-field-wide':''} key={field.name}>{label}{field.formulaControlled||field.derived?<small>Calculated automatically</small>:null}{locked?<div className="studio-link-field"><Input value={(isContentWorkspace&&field.name==='Prior/Status'?entry?.status:form[field.name])|| (field.id?'Generated automatically':'')} readOnly/>{/^https?:\/\//i.test(form[field.name]||'')&&<a href={form[field.name]} target="_blank" rel="noopener noreferrer" aria-label={'View '+label}><ExternalLink/></a>}</div>:<FieldControl field={field} current={form[field.name]||''} onChange={next=>set(field.name,next)}/>}</label>;
 };
 const visibleFields=table.schema.fields.filter(field=>field.name&&!field.name.startsWith('[Help]'));
 const titleField=TITLE_FIELD[target.source],titleSchema=visibleFields.find(f=>f.name===titleField);
 const isTour=target.source==='Project'&&form['Project Type']?.trim().toLowerCase()==='join tour';
 const layout=EDITOR_GROUPS[target.source].filter(g=>g.title!=='Tour & booking'||isTour||g.fields.some(f=>!!form[f])).map(g=>({...g,title:editorCategory==='Exhibitions'&&g.title==='Project details'?'Event details':g.title,fields:[...g.fields]}));
 if(isTour){const tour=layout.find(g=>g.title==='Tour & booking');if(tour){tour.fields=['Departure Date','Booking Deadline','Minimum Pax','Maximum Pax','Confirmed Pax','Booking / CTA Link'];layout.forEach(g=>{if(g!==tour)g.fields=g.fields.filter(f=>f!=='Booking Deadline');});layout.splice(layout.indexOf(tour),1);layout.unshift(tour);}}
 const groups=layout.map(group=>({...group,fields:group.fields.map(name=>visibleFields.find(f=>f.name===name&&f.name!==titleField&&f.name!==(target.source==='Planner'?'Prior/Status':'Status'))).filter((f):f is Field=>!!f)}));
 const used=new Set(groups.flatMap(g=>g.fields.map(f=>f.name)));if(!isTour&&!layout.some(g=>g.title==='Tour & booking'))for(const field of (EDITOR_GROUPS.Project.find(g=>g.title==='Tour & booking')?.fields||[]))used.add(field);const remaining=visibleFields.filter(f=>f.name!==titleField&&f.name!==(target.source==='Planner'?'Prior/Status':'Status')&&!used.has(f.name));if(remaining.length)groups.push({title:'Additional details',fields:remaining});
 const activeDetailTab=groups.some(g=>g.title===detailTab&&g.fields.length)?detailTab:groups.find(g=>g.fields.length)?.title;
 const taskParent=entry?parentOf(data,entry):undefined;
 const statusField=visibleFields.find(f=>f.name===(target.source==='Planner'?'Prior/Status':'Status'));
 const canMark=entry&&!!target.record&&canEdit&&statusField?.editable&&!statusField.formulaControlled&&!completed(data,entry.status,entry.source)&&(target.source==='Planner'?statusField.options?.includes('Posted')||!statusField.options?.length:!!completionValue(table));
 const openTask=(next:EditTarget)=>!shared&&(isContentWorkspace||parentWorkspace)?setLinkedEditor(next):open(next);
 const taskStatusField=taskTable?.schema.fields.find(field=>field.name==='Status');
 const sequenceField=taskTable?.schema.fields.find(field=>field.name==='Sequence');
 const canSequence=!!sequenceField?.editable&&!sequenceField.formulaControlled&&!!data.permissions.Tracker?.edit;
 const sequenceAt=(index:number)=>{try{return insertionSequence(data,taskRows,index);}catch(reason){setError(reason instanceof Error?reason.message:'Could not insert task');return '';}};
 const moveTask=async(row:RecordRow,index:number)=>{
  if(!entry||taskBusy||!canSequence)return;
  setTaskBusy(row.id);try{const changes=planTaskMove(data,entry,row,index);await writeStudio(data,'Tracker',row,changes);await onSaved();}catch(reason){setError(reason instanceof Error?reason.message:'Could not reorder task');}finally{setTaskBusy('');}
 };
 const insertTask=(index:number)=>{
  if(!entry||!target.record)return;
  setError('');const sequence=sequenceAt(index);if(!sequence)return;
  setLinkedEditor({source:'Tracker',parent:entry,defaults:{Sequence:sequence,'Workflow Stage':taskTable&&taskRows.length?value(taskTable,taskRows[Math.min(index,taskRows.length-1)],'Workflow Stage'):'',[typeField]:relationship(entry).type,[refField]:entry.record.id}});
 };
 const insertion=(index:number)=>isContentWorkspace&&!!target.record&&data.permissions.Tracker?.edit&&<div className="content-task-insert"><Button type="button" variant="ghost" size="sm" aria-label={'Insert task at position '+(index+1)} onClick={()=>insertTask(index)}><Plus size={13}/>Insert task</Button></div>;

 const attachTaskControls=<>{(!isContentWorkspace||linkingTask)&&!!target.record&&data.permissions.Tracker?.edit&&!duplicate&&<><div className="studio-attach-task"><select aria-label="Link an existing task" value={existingTask} onChange={e=>setExistingTask(e.target.value)}><option value="">Link an existing task…</option>{taskTable?.rows.filter(row=>!taskRows.some(task=>task.id===row.id)).map(row=><option key={row.id} value={row.id}>{value(taskTable,row,'Task Description')} · {row.id}</option>)}</select><Button variant="outline" disabled={!existingTask||saving} onClick={()=>void attachExisting()}>Link task</Button></div></>}</>;
 const linkedTaskContent=entry&&entry.source!=='Tracker'&&<section className="studio-linked-tasks">
  <div className="content-timeline-toolbar"><div><h3>{isContentWorkspace?'Production tasks':'Linked tasks'}</h3>{isContentWorkspace&&<p>Assignments, deadlines and workflow order</p>}</div>{isContentWorkspace&&!!target.record&&data.permissions.Tracker?.edit&&!duplicate&&<div className="content-timeline-actions"><Button type="button" variant="outline" onClick={()=>setAssigning(true)}><Plus size={15}/>New task</Button><Button type="button" variant="ghost" aria-expanded={linkingTask} onClick={()=>setLinkingTask(!linkingTask)}><Link2 size={15}/>Link existing</Button></div>}</div>
  {attachTaskControls}
  {insertion(0)}{taskTable&&taskRows.map((row,index)=>{
   const read=(name:string)=>value(taskTable,row,name);
   const status=read('Status');
   const done=completed(data,status,'Tracker');
   const quiet=done||/^cancell?ed$/i.test(status.trim());
   const title=read('Task Description')||row.id;
   const stage=read('Workflow Stage')||'—';
   const owner=read('Assigned To')||'Unassigned';
   const mine=isMyTask(read('Assigned Email'),read('Assigned To'),data.currentUser?.email||'',data.assigneeNames||[]);
   const deadline=dateLabel(row.rawDates?.Deadline||read('Deadline'))||'No deadline';
   const editTask=()=>openTask({source:'Tracker',record:row});
   const statusControl=<select className={done?'is-completed':''} aria-label={'Status for '+row.id} disabled={!!taskBusy||!data.permissions.Tracker?.edit||!taskStatusField?.editable||taskStatusField.formulaControlled} value={status} onChange={event=>void updateTask(row,event.target.value)}>{Array.from(new Set([status,...(taskStatusField?.options||[])])).map(option=><option key={option} value={option}>{option||'No status'}</option>)}</select>;
   const taskDetails=<>{(()=>{const linked=all.find(e=>e.source==='Tracker'&&e.record.id===row.id&&e.record.row===row.row);return linked&&<><WorkflowNotice entry={linked} data={data} detail compactDetails onView={previous=>openTask({source:'Tracker',record:previous.record})} onNotify={data.permissions.Tracker?.edit?(task,waiting)=>setNotification({task,waiting}):undefined}/>{taskLate(data,row)&&data.permissions.Tracker?.edit&&<Button variant="outline" className="studio-notify-owner" onClick={()=>setNotification({task:linked})}><Mail/>Notify owner</Button>}{lastNotified[row.id]&&<small>Last notified: {new Date(lastNotified[row.id]).toLocaleString()}</small>}{data.permissions.Tracker?.edit&&<Button type="button" variant="ghost" size="sm" disabled={!!taskBusy} onClick={async()=>{if(!window.confirm('Unlink this task? Its data and history will be retained.'))return;setTaskBusy(row.id);try{await writeStudio(data,'Tracker',row,{[typeField]:'',[refField]:''});await onSaved();}catch(e){setError(e instanceof Error?e.message:'Could not unlink task');}finally{setTaskBusy('');}}}>Unlink task</Button>}</>;})()}{taskTable&&data.permissions.Tracker?.edit&&!completed(data,value(taskTable,row,'Status'),'Tracker')&&completionValue(taskTable)&&<button className="studio-inline-complete" disabled={!!taskBusy} onClick={()=>void updateTask(row,completionValue(taskTable))}><CheckCircle2/>Mark Complete</button>}</>;
   return <div key={row.id+':'+row.row}><article draggable={isContentWorkspace&&canSequence&&!taskBusy} onDragStart={()=>setDragTask(row.id)} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();const moving=taskRows.find(task=>task.id===dragTask);if(moving&&moving.id!==row.id)void moveTask(moving,index);setDragTask('');}} className={'studio-linked-task'+(isContentWorkspace&&quiet?' content-task-quiet':'')+(isContentWorkspace&&mine?' content-task-mine':'')} key={row.id+':'+row.row}>
    {isContentWorkspace?<div className="content-task-row">
     <details>
      <summary className="site-native-chevron"><span><strong>{title}</strong>{mine&&<span className="content-my-task-label">My task</span>}<small>{row.id} · {stage} · {owner} · {deadline}{taskLate(data,row)&&' · Overdue'}</small></span></summary>
      <div className="content-task-expanded">
       {read('Task Brief')&&<p className="content-prose">{read('Task Brief')}</p>}
       {read('Priority')&&<p>Priority · {read('Priority')}</p>}
       {taskDetails}
       <Button type="button" variant="outline" size="sm" aria-label={'Edit task '+row.id} onClick={editTask}><Pencil/>Edit task</Button>
      </div>
     </details>
     <div>{statusControl}{canSequence&&taskRows.length>1&&<div className="content-task-order"><button type="button" disabled={index===0||!!taskBusy} aria-label={'Move '+row.id+' earlier'} onClick={()=>void moveTask(row,index-1)} title="Move earlier"><ArrowUp size={14}/><span className="sr-only">Move up</span></button><button type="button" disabled={index===taskRows.length-1||!!taskBusy} aria-label={'Move '+row.id+' later'} onClick={()=>void moveTask(row,index+1)} title="Move later"><ArrowDown size={14}/><span className="sr-only">Move down</span></button></div>}</div>
    </div>:<>
     <header><strong>{title}</strong><button aria-label={'Edit task '+row.id} onClick={editTask}><Pencil/></button></header>
     <div className="studio-linked-task-details"><span><small>Stage</small>{stage}</span><label>Status{statusControl}</label><span><small>Assigned to</small>{owner}</span><span><small>Deadline</small>{deadline}{taskLate(data,row)&&<b className="studio-overdue">Overdue</b>}</span></div>
     {taskDetails}
    </>}
   </article>{insertion(index+1)}</div>;
  })}
  {!taskRows.length&&<p>{target.record?'No linked tasks.':'Save the content before assigning or linking tasks.'}</p>}</section>;
 const titleInput=titleSchema&&<div className="studio-editor-title"><label>Content Title<Input aria-label={titleSchema.name} required value={form[titleSchema.name]} readOnly={!canEdit||!titleSchema.editable||titleSchema.formulaControlled} onChange={event=>set(titleSchema.name,event.target.value)}/></label></div>;
 const assignButton=entry&&entry.source!=='Tracker'&&data.permissions.Tracker?.edit&&!duplicate&&<Button className="studio-assign-button" disabled={saving||creativeBusy||!!taskBusy} onClick={()=>setAssigning(true)}><ClipboardPlus/>Assign Task</Button>;
 const cancelValue=statusField?.options?.find(option=>/^cancell?ed$/i.test(option));
 const cancelButton=!!target.record&&canEdit&&statusField?.editable&&!statusField.formulaControlled&&!/^cancell?ed$/i.test(entry?.status||'')&&<Button type="button" variant="ghost" className="content-cancel-button" disabled={!cancelValue||saving} title={cancelValue?'Cancel this content':'Cancellation is unavailable in the sheet status options'} onClick={()=>setCancelling(true)}>Cancel Content</Button>;
 const markButton=canMark&&(!isContentWorkspace||!/^published$|^cancell?ed$/i.test(entry.status.trim()))&&<Button type="button" className="studio-mark-button" disabled={saving||creativeBusy||!!taskBusy} onClick={()=>setMarking(true)}><CheckCircle2/>{target.source==='Planner'?'Mark Posted':'Mark Complete'}</Button>;
 if(createdParent)return <Dialog open onOpenChange={isOpen=>{if(!isOpen)onClose();}}><DialogContent className="studio-record-editor sm:max-w-4xl" showCloseButton={false}><DialogHeader><DialogTitle>Suggested tasks</DialogTitle><DialogDescription>The record is saved. Tasks are created only when you add them.</DialogDescription></DialogHeader><TaskRecommendations parent={createdParent} data={data} onDone={onClose} onSaved={onSaved}/></DialogContent></Dialog>;
 return <Dialog open onOpenChange={isOpen=>{if(!isOpen)close();}}><DialogContent className={isContentWorkspace?'studio-popup-ui studio-record-editor studio-content-editor':parentWorkspace?'studio-popup-ui studio-record-editor studio-parent-workspace'+(shared?' studio-shared-project':''):'studio-popup-ui studio-record-editor studio-task-editor'}>{isContentWorkspace&&entry?<><ContentWorkspace entry={entry} data={data} fields={visibleFields.filter(field=>field.name!==titleField)} form={form} formRef={formElement} tab={contentTab} onTab={setContentTab} platform={publishingPlatform} onPlatform={setPublishingPlatform} renderField={renderField} renderTitle={titleInput} taskContent={linkedTaskContent} onPerformance={onPerformance?()=>{if(changed)setDiscardAction(()=>()=>onPerformance(entry));else onPerformance(entry);}:undefined} title={form[titleField]||entry.title} onSubmit={()=>{if(canEdit)void save();}} onSet={set} canEdit={canEdit} onCreativeBusy={setCreativeBusy} contentDirty={changed} onPublishingDirty={setPublishingDirty} statusActions={<>{markButton}{cancelButton}</>}/>{duplicate&&<p className="studio-error" role="alert">This content ID is duplicated. Editing is unavailable.</p>}{error&&<p className="studio-error" role="alert">{error}</p>}
 <div className="content-workspace-footer"><div className="content-footer-secondary">{!shared&&entry&&<ShareButton records={[studioReference(entry.source,entry.record.id,entry.category)]}/>}{markButton||(/^(posted|published)$/i.test(entry.status.trim())&&<span className="content-posted-state"><CheckCircle2 size={16}/>Posted</span>)}{cancelButton}</div><div className="content-footer-primary"><span className="content-save-state">{creativeBusy?'Saving graphics…':changed?'Unsaved changes':'No unsaved changes'}</span>{canEdit&&<Button className="content-save-button" onClick={()=>void save()} disabled={!changed||saving||creativeBusy||!!taskBusy}>{saving?'Saving…':'Save Changes'}</Button>}</div></div></>:<><DialogHeader className="studio-entity-header"><DialogTitle aria-label={form[titleField]||'New record'}><Input tabIndex={shared?-1:undefined} aria-label={titleSchema?.name||'Entity name'} value={form[titleField]||''} placeholder={target.record?'Untitled record':'New '+(isTour?'tour':target.source.toLowerCase())} readOnly={!canEdit||!titleSchema?.editable||titleSchema?.formulaControlled} onChange={e=>set(titleField,e.target.value)}/></DialogTitle><div className="studio-entity-status">{statusField&&<StudioStatusSelect value={form[statusField.name]||''} options={statusField.options||[]} disabled={!canEdit||!statusField.editable||statusField.formulaControlled||saving} label="Workflow status" onChange={next=>set(statusField.name,next)}/>}</div><DialogDescription>{target.record?.id||'New record'} · {isTour?'Join Tour':editorCategory==='Exhibitions'?'Exhibition':target.source==='Project'?'Marketing Project':target.source==='Tracker'?'Task':'Exhibition'}{form.Owner?' · '+form.Owner:form['Assigned To']?' · '+form['Assigned To']:''}</DialogDescription>{(form['Start Date']||form.Deadline||form['End Date']||form['Departure Date'])&&<p className="studio-entity-dates">{[form['Start Date'],form['Departure Date']||form['End Date']||form.Deadline].filter(Boolean).map(d=>dateLabel(d)).join(' – ')}</p>}</DialogHeader>{parentWorkspace&&<nav className="studio-parent-tabs" aria-label="Item sections">{((['Details',...(target.source==='Project'?['Team']:[]),'Creators','KPIs','Tasks','History'] as NonNullable<EditTarget['tab']>[])).map(tab=><button type="button" key={tab} aria-current={parentTab===tab?'page':undefined} disabled={shared&&(tab==='Team'||tab==='Creators'||(tab==='KPIs'||tab==='History')&&!sharedProject?.kpi)} title={shared&&(tab==='Team'||tab==='Creators')?'Not included in this shared view':undefined} onClick={()=>{setParentTab(tab);const url=new URL(location.href);url.searchParams.set('tab',tab);history.replaceState({},'',url);}}>{tab}</button>)}</nav>}{parentWorkspace&&kpiVisited&&<div hidden={parentTab!=='KPIs'&&parentTab!=='History'} className="studio-parent-kpis">{shared?sharedProject?.kpi?.(parentTab==='History',setKpiDirty):<KpiPanel shareActive={parentTab==='KPIs'} embedded historyOnly={parentTab==='History'} onDirtyChange={setKpiDirty} projectId={target.record!.id} parentKind={entry?.category==='Join-Tour'?'Join-Tour':entry?.category==='Exhibitions'?'Exhibitions':'Projects'} parentDates={{start:isoDate(form['Start Date']||''),end:isoDate(form[isTour?'Departure Date':'End Date']||'')}}/>}</div>}{!shared&&parentWorkspace&&teamVisited&&target.source==='Project'&&<div className="project-team-panel" hidden={parentTab!=='Team'}><ProjectTeam projectId={target.record!.id} kind={entry?.category||'Projects'} onDirtyChange={setTeamDirty} saveRef={teamSave} disabled={saving}/></div>}{!shared&&parentWorkspace&&creatorsVisited&&<div hidden={parentTab!=='Creators'} className="studio-parent-tasks project-creators-panel"><ProjectCreators projectId={target.record!.id} kind={entry?.category||'Projects'} onDirtyChange={setCreatorDirty} saveRef={creatorSave} disabled={saving} onContent={(id,creatorId)=>{if(id){const record=data.tables.Planner?.rows.find(row=>row.id===id);if(record)setLinkedEditor({source:'Planner',record});}else setLinkedEditor({source:'Planner',defaults:{'Creator IDs':creatorId||'',Project:entry?.title||''}});}}/></div>}{parentWorkspace&&parentTab==='Tasks'&&<div className="studio-parent-tasks">{linkedTaskContent}</div>}<div hidden={parentWorkspace&&parentTab!=='Details'} className="studio-parent-details" >{duplicate&&<p className="studio-error">This permanent ID is duplicated in the database. Editing and task assignment are blocked until the conflict is resolved.</p>}{parentWorkspace&&<nav className="studio-detail-tabs" aria-label="Details sections">{groups.filter(g=>g.fields.length).map(g=><button type="button" key={g.title} aria-current={activeDetailTab===g.title?'page':undefined} onClick={()=>setDetailTab(g.title)}>{g.title}</button>)}</nav>}<div className="studio-editor-scroll"> {entry?.source==='Tracker'&&<><WorkflowNotice entry={entry} data={data} detail onView={previous=>open({source:'Tracker',record:previous.record})} onNotify={data.permissions.Tracker?.edit?(task,waiting)=>setNotification({task,waiting}):undefined}/>{taskLate(data,entry.record)&&data.permissions.Tracker?.edit&&<div className="studio-own-notify"><Button variant="outline" onClick={()=>setNotification({task:entry})}><Mail/>Notify owner</Button>{lastNotified[entry.record.id]&&<small>Last notified: {new Date(lastNotified[entry.record.id]).toLocaleString()}</small>}</div>}</>}<form ref={formElement} className="studio-editor-form" onSubmit={event=>event.preventDefault()}>{groups.filter(g=>g.fields.length).map(group=><fieldset hidden={parentWorkspace&&group.title!==activeDetailTab} data-detail-tab={group.title} key={group.title} className={'studio-editor-group '+(isTour&&group.title==='Tour & booking'?'studio-tour-booking':'')}><legend>{group.title}</legend><div className="studio-form-grid">{group.fields.map(renderField)}</div></fieldset>)}</form>{entry&&entry.source==='Planner'&&onPerformance&&<Button variant="outline" onClick={()=>onPerformance(entry)}>View Performance</Button>}
 {!parentWorkspace&&linkedTaskContent}
 {taskParent&&<section className="studio-parent-reference"><small>Linked {value(table,entry!.record,typeField)}</small><strong>{taskParent.title}</strong><Button variant="outline" onClick={()=>open({source:taskParent.source,record:taskParent.record})}><ExternalLink/>View Linked Record</Button></section>}
 </div></div>{error&&<p className="studio-error" role="alert">{error}</p>}<div className="studio-editor-actions">{!shared&&entry&&<ShareButton records={[studioReference(entry.source,entry.record.id,entry.category)]}/>}{canMark&&<Button className="studio-mark-button" disabled={saving||kpiDirty} onClick={()=>setMarking(true)}><CheckCircle2/>{target.source==='Planner'?'Mark Posted':'Mark Complete'}</Button>}{entry&&entry.source!=='Tracker'&&data.permissions.Tracker?.edit&&!duplicate&&<Button className="studio-assign-button" disabled={saving} onClick={()=>setAssigning(true)}><ClipboardPlus/>Assign Task</Button>}<Button variant="outline" onClick={close} disabled={saving}>{shared?'Close':'Cancel'}</Button>{canEdit&&<Button className="studio-save-button" onClick={()=>void save()} disabled={saving||kpiDirty||!!target.record&&!changed&&!teamDirty&&!creatorDirty}>{saving?'Saving…':'Save Changes'}</Button>}</div>
 </>}
 {notification&&<ReminderDialog task={notification.task} waiting={notification.waiting} onClose={()=>setNotification(null)} onSent={at=>setLastNotified(current=>({...current,[notification.task.record.id]:at}))}/>}
 {marking&&<Dialog open onOpenChange={setMarking}><DialogContent className="studio-confirm-dialog"><DialogHeader><DialogTitle>{target.source==='Planner'?'Mark Posted':'Mark Complete'}?</DialogTitle></DialogHeader><p>{isContentWorkspace?'This saves your edits, completes applicable production and publishing tasks, and marks the content Posted after verification. Creator performance collection and rights-review tasks remain open.':'This saves your edited fields and updates this record’s status. Related tasks keep their own status.'}</p><Button variant="outline" onClick={()=>setMarking(false)}>Cancel</Button><Button disabled={saving} onClick={()=>{setMarking(false);void save(true);}}>Confirm</Button></DialogContent></Dialog>}
 {cancelling&&<Dialog open onOpenChange={setCancelling}><DialogContent className="studio-confirm-dialog"><DialogHeader><DialogTitle>Cancel Content?</DialogTitle><DialogDescription>The content and its history will remain. Linked tasks and KPI records keep their current state. Your edits will also be saved.</DialogDescription></DialogHeader><Button variant="outline" onClick={()=>setCancelling(false)}>Keep content</Button><Button disabled={saving} onClick={()=>{setCancelling(false);void save(false,cancelValue);}}>Confirm cancellation</Button></DialogContent></Dialog>}

 {discardAction&&<Dialog open onOpenChange={isOpen=>{if(!isOpen)setDiscardAction(null);}}><DialogContent className="studio-confirm-dialog"><DialogHeader><DialogTitle>Discard unsaved changes?</DialogTitle></DialogHeader><p>Your changes have not been saved.</p><Button variant="outline" onClick={()=>setDiscardAction(null)}>Keep Editing</Button><Button disabled={(!changed&&!teamDirty&&!creatorDirty)||saving} onClick={()=>{setDiscardAction(null);void save();}}>Save Changes</Button><Button onClick={()=>{const action=discardAction;setDiscardAction(null);action();}}>Discard Changes</Button></DialogContent></Dialog>}
 {!target.record&&<RequesterField value={ownershipRequester} onChange={setOwnershipRequester} disabled={saving}/>}
 {missingIdentity&&<p className="studio-error" role="alert">This existing record has no permanent ID. It is read only to prevent accidental duplication. Its original ID needs evidence before repair.</p>}
 {!shared&&target.record?.id&&<OwnershipPanel reference={'marketing:'+target.source+':'+target.record.id}/>}
 {!shared&&target.record?.id&&<FollowupPanel initialOpen={target.followup} reference={'marketing:'+target.source+':'+target.record.id} onSaved={onSaved}/>}
 {linkedEditor&&<RecordEditor key={linkedEditor.record?.id} target={linkedEditor} data={data} onClose={()=>setLinkedEditor(null)} onSaved={onSaved} onOpen={next=>{if(next.source==='Tracker')setLinkedEditor(next);else if(next.record?.id===entry?.record.id)setLinkedEditor(null);else open(next);}}/>}
 {assigning&&entry&&<RecordEditor target={{source:'Tracker',parent:entry,defaults:{[typeField]:relationship(entry).type,[refField]:entry.record.id}}} data={data} onClose={()=>setAssigning(false)} onSaved={onSaved} onOpen={onOpen}/>}</DialogContent></Dialog>;
}
