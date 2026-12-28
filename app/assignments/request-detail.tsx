'use client';
import {DateInput} from '@/components/ui/date-input';
import {useCallback,useEffect,useRef,useState} from 'react';
import {DialogTitle,DialogDescription} from '@/components/ui/dialog';
import RecordPopup,{RecordPopupHeader} from '@/app/studio/record-popup';
import {MoreHorizontal,Paperclip,Camera,Link2,Copy,RotateCcw,Send,Check,MessageSquare,Ban,ArrowUpRight,Clock3,AlertTriangle} from 'lucide-react';
import TaskPanel from '@/app/work/task-panel';
import FollowupPanel from '@/app/work/followup-panel';
import type {RequestContext} from '@/lib/assignments/request-context';
import {status,nextParty,deadline,latestUpdate,finished,refOf,type ViewRequest} from '@/lib/assignments/request-views';
import {requestType} from '@/lib/assignments/request-types';
import {isOwnRequest} from '@/lib/assignments/own-request';
import {loadOne,saveRequest,SaveError,mutation,readJson,uploadRequestFile,uploadsEnabled,FILE_TYPES,MAX_FILE,type SaveBody} from './request-api';
import {deptLabel,SOURCE_TYPES} from './new-request-dialog';
type Full=ViewRequest&{historyHasMore?:boolean};
type Panel=''|'accept'|'ask'|'decline'|'answer'|'followup'|'withdraw';
type FileRow={key:string;name:string;size:number;type:string;owner:string;at:string;url:string};
export const when=(iso:string)=>iso?new Date(iso).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
export const dateText=(d:string)=>d?new Date(d+'T12:00:00+07:00').toLocaleDateString('en-GB',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric'}):'Not set';
const EVENT:Record<string,string>={create:'Draft created',edit_draft:'Draft edited',submit:'Request sent',prepare:'Reviewed by the receiving team',respond:'Requester answered',accept:'Accepted',decline:'Declined',withdraw:'Withdrawn',execute:'Linked task created',link_execution:'Linked task created',follow_up:'Requester followed up'};
export default function RequestDetail({onTask,id,actorEmail,context,names,onClose,onChanged,onEdit,onAgain}:{onTask?:(id:string)=>void;id:string;actorEmail:string;context:RequestContext|null;names:(email:string)=>string;onClose:()=>void;onChanged:(id:string)=>void;onEdit:(r:ViewRequest)=>void;onAgain:(r:ViewRequest)=>void}){
 const [r,setR]=useState<Full|null>(null),[error,setError]=useState(''),[tab,setTab]=useState<'overview'|'work'|'related'>('overview'),[panel,setPanel]=useState<Panel>(''),[menu,setMenu]=useState(false),[busy,setBusy]=useState(false),[actionError,setActionError]=useState(''),[notice,setNotice]=useState(''),[files,setFiles]=useState<FileRow[]>([]),[canUpload,setCanUpload]=useState(false),[uploading,setUploading]=useState('');
 const [text,setText]=useState(''),[owner,setOwner]=useState(''),[date,setDate]=useState(''),[scope,setScope]=useState('');
 const panelRef=useRef<HTMLElement>(null),steps=useRef<Record<string,SaveBody>>({}),fileInput=useRef<HTMLInputElement>(null),cameraInput=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(panel)requestAnimationFrame(()=>panelRef.current?.scrollIntoView({block:'nearest',behavior:'smooth'}));},[panel]);
 const load=useCallback(async()=>{try{const next=await loadOne(id);setR(next);setError('');}catch(e){setError(e instanceof Error?e.message:'This request is unavailable.');}},[id]);
 const loadFiles=useCallback(async()=>{try{const res=await fetch('/api/assignments/files?request='+encodeURIComponent(id),{cache:'no-store'}),b=await readJson<{files:FileRow[]}>(res);if(res.ok)setFiles(b.files||[]);}catch{/* attachments are optional */}},[id]);
 useEffect(()=>{void load();void loadFiles();void uploadsEnabled().then(setCanUpload);},[load,loadFiles]);
 const me=actorEmail.toLowerCase(),viewer={email:me,leads:context?.incomingDepartments||[]};
 if(!r)return <RecordPopup onClose={onClose} className="studio-task-editor request-popup"><RecordPopupHeader><DialogTitle>{error?'Request unavailable':'Opening request'}</DialogTitle><DialogDescription>{error||'Loading…'}</DialogDescription></RecordPopupHeader>{error&&<div className="studio-editor-actions request-footer"><span className="request-footer-gap"/><button onClick={onClose}>Close</button><button className="request-primary" onClick={()=>void load()}>Try again</button></div>}</RecordPopup>;
 const sender=r.origin.submittedBy===me,lead=viewer.leads.includes(r.origin.receivingDepartment),direct=r.brief.work?.recipientEmail===me,open=['submitted','clarifying','awaiting_acceptance'].includes(r.state),own=isOwnRequest(r,me),decide=!own&&(lead||direct)&&(r.state==='submitted'||r.state==='awaiting_acceptance'),t=r.currentTask,s=status(r),next=nextParty(r,viewer),d=deadline(r),type=requestType(r.brief.requestType),done=finished(r);
 const owners=direct&&!lead?[{email:me,name:names(me)}]:context?.owners?.[r.origin.receivingDepartment]||[];
 const source=r.origin.source,sourceLabel=source?(SOURCE_TYPES.find(([sys,k])=>sys===source.system&&k===source.kind)?.[2]||source.kind)+' · '+source.id:'';
 function openPanel(p:Panel){setPanel(p);setActionError('');setNotice('');setMenu(false);if(p==='accept'){setOwner(direct&&!lead?me:r!.acceptance?.ownerEmail||r!.brief.work?.recipientEmail||'');setDate(r!.prepared?.proposedDate||r!.brief.requestedDate||'');setScope(r!.prepared?.deliverables||r!.brief.deliverables);}else setText('');}
 async function act(name:string,make:(rev:number)=>Record<string,unknown>){const key=name+':'+r!.revision,body=steps.current[key]??={id:r!.id,expectedRevision:r!.revision,mutationId:mutation(),...make(r!.revision)} as SaveBody;const res=await saveRequest(actorEmail,body);delete steps.current[key];return res;}
 async function run(label:string,job:()=>Promise<void>){if(busy)return;setBusy(true);setActionError('');try{await job();setPanel('');setNotice(label);await load();onChanged(r!.id);}catch(e){setActionError(e instanceof SaveError&&e.uncertain?e.message:e instanceof Error?e.message:'Not saved. Try again.');await load();}finally{setBusy(false);}}
 const accept=()=>run('Accepted. '+(r.brief.work?'The linked task is ready in Work & history.':''),async()=>{let rev=r.revision;if(r.state==='submitted'){const p=await act('prepare',()=>({action:'prepare',prepared:{summary:r.prepared?.summary||r.brief.outcome,deliverables:scope.trim()||r.brief.deliverables,questions:[]}}));rev=p.revision;}const key='accept:'+rev,body=steps.current[key]??={id:r.id,expectedRevision:rev,mutationId:mutation(),action:'accept',ownerEmail:owner,agreedDate:date,scope:scope.trim()} as SaveBody;await saveRequest(actorEmail,body);delete steps.current[key];});
 const ask=()=>run('Questions sent to the requester.',async()=>{await act('ask',()=>({action:'prepare',prepared:{summary:r.prepared?.summary||r.brief.outcome,deliverables:r.prepared?.deliverables||r.brief.deliverables,questions:text.split('\n').map(q=>q.trim()).filter(Boolean)}}));});
 async function upload(list:FileList|null){if(!list?.length)return;for(const f of Array.from(list)){if(!FILE_TYPES.split(',').includes(f.type)||f.size>MAX_FILE){setActionError(f.name+': use PDF, images or Office files up to 20 MB.');continue;}setUploading(f.name);try{await uploadRequestFile(r!.id,f);}catch(e){setActionError(f.name+' did not upload: '+(e instanceof Error?e.message:'try again'));}}setUploading('');await loadFiles();onChanged(r!.id);}
 // The one action that matters most for this person right now, kept in the footer.
 const primary:{label:string;icon:React.ReactNode;onClick:()=>void}|null=sender&&r.state==='draft'?{label:'Edit draft',icon:<Send size={15}/>,onClick:()=>onEdit(r)}
  :sender&&r.state==='clarifying'?{label:'Answer questions',icon:<MessageSquare size={15}/>,onClick:()=>openPanel('answer')}
  :decide?{label:'Accept',icon:<Check size={15}/>,onClick:()=>openPanel('accept')}
  :lead&&!own&&r.state==='accepted'&&!t?{label:'Create linked task',icon:<Check size={15}/>,onClick:()=>void run('Linked task created.',async()=>{await act('execute',()=>({action:'execute'}));})}
  :t&&next.party==='me'?{label:next.action,icon:<ArrowUpRight size={15}/>,onClick:()=>setTab('work')}
  :sender&&!done&&r.state!=='draft'?{label:'Follow up',icon:<MessageSquare size={15}/>,onClick:()=>openPanel('followup')}:null;
 const secondary=decide?{label:'Ask for info',onClick:()=>openPanel('ask')}:sender&&!done&&r.state!=='draft'&&primary?.label!=='Follow up'?{label:'Follow up',onClick:()=>openPanel('followup')}:null;
 const fileAllowed=canUpload&&!done&&(sender||(lead||direct||t?.ownerEmail===me)&&r.state!=='draft');
 const rows:[string,React.ReactNode][]=[['Requester',<span key="a">{names(r.brief.requesterEmail||r.origin.submittedBy)}{r.origin.senderDepartment?' · '+deptLabel(r.origin.senderDepartment):''}</span>],['Receiving department',deptLabel(r.origin.receivingDepartment)],['Responsible person',t?.ownerEmail||r.acceptance?.ownerEmail||r.brief.work?.recipientEmail?names(t?.ownerEmail||r.acceptance?.ownerEmail||r.brief.work!.recipientEmail!):'Department routing'],['Requested deadline',dateText(d.requested)],['Confirmed deadline',d.confirmed?<span key="c">{dateText(d.confirmed)}{d.changed&&<em className="request-flag"> changed</em>}</span>:'Not confirmed yet'],['Priority',r.brief.work?.priority||'Normal'],...(type?[['Request type',type.label] as [string,React.ReactNode]]:[]),...Object.entries(r.brief.details||{}).map(([k,v])=>[type?.fields.find(f=>f.key===k)?.label||k,v] as [string,React.ReactNode]),...(source?[['Related record',sourceLabel] as [string,React.ReactNode]]:[])];
 return <RecordPopup onClose={onClose} className="studio-task-editor request-popup request-detail">
  <RecordPopupHeader><DialogTitle className="request-title">{r.brief.outcome}</DialogTitle><DialogDescription className="request-subtitle"><span className="request-ref">{refOf(r.id)}</span><span className="request-status" data-tone={s.tone}>{s.label}</span><span className={'request-priority p-'+(r.brief.work?.priority||'Normal').toLowerCase()}>{r.brief.work?.priority||'Normal'}</span>{r.brief.confidential&&<span className="request-chip">Confidential</span>}</DialogDescription></RecordPopupHeader>
  <nav className="popup-nav request-tabs" aria-label="Request sections">{(['overview','work','related'] as const).map(k=><button key={k} type="button" aria-pressed={tab===k} data-state={tab===k?'active':'inactive'} onClick={()=>setTab(k)}>{k==='overview'?'Overview':k==='work'?'Work & history':'Related records'}</button>)}</nav>
  <div className="studio-editor-scroll request-body">
   {notice&&<p className="request-notice" role="status">{notice}</p>}
   {tab==='overview'&&<>
    {next.party&&<p className={'request-next'+(next.party==='me'?' is-mine':'')}><Clock3 size={15}/><span><strong>{next.party==='me'?'Your turn':'Waiting on '+(next.party==='department'?deptLabel(next.who):next.party==='requester'?'the requester':names(next.who))}</strong> · {next.action}</span></p>}
    {(d.state==='overdue'||d.state==='today'||d.extension)&&<p className="request-alert" data-tone={d.state==='overdue'?'red':'orange'}><AlertTriangle size={15}/>{d.state==='overdue'?'Overdue since '+dateText(d.date):d.state==='today'?'Due today':''}{d.extension?' New deadline proposed'+(d.extension.requestedDate?': '+dateText(d.extension.requestedDate):'')+' · '+d.extension.reason:''}</p>}
    <dl className="request-facts">{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <h3>Request details</h3><p className="request-text">{r.brief.deliverables||'No details yet.'}</p>
    {r.brief.context&&<><h3>Background</h3><p className="request-text">{r.brief.context}</p></>}
    {r.prepared?.questions.length?<section className="request-questions"><h3>{r.state==='clarifying'?'Questions for the requester':'Earlier questions'}</h3><ol>{r.prepared.questions.map((q,i)=><li key={i}>{q}</li>)}</ol>{r.events.filter(e=>e.action==='respond').map(e=><blockquote key={e.requestId}><small>{names(e.actor)} · {when(e.at)}</small>{e.text}</blockquote>)}</section>:null}
    {r.acceptance&&<section><h3>Agreed scope</h3><p className="request-text">{r.acceptance.scope}</p></section>}
    <section className="request-attachments"><h3>Attachments{files.length?' · '+files.length:''}</h3>{files.length?<ul className="request-files">{files.map(f=><li key={f.key}><Paperclip size={13}/><a href={f.url} target="_blank" rel="noreferrer">{f.name}</a><small>{names(f.owner)}{f.at?' · '+when(f.at):''}</small></li>)}</ul>:<p className="request-muted">No files yet.</p>}
     {fileAllowed&&<div className="request-inline-actions"><button type="button" disabled={!!uploading} onClick={()=>fileInput.current?.click()}><Paperclip size={15}/>{uploading?'Uploading '+uploading+'…':'Add file'}</button><button type="button" className="request-camera" disabled={!!uploading} onClick={()=>cameraInput.current?.click()}><Camera size={15}/>Take photo</button><input ref={fileInput} hidden type="file" multiple accept={FILE_TYPES} onChange={e=>{void upload(e.target.files);e.target.value='';}}/><input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" onChange={e=>{void upload(e.target.files);e.target.value='';}}/></div>}
    </section>
   </>}
   {tab==='work'&&<>
    <p className="request-muted">{latestUpdate(r)}</p>
    {t?<TaskPanel key={t.id+':'+r.revision} id={t.id} onSaved={()=>{void load();onChanged(r.id);}}/>:<p className="request-muted">{r.state==='accepted'?'The linked task has not been created yet.':'Work starts once the receiving team accepts this request.'}</p>}
    {sender&&r.state!=='draft'&&<FollowupPanel reference={'request:'+r.id}/>}
    <h3>History</h3><ol className="request-timeline">{r.events.map(e=><li key={e.requestId}><strong>{EVENT[e.action]||e.action.replaceAll('_',' ')}</strong><small>{names(e.actor)} · {when(e.at)}</small>{e.text&&<p className="request-text">{e.text}</p>}</li>)}</ol>{r.historyHasMore&&<p className="request-muted">Earlier events are kept in the audit archive.</p>}
   </>}
   {tab==='related'&&<ul className="request-related">
    {source&&<li><Link2 size={15}/><span><strong>Original record</strong><small>{sourceLabel}</small></span></li>}
    {r.execution.map(x=><li key={x.domain+x.id}><ArrowUpRight size={15}/><a onClick={onTask?e=>{e.preventDefault();onTask(x.id)}:undefined} href={'/my-tasks?task='+encodeURIComponent(x.id)}><strong>Linked task</strong><small>{x.id}</small></a></li>)}
    {!source&&!r.execution.length&&<li className="request-muted">No linked records yet. A task is linked when the receiving team accepts.</li>}
   </ul>}
   {panel&&<section ref={panelRef} className="request-panel" aria-label="Action">
    {panel==='accept'&&<><h3>Accept this request</h3><div className="request-grid"><label>Responsible person<select value={owner} onChange={e=>setOwner(e.target.value)}>{!(direct&&!lead)&&<option value="">Assign later (team queue)</option>}{owners.map(p=><option key={p.email} value={p.email}>{p.name}</option>)}</select></label><label>Confirmed deadline<DateInput type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><label className="span-2">Agreed scope<textarea rows={3} maxLength={12000} value={scope} onChange={e=>setScope(e.target.value)}/></label></div>{d.requested&&date&&date!==d.requested&&<p className="request-muted">The requester asked for {dateText(d.requested)}. Both dates stay in the history.</p>}</>}
    {panel==='ask'&&<><h3>Ask the requester</h3><label>Questions, one per line<textarea rows={4} maxLength={12000} value={text} onChange={e=>setText(e.target.value)} autoFocus/></label></>}
    {panel==='decline'&&<><h3>Decline</h3><label>Reason for the requester<textarea rows={3} maxLength={12000} value={text} onChange={e=>setText(e.target.value)} autoFocus/></label></>}
    {panel==='answer'&&<><h3>Your answer</h3><label>Answer the questions above<textarea rows={4} maxLength={12000} value={text} onChange={e=>setText(e.target.value)} autoFocus/></label></>}
    {panel==='followup'&&<><h3>Follow up</h3><label>Note (optional)<textarea rows={2} maxLength={2000} value={text} placeholder="e.g. Any update? We need it for Friday's meeting." onChange={e=>setText(e.target.value)} autoFocus/></label><p className="request-muted">{names(next.party==='department'?'':next.who)||deptLabel(r.origin.receivingDepartment)} gets an in-app notice. {r.events.filter(e=>e.action==='follow_up').length?'Earlier follow-ups: '+r.events.filter(e=>e.action==='follow_up').map(e=>when(e.at)).join(', ')+'.':''}</p></>}
    {panel==='withdraw'&&<><h3>Withdraw this request?</h3><p className="request-muted">The receiving team is told it is no longer needed. It stays in Completed with its history.</p></>}
    {actionError&&<p className="request-error" role="alert">{actionError}</p>}
   </section>}
   {!panel&&actionError&&<p className="request-error" role="alert">{actionError}</p>}
  </div>
  <div className="studio-editor-actions request-footer">
   {panel?<><span className="request-footer-gap"/><button type="button" disabled={busy} onClick={()=>setPanel('')}>Cancel</button>
    <button type="button" className={panel==='decline'||panel==='withdraw'?'request-danger':'request-primary'} disabled={busy||(panel==='accept'?!date||!scope.trim()||!!owner&&!owners.some(p=>p.email===owner):['ask','decline','answer'].includes(panel)&&!text.trim())} onClick={()=>{
     if(panel==='accept')void accept();else if(panel==='ask')void ask();
     else if(panel==='decline')void run('Declined. The requester has been told why.',async()=>{await act('decline',()=>({action:'decline',text:text.trim()}));});
     else if(panel==='answer')void run('Answer sent. The receiving team will review it.',async()=>{await act('respond',()=>({action:'respond',text:text.trim()}));});
     else if(panel==='followup')void run('Follow-up sent.',async()=>{await act('follow_up',()=>({action:'follow_up',...(text.trim()?{text:text.trim()}:{})}));});
     else if(panel==='withdraw')void run('Request withdrawn.',async()=>{await act('withdraw',()=>({action:'withdraw'}));});
    }}>{busy?'Saving…':panel==='accept'?(r.brief.work?'Accept and create task':'Accept'):panel==='ask'?'Send questions':panel==='decline'?'Decline request':panel==='answer'?'Send answer':panel==='followup'?'Send follow-up':'Withdraw'}</button></>
   :<><div className="request-menu-wrap"><button type="button" className="request-icon" aria-label="More actions" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}><MoreHorizontal size={18}/></button>{menu&&<div className="request-menu" role="menu">
     {sender&&<button role="menuitem" onClick={()=>{setMenu(false);onAgain(r);}}><RotateCcw size={15}/>Request again</button>}
     <button role="menuitem" onClick={()=>{void navigator.clipboard?.writeText(location.origin+'/my-requests?request='+encodeURIComponent(r.id));setMenu(false);setNotice('Link copied.');}}><Copy size={15}/>Copy link</button>
     {decide&&<button role="menuitem" onClick={()=>openPanel('decline')}><Ban size={15}/>Decline</button>}
     {sender&&(open||r.state==='draft')&&<button role="menuitem" onClick={()=>openPanel('withdraw')}><Ban size={15}/>{r.state==='draft'?'Discard draft':'Withdraw request'}</button>}
    </div>}</div><span className="request-footer-gap"/>
    {secondary&&<button type="button" disabled={busy} onClick={secondary.onClick}>{secondary.label}</button>}
    {primary?<button type="button" className="request-primary" disabled={busy} onClick={primary.onClick}>{primary.icon}{primary.label}</button>:<button type="button" onClick={onClose}>Close</button>}</>}
  </div>
 </RecordPopup>;
}
