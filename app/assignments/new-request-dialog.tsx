'use client';
import { askText } from '@/components/ui/ask';
import {DateInput} from '@/components/ui/date-input';
import {useEffect,useMemo,useRef,useState} from 'react';
import {DialogTitle,DialogDescription} from '@/components/ui/dialog';
import RecordPopup,{RecordPopupHeader} from '@/app/studio/record-popup';
import {Paperclip,Camera,X,Send,Save,AlertCircle} from 'lucide-react';
import {ACCEPTANCE_DEPARTMENTS} from '@/lib/assignments/head-policy';
import {REQUEST_TYPES,requestType} from '@/lib/assignments/request-types';
import type {Department} from '@/lib/assignments/model';
import type {RequestContext} from '@/lib/assignments/request-context';
import type {ViewRequest} from '@/lib/assignments/request-views';
import type {RequestBrief} from '@/lib/assignments/brief';
import type {FollowupSchedule} from '@/lib/assignments/followup-policy';
import {FollowupScheduleFields} from '@/app/work/followup-panel';
import {saveRequest,SaveError,newId,mutation,uploadRequestFile,uploadsEnabled,FILE_TYPES,MAX_FILE,type SaveBody} from './request-api';

export const SOURCE_TYPES=[['Marketing','Project','Project, tour or exhibition'],['Marketing','Planner','Marketing content'],['Marketing','Tracker','Marketing task'],['Sales & Operations','Tour program','Tour program'],['Sales & Operations','SALES PIPELINE','Sales booking'],['Sales & Operations','ITINERARY BOARD','Itinerary'],['Sales & Operations','TOUR OPERATIONS','Tour operation']] as const;
export const deptLabel=(id:string)=>ACCEPTANCE_DEPARTMENTS.find(d=>d.id===id)?.label||id;
type Priority='Low'|'Normal'|'High'|'Urgent';
type Form={type:string;department:Department|'';title:string;details:string;fields:Record<string,string>;sourceKind:string;sourceId:string;requestedDate:string;priority:Priority;recipient:string;background:string;requester:string;review:boolean;reviewer:string;followup?:FollowupSchedule;confidential:boolean};
export type ComposeStart={contentBrief?:string;draft?:ViewRequest;again?:ViewRequest;department?:Department;source?:{system:string;kind:string;id:string};title?:string};
type Template={name:string;form:Partial<Form>};
const blank=(actor:string):Form=>({type:'',department:'',title:'',details:'',fields:{},sourceKind:'',sourceId:'',requestedDate:'',priority:'Normal',recipient:'',background:'',requester:'self',review:false,reviewer:actor,confidential:false});
function fromRequest(r:ViewRequest,actor:string,again=false):Form{
 const b=r.brief,src=r.origin.source;
 return {type:b.requestType||'',department:r.origin.receivingDepartment,title:b.outcome,details:b.deliverables,fields:{...(b.details||{})},sourceKind:src?src.system+'|'+src.kind:'',sourceId:src?.id||'',
  // Request again: old deadlines, responsible person, approvals and completion data are not carried over.
  requestedDate:again?'':b.requestedDate,priority:(b.work?.priority||'Normal') as Priority,recipient:again?'':b.work?.recipientEmail||'',background:b.context,requester:!b.requesterEmail||b.requesterEmail===actor?'self':b.requesterEmail,review:again?false:!!b.work?.approvalRequired,reviewer:b.work?.reviewer||actor,followup:again?undefined:b.work?.followup,confidential:!!b.confidential};
}
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());

export default function NewRequestDialog({actorEmail,context,start,onClose,onSaved}:{actorEmail:string;context:RequestContext|null;start:ComposeStart;onClose:()=>void;onSaved:(id:string,sent:boolean)=>void}){
 const draft=start.draft,recoveryKey='la-request-compose:'+actorEmail+':'+(draft?.id||'new'),templatesKey='la-request-templates:'+actorEmail;
 const initial=useMemo<Form>(()=>{
  if(draft)return fromRequest(draft,actorEmail);if(start.again)return fromRequest(start.again,actorEmail,true);
  const f=blank(actorEmail);if(start.department)f.department=start.department;if(start.source){f.sourceKind=start.source.system+'|'+start.source.kind;f.sourceId=start.source.id;}if(start.title)f.title=start.title;if(start.contentBrief){f.type="content";f.details=start.contentBrief;}return f;
 },[]);// eslint-disable-line react-hooks/exhaustive-deps
 const [form,setForm]=useState<Form>(initial),[recovered,setRecovered]=useState(false),[files,setFiles]=useState<File[]>([]),[fileError,setFileError]=useState(''),[canUpload,setCanUpload]=useState<boolean|null>(null),[tab,setTab]=useState<'request'|'files'|'more'>('request'),[busy,setBusy]=useState<''|'draft'|'send'>(''),[error,setError]=useState(''),[confirmClose,setConfirmClose]=useState(false),[templates,setTemplates]=useState<Template[]>([]),[drag,setDrag]=useState(false);
 const saved=useRef<{id:string;revision:number;stored:string}|null>(draft?{id:draft.id,revision:draft.revision,stored:JSON.stringify(fromRequest(draft,actorEmail))}:null),composeId=useRef(draft?.id||newId()),steps=useRef<Record<string,SaveBody>>({}),lastTemplate=useRef(requestType(initial.type)?.template||''),deptTouched=useRef(!!initial.department),fileInput=useRef<HTMLInputElement>(null),cameraInput=useRef<HTMLInputElement>(null);
 const type=requestType(form.type),dirty=JSON.stringify(form)!==JSON.stringify(initial)||files.length>0;
 useEffect(()=>{void uploadsEnabled().then(setCanUpload);try{setTemplates(JSON.parse(localStorage.getItem(templatesKey)||'[]'));}catch{}
  // Recover what was typed before a crash, a closed tab or a failed save.
  try{const r=JSON.parse(localStorage.getItem(recoveryKey)||'null') as {form:Form;id:string}|null;if(r?.form&&JSON.stringify(r.form)!==JSON.stringify(initial)){setForm(r.form);if(!draft&&r.id)composeId.current=r.id;setRecovered(true);}}catch{}
 },[]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{const t=setTimeout(()=>{try{if(dirty)localStorage.setItem(recoveryKey,JSON.stringify({form,id:composeId.current,at:Date.now()}));}catch{}},400);return()=>clearTimeout(t);},[form,dirty,recoveryKey]);
 const set=<K extends keyof Form>(k:K,v:Form[K])=>setForm(f=>({...f,[k]:v}));
 function chooseType(id:string){const next=requestType(id);setForm(f=>{const keepDetails=f.details.trim()&&f.details!==lastTemplate.current;const out={...f,type:id,fields:{},confidential:next?.confidential?true:f.confidential&&!requestType(f.type)?.confidential};if(next?.department&&(!deptTouched.current||!f.department))out.department=next.department;if(!keepDetails)out.details=next?.template||'';if(out.department!==f.department)out.recipient='';return out;});lastTemplate.current=next?.template||'';}
 const owners=form.department?context?.directOwners?.[form.department]||[]:[];
 const routing=!form.department?'':!context?'Checking routing…':!context.routingAvailable?'Department routing could not be verified right now. Save a draft and send it when routing is back.':form.recipient&&!owners.some(p=>p.email===form.recipient)?'The chosen person can no longer receive requests for this department. Choose the department queue or someone else.':!form.recipient&&!context.receivingDepartments.includes(form.department)?deptLabel(form.department)+' has no one set up to receive requests yet. Choose a responsible person, or save a draft.':'';
 const missing=[!form.title.trim()&&'a title',!form.department&&'a department',!form.details.trim()&&'the request details',form.sourceKind&&!form.sourceId.trim()&&'the related record ID'].filter(Boolean) as string[];
 function addFiles(list:FileList|File[]|null){if(!list)return;const ok:File[]=[],bad:string[]=[];for(const f of Array.from(list)){if(!FILE_TYPES.split(',').includes(f.type))bad.push(f.name+' (type not supported)');else if(f.size>MAX_FILE)bad.push(f.name+' (over 20 MB)');else ok.push(f.name?f:new File([f],'pasted-'+Date.now()+'.png',{type:f.type}));}setFiles(x=>[...x,...ok].slice(0,10));setFileError(bad.length?'Not added: '+bad.join(', ')+'. Use PDF, images or Office files up to 20 MB.':'');}
 function brief():RequestBrief{const fields=Object.fromEntries(Object.entries(form.fields).filter(([,v])=>v.trim()));return {requesterEmail:form.requester==='self'?actorEmail:form.requester.trim().toLowerCase(),work:{priority:form.priority,approvalRequired:form.review,reviewer:(form.reviewer||actorEmail).trim().toLowerCase(),...(form.recipient?{recipientEmail:form.recipient}:{}),...(form.followup?{followup:form.followup,followupOwner:actorEmail}:{})},outcome:form.title.trim(),deliverables:form.details.trim(),context:form.background.trim(),requestedDate:form.requestedDate,...(form.type?{requestType:form.type}:{}),...(Object.keys(fields).length?{details:fields}:{}),...(form.confidential?{confidential:true}:{})};}
 /** Each step keeps its body until confirmed, so a retry after a lost answer repeats the same identity. */
 async function step(name:string,make:()=>SaveBody){const body=steps.current[name]??=make();const result=await saveRequest(actorEmail,body);delete steps.current[name];return result;}
 async function persist(send:boolean){
  if(busy)return;if(!form.title.trim()||!form.department){setError('Add a title and choose a department before saving.');return;}
  if(send&&missing.length)setTab('request');
  if(send&&(missing.length||routing)){setError(missing.length?'Add '+missing.join(', ')+' before sending.':routing);return;}
  setBusy(send?'send':'draft');setError('');
  try{
   const id=saved.current?.id||composeId.current,snapshot=JSON.stringify(form);
   if(!saved.current){const [system,kind]=form.sourceKind.split('|');const r=await step('create:'+id,()=>({id,action:'create',expectedRevision:0,mutationId:mutation(),department:form.department,representation:{kind:'personal'},brief:brief(),...(form.sourceKind&&form.sourceId.trim()?{source:{system,kind,id:form.sourceId.trim()}}:{})}));saved.current={id,revision:r.revision,stored:snapshot};}
   else if(saved.current.stored!==snapshot){const s=saved.current;if(form.department!==(draft?.origin.receivingDepartment||form.department))throw Error('The department of a saved draft cannot change. Start a new request instead.');const r=await step('edit:'+s.revision,()=>({id:s.id,action:'edit_draft',expectedRevision:s.revision,mutationId:mutation(),brief:brief()}));saved.current={...s,revision:r.revision,stored:snapshot};}
   while(files.length){const f=files[0];try{await uploadRequestFile(saved.current.id,f);}catch(e){throw Error('The draft is saved, but “'+f.name+'” did not upload: '+(e instanceof Error?e.message:'upload failed')+'. Try again.');}files.shift();setFiles([...files]);}
   if(send){const s=saved.current;await step('submit:'+s.revision,()=>({id:s.id,action:'submit',expectedRevision:s.revision,mutationId:mutation()}));}
   try{localStorage.removeItem(recoveryKey);}catch{}
   onSaved(saved.current.id,send);
  }catch(e){setError(e instanceof SaveError&&e.uncertain?e.message:e instanceof Error?e.message:'Save not confirmed. Your entries are kept; try again.');}
  finally{setBusy('');}
 }
 function requestClose(){if(busy)return;if(dirty&&!confirmClose){setConfirmClose(true);return;}try{localStorage.removeItem(recoveryKey);}catch{}onClose();}
 async function saveTemplate(){const name=await askText({title:'Save as a template',label:'Template name',value:form.title||type?.label||'My request'});if(!name)return;const {requestedDate:_d,recipient:_r,...rest}=form;const next=[...templates.filter(t=>t.name!==name),{name:name.slice(0,60),form:rest}].slice(-20);setTemplates(next);try{localStorage.setItem(templatesKey,JSON.stringify(next));}catch{}}
 const deptTypes=REQUEST_TYPES.filter(t=>t.department===form.department||!t.department||t.id===form.type);
 const tabs:[typeof tab,string][]=[['request','Request'],['files','Attachments'+(files.length?' · '+files.length:'')],['more','More options']];
 return <RecordPopup onClose={requestClose} className="studio-task-editor request-popup request-compose" aria-describedby={undefined} onPaste={e=>{const pasted=Array.from(e.clipboardData.files);if(pasted.length){e.preventDefault();addFiles(pasted);}}} onEscapeKeyDown={e=>{if(busy){e.preventDefault();}}}>
  <RecordPopupHeader><DialogTitle>{draft?'Edit draft':'New request'}</DialogTitle><DialogDescription className="sr-only">Send a request to another department</DialogDescription></RecordPopupHeader>
  <nav className="studio-detail-tabs popup-nav popup-nav-secondary popup-nav-local request-tabs" aria-label="Request sections">{tabs.map(([id,label])=><button type="button" key={id} aria-current={tab===id?'page':undefined} onClick={()=>setTab(id)}>{label}</button>)}</nav>
  <div className="studio-editor-scroll request-form" onDragOver={e=>{if(canUpload&&e.dataTransfer.types.includes('Files')){e.preventDefault();setDrag(true);}}} onDragLeave={()=>setDrag(false)} onDrop={e=>{if(!canUpload)return;e.preventDefault();setDrag(false);addFiles(e.dataTransfer.files);}}>
   {recovered&&<p className="request-banner" role="status">We restored what you were typing.<button type="button" onClick={()=>{setForm(initial);setRecovered(false);try{localStorage.removeItem(recoveryKey);}catch{}}}>Start over</button></p>}
   <fieldset disabled={!!busy} className="request-grid" hidden={tab!=='request'}>
    <label>Send to department<select autoFocus={!draft&&!start.again&&!start.department} value={form.department} disabled={!!draft} onChange={e=>{const department=e.target.value as Department;deptTouched.current=true;setForm(f=>({...f,department,recipient:''}));if(form.type&&requestType(form.type)?.department&&requestType(form.type)?.department!==department)chooseType('');}}><option value="">Choose a department</option>{ACCEPTANCE_DEPARTMENTS.map(d=><option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
    {/* Types follow the chosen department; Other (a general request) is always available. */}
    <label>Request type<select autoFocus={!draft&&!start.again&&!!start.department} value={form.type} disabled={!form.department} onChange={e=>chooseType(e.target.value)}><option value="">{form.department?'Choose a type':'Choose a department first'}</option>{deptTypes.map(t=><option key={t.id} value={t.id}>{t.department?t.label:'Other'}</option>)}</select></label>
    <label className="span-2">Request title<input autoFocus={!!draft||!!start.again} maxLength={200} value={form.title} placeholder="What do you need?" onChange={e=>set('title',e.target.value)}/></label>
    <label className="span-2">Request details<textarea maxLength={4000} rows={6} value={form.details} placeholder="Describe what you need, who it is for and what “done” looks like." onChange={e=>set('details',e.target.value)}/></label>
    {type?.fields.map(field=><label key={field.key}>{field.label}{field.options?<select value={form.fields[field.key]||''} onChange={e=>set('fields',{...form.fields,[field.key]:e.target.value})}><option value="">Not set</option>{field.options.map(o=><option key={o}>{o}</option>)}</select>:<input maxLength={300} value={form.fields[field.key]||''} placeholder={field.placeholder} onChange={e=>set('fields',{...form.fields,[field.key]:e.target.value})}/>}</label>)}
    <label>Requested deadline<DateInput type="date" min={draft?undefined:today()} value={form.requestedDate} onChange={e=>set('requestedDate',e.target.value)}/></label>
    <label>Priority<select value={form.priority} onChange={e=>set('priority',e.target.value as Priority)}>{['Low','Normal','High','Urgent'].map(p=><option key={p}>{p}</option>)}</select></label>
    <label>Related record<select value={form.sourceKind} disabled={!!draft} onChange={e=>set('sourceKind',e.target.value)}><option value="">None</option>{SOURCE_TYPES.map(([s,k,l])=><option key={s+k} value={s+'|'+k}>{l}</option>)}</select></label>
    <label>Responsible person<select value={form.recipient} disabled={!form.department} onChange={e=>set('recipient',e.target.value)}><option value="">Department routing</option>{owners.map(p=><option key={p.email} value={p.email}>{p.name}</option>)}</select></label>
    {form.sourceKind&&<label className="span-2">Record ID<input maxLength={180} value={form.sourceId} disabled={!!draft} placeholder="The existing record ID, e.g. PRJ-0012" onChange={e=>set('sourceId',e.target.value)}/></label>}
   </fieldset>
   <section className={'request-drop'+(drag?' is-dragging':'')} aria-label="Attachments" hidden={tab!=='files'}>
    {canUpload===false?<p className="request-muted"><Paperclip size={15}/>Attachments are not available yet. Paste links in the details instead.</p>:<>
     <div className="request-drop-target"><Paperclip size={16}/><span>Drop files here, paste a screenshot, or</span><button type="button" disabled={!!busy||!canUpload} onClick={()=>fileInput.current?.click()}>upload</button><button type="button" className="request-camera" disabled={!!busy||!canUpload} onClick={()=>cameraInput.current?.click()}><Camera size={15}/>Take photo</button></div>
     <input ref={fileInput} hidden type="file" multiple accept={FILE_TYPES} onChange={e=>{addFiles(e.target.files);e.target.value='';}}/><input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" onChange={e=>{addFiles(e.target.files);e.target.value='';}}/>
     {files.length>0&&<ul className="request-files">{files.map((f,i)=><li key={i}><Paperclip size={13}/><span>{f.name}</span><small>{Math.max(1,Math.round(f.size/1024))} KB</small><button type="button" aria-label={'Remove '+f.name} disabled={!!busy} onClick={()=>setFiles(x=>x.filter((_,j)=>j!==i))}><X size={14}/></button></li>)}</ul>}
     {fileError&&<p className="request-error" role="alert">{fileError}</p>}
    </>}
   </section>
   <section className="request-more" hidden={tab!=='more'}>
    {<fieldset disabled={!!busy} className="request-grid">
     <label className="span-2">Background and references<textarea maxLength={4000} rows={3} value={form.background} onChange={e=>set('background',e.target.value)}/></label>
     <label>Requested by<select value={form.requester==='self'?'self':'other'} onChange={e=>set('requester',e.target.value==='self'?'self':'')}><option value="self">Me</option><option value="other">Someone else</option></select></label>
     {form.requester!=='self'&&<label>Their company email<input type="email" value={form.requester} onChange={e=>set('requester',e.target.value)}/></label>}
     <label className="request-check span-2"><input type="checkbox" checked={form.review} onChange={e=>set('review',e.target.checked)}/>Review the result before it is marked complete</label>
     {form.review&&<label className="span-2">Reviewer<input type="email" value={form.reviewer} onChange={e=>set('reviewer',e.target.value)}/></label>}
     <label className="request-check span-2"><input type="checkbox" checked={!!form.followup} onChange={e=>set('followup',e.target.checked?{mode:'deadline',reminders:true}:undefined)}/>Remind me to follow up</label>
     {form.followup&&<div className="span-2"><FollowupScheduleFields value={form.followup} onChange={followup=>set('followup',followup)}/></div>}
     <label className="request-check span-2"><input type="checkbox" checked={form.confidential} disabled={!!type?.confidential} onChange={e=>set('confidential',e.target.checked)}/>Confidential: only the receiving heads and the responsible person can see it{type?.confidential?' (always on for '+type.label.toLowerCase()+')':''}</label>
     <div className="span-2 request-templates">{templates.length>0&&<label>My templates<select value="" onChange={e=>{const t=templates.find(x=>x.name===e.target.value);if(t){setForm(f=>({...f,...t.form,requestedDate:'',recipient:''}));lastTemplate.current='';}}}><option value="">Apply a template…</option>{templates.map(t=><option key={t.name}>{t.name}</option>)}</select></label>}<button type="button" onClick={saveTemplate}>Save as my template</button></div>
    </fieldset>}
   </section>
   {routing&&<p className="request-warning" role="status"><AlertCircle size={15}/>{routing}</p>}
   {error&&<p className="request-error" role="alert">{error}</p>}
  </div>
  {confirmClose?<div className="studio-editor-actions request-footer"><span className="request-footer-note">Discard this request?</span><button type="button" onClick={()=>setConfirmClose(false)}>Keep editing</button><button type="button" disabled={!form.title.trim()||!form.department} onClick={()=>{setConfirmClose(false);void persist(false);}}>Save draft</button><button type="button" className="request-danger" onClick={()=>{try{localStorage.removeItem(recoveryKey);}catch{}onClose();}}>Discard</button></div>
  :<div className="studio-editor-actions request-footer"><button type="button" disabled={!!busy||!form.title.trim()||!form.department} onClick={()=>void persist(false)}><Save size={15}/>{busy==='draft'?'Saving…':'Save draft'}</button><span className="request-footer-gap"/><button type="button" disabled={!!busy} onClick={requestClose}>Cancel</button><button type="button" className="request-primary" disabled={!!busy} onClick={()=>void persist(true)}><Send size={15}/>{busy==='send'?'Sending…':'Send request'}</button></div>}
 </RecordPopup>;
}
