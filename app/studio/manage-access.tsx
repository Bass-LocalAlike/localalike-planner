'use client';
import { askConfirm } from '@/components/ui/ask';
import {DateInput} from '@/components/ui/date-input';
// Manage Access: who can work on one project and what they may do there.
// A compact people list; one person's permissions open in the same popup; history has its own tab.
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ChevronDown} from '@/components/ui/chevron';
import {ArrowLeft,Check,Eye,History,Search,Settings2,ShieldCheck,Trash2,UserRoundPlus,Users,X} from 'lucide-react';
import {DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import RecordPopup,{RecordPopupHeader} from './record-popup';
import {effectiveAuthority,DEFAULT_PRESET,MAX_LEVEL,NO_AUTHORITY,PRESETS,describeChange,presetFor,presetLabel,type Authority,type Duration,type Level,type Levels,type PresetId,type ProjectFunction} from '@/lib/projects/function-access';
import './manage-access.css';

type Collaborator={email:string;name:string;levels:Levels|null;authority:Authority|null;preset:PresetId|null;duration:Duration|null;expiresAt:string|null;fixedExpiry:string|null;expired:boolean;kind:'grant'|'project-owner'|'selected-project'|'owner';editable:boolean;internal:boolean;staff:boolean;revision:number|null;note?:string;warning?:string};
type Fn={id:ProjectFunction;label:string};
type Listing={project:{id:string;name:string;end:string};collaborators:Collaborator[];history:{email:string;actor:string;summary:string;at:string}[];directory:{name:string;email:string}[];presets:{id:PresetId;label:string;summary:string}[];functions:{operational:Fn[];sensitive:Fn[]};authority:{id:keyof Authority;label:string;detail:string}[];contentIncludes:string[];durations:Record<Duration,string>};
type Draft={levels:Levels|null;authority:Authority;duration:Duration;date:string};
type Effective={preset:PresetId;expired:boolean;expiresAt:string|null;canEdit:string[];canView:string[];restricted:string[];authority:string[];counts:{content:number;tasks:number}};
type View={screen:'people'}|{screen:'person';email:string}|{screen:'review'}|{screen:'preview';email:string;mode:'saved'|'proposed'}|{screen:'done';verified:{email:string;access:Effective|null}[]};

const LEVEL_LABEL:Record<Level,string>={hide:'Hidden',view:'View',edit:'Edit'};
const initials=(c:{name:string;email:string})=>(c.name||c.email).split(/[\s@._-]+/).filter(Boolean).slice(0,2).map(s=>s[0]!.toUpperCase()).join('');
const lower=(e:string)=>e.trim().toLowerCase();
const EMAIL=/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const draftOf=(c:Collaborator):Draft=>({levels:c.levels,authority:c.authority||NO_AUTHORITY,duration:c.duration||'none',date:c.fixedExpiry?.slice(0,10)||''});
const same=(a:Draft,b:Draft)=>JSON.stringify(a)===JSON.stringify(b);
const today=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,10);

export function ManageAccessEntry({project}:{project:string}){
 const [allowed,setAllowed]=useState(false),[open,setOpen]=useState(false);
 useEffect(()=>{let live=true;void fetch('/api/project-access?project='+encodeURIComponent(project),{cache:'no-store'}).then(r=>{if(live)setAllowed(r.ok);}).catch(()=>{});return()=>{live=false;};},[project]);
 if(!allowed)return null;
 return <><div className="share-manage-access"><span><ShieldCheck size={16}/> Project access</span><Button variant="outline" size="sm" onClick={()=>setOpen(true)}><Users/>Manage access</Button></div>{open&&<ManageAccess project={project} onClose={()=>setOpen(false)}/>}</>;
}

function Segmented({value,max,onChange,label}:{value:Level;max:Level;onChange:(l:Level)=>void;label:string}){
 const options:Level[]=max==='edit'?['hide','view','edit']:['hide','view'];
 return <div className="ma-seg" role="radiogroup" aria-label={label}>{options.map(l=><button key={l} type="button" role="radio" aria-checked={value===l} data-level={l} onClick={()=>onChange(l)}>{LEVEL_LABEL[l]}</button>)}</div>;
}

function EffectiveView({access,name,project}:{access:Effective;name:string;project:string}){
 return <div className="ma-effective">
  <dl><div><dt>Member</dt><dd>{name}</dd></div><div><dt>Project</dt><dd>{project}</dd></div><div><dt>Role</dt><dd>{presetLabel(access.preset)}</dd></div><div><dt>Access ends</dt><dd>{access.expired?'Ended':access.expiresAt?access.expiresAt.slice(0,10):'No expiry'}</dd></div></dl>
  {access.canEdit.length>0&&<section><h4>Can edit</h4><ul>{access.canEdit.map(x=><li key={x}><Check size={14}/>{x}</li>)}</ul></section>}
  {access.canView.length>0&&<section><h4>Can view</h4><ul>{access.canView.map(x=><li key={x}><Eye size={14}/>{x}</li>)}</ul></section>}
  {access.authority.length>0&&<section><h4>Publishing authority</h4><ul>{access.authority.map(x=><li key={x}><ShieldCheck size={14}/>{x}</li>)}</ul></section>}
  {access.restricted.length>0&&<section><h4>Restricted</h4><ul className="ma-restricted">{access.restricted.map(x=><li key={x}><X size={14}/>{x}</li>)}</ul></section>}
  <p className="ma-muted">Reaches {access.counts.content} content record(s) and {access.counts.tasks} task(s) in this project.</p>
 </div>;
}

export default function ManageAccess({project,onClose}:{project:string;onClose:()=>void}){
 const [data,setData]=useState<Listing|null>(null),[error,setError]=useState(''),[status,setStatus]=useState('');
 const [drafts,setDrafts]=useState<Record<string,Draft>>({}),[added,setAdded]=useState<string[]>([]);
 const [tab,setTab]=useState<'people'|'history'>('people'),[view,setView]=useState<View>({screen:'people'});
 const [filter,setFilter]=useState<'all'|'internal'|'external'>('all'),[query,setQuery]=useState(''),[selected,setSelected]=useState<string[]>([]);
 const [adding,setAdding]=useState<string[]>([]),[addText,setAddText]=useState(''),[addPreset,setAddPreset]=useState<PresetId>(DEFAULT_PRESET),[addDuration,setAddDuration]=useState<Duration>('project'),[addDate,setAddDate]=useState('');
 const [busy,setBusy]=useState(false),[preview,setPreview]=useState<{access?:Effective;message?:string}|null>(null),[contentOpen,setContentOpen]=useState(false);
 const saving=useRef(false);
 const load=useCallback(async()=>{setError('');try{const r=await fetch('/api/project-access?project='+encodeURIComponent(project),{cache:'no-store'});const b=await r.json() as Listing&{error?:string};if(!r.ok)throw Error(b.error||'Access unavailable.');setData(b);}catch(e){setError(e instanceof Error?e.message:'Access unavailable.');}},[project]);
 useEffect(()=>{void load();},[load]);

 const people=useMemo(()=>{
  if(!data)return [] as Collaborator[];
  const extra=added.filter(e=>!data.collaborators.some(c=>c.email===e)).map(e=>({email:e,name:data.directory.find(p=>p.email===e)?.name||'',levels:null,authority:null,preset:null,duration:null,expiresAt:null,fixedExpiry:null,expired:false,kind:'grant',editable:true,internal:/@localalike\.com$/i.test(e),staff:data.directory.some(p=>p.email===e),revision:null}) as Collaborator);
  return [...data.collaborators,...extra] as Collaborator[];
 },[data,added]);
 const original=(c:Collaborator)=>draftOf(c);
 const current=(c:Collaborator)=>drafts[c.email]||original(c);
 const changed=people.filter(c=>c.editable&&drafts[c.email]&&!same(drafts[c.email]!,original(c)));
 const setDraft=(email:string,patch:Partial<Draft>)=>{const c=people.find(p=>p.email===email);if(!c)return;setDrafts(d=>({...d,[email]:{...(d[email]||original(c)),...patch}}));};
 const applyPreset=(email:string,id:PresetId)=>{if(id==='custom')return;setDraft(email,{levels:{...PRESETS[id].levels},authority:{...PRESETS[id].authority}});};
 const visible=people.filter(c=>(filter==='all'||(filter==='internal'?c.internal:!c.internal))&&(!query||(c.name+' '+c.email).toLowerCase().includes(query.toLowerCase())));
 const editableSelected=selected.filter(e=>people.find(p=>p.email===e)?.editable);
 const hasAccess=(e:string)=>people.some(c=>c.email===e&&(c.kind!=='grant'||!!(drafts[e]?drafts[e]!.levels:c.levels)));

 // Add people: names from the staff directory, or any Google email. Adding sends nothing.
 const suggestions=useMemo(()=>{const q=addText.trim().toLowerCase();if(!data||q.length<2)return [];return data.directory.filter(p=>(p.name+' '+p.email).toLowerCase().includes(q)&&!hasAccess(p.email)&&!adding.includes(p.email)).slice(0,6);},[addText,data,people,adding,drafts]);// eslint-disable-line react-hooks/exhaustive-deps
 const queue=(raw:string)=>{const found=raw.split(/[\s,;]+/).map(lower).filter(Boolean);const bad=found.filter(e=>!EMAIL.test(e));const taken=found.filter(e=>EMAIL.test(e)&&hasAccess(e));setStatus(bad.length?'Not an email: '+bad.join(', '):taken.length?'Already has access: '+taken.join(', '):'');setAdding(a=>[...new Set([...a,...found.filter(e=>EMAIL.test(e)&&!taken.includes(e))])]);setAddText('');};
 const commitAdd=()=>{if(!adding.length)return;if(addDuration==='date'&&(!addDate||addDate<today())){setStatus('Choose an end date in the future.');return;}const preset=addPreset==='custom'?DEFAULT_PRESET as keyof typeof PRESETS:addPreset;const levels=PRESETS[preset].levels,authority=PRESETS[preset].authority;setAdded(a=>[...new Set([...a,...adding])]);setDrafts(d=>({...d,...Object.fromEntries(adding.map(e=>[e,{levels:{...levels},authority:{...authority},duration:addDuration,date:addDuration==='date'?addDate:''}]))}));setStatus(adding.length+' added. Review and save to give access. Nothing is sent to them.');setAdding([]);};

 const payload=()=>changed.map(c=>{const d=current(c);return {email:c.email,levels:d.levels,authority:d.authority,duration:d.duration,expiresAt:d.duration==='date'?d.date:'',expectedRevision:c.revision};});
 async function save(){
  if(saving.current||!changed.length)return;saving.current=true;setBusy(true);setStatus('');
  try{const r=await fetch('/api/project-access?project='+encodeURIComponent(project),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({changes:payload()})});const b=await r.json() as {error?:string;verified?:{email:string;access:Effective|null}[]};if(!r.ok)throw Error(b.error||'Could not save access.');
   setDrafts({});setAdded([]);setSelected([]);await load();setView({screen:'done',verified:b.verified||[]});}
  catch(e){setStatus((e instanceof Error?e.message:'Could not save access.')+' Your changes are still here.');setView({screen:'review'});}
  finally{saving.current=false;setBusy(false);}
 }
 async function openPreview(email:string,mode:'saved'|'proposed'){
  setPreview(null);setView({screen:'preview',email,mode});
  try{const c=people.find(p=>p.email===email)!,d=current(c);
   const r=mode==='saved'?await fetch('/api/project-access?project='+encodeURIComponent(project)+'&preview='+encodeURIComponent(email),{cache:'no-store'}):await fetch('/api/project-access?project='+encodeURIComponent(project),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({levels:d.levels||PRESETS[DEFAULT_PRESET as keyof typeof PRESETS].levels,authority:d.authority,duration:d.duration,expiresAt:d.duration==='date'?d.date:''})});
   const b=await r.json() as {access?:Effective|null;message?:string;error?:string};if(!r.ok)throw Error(b.error||'Preview unavailable.');setPreview({access:b.access||undefined,message:b.message||(!b.access?'No access saved yet.':undefined)});}
  catch(e){setPreview({message:e instanceof Error?e.message:'Preview unavailable.'});}
 }
 const close=async()=>{if(busy)return;if(changed.length&&!await askConfirm('Discard unsaved access changes?','Discard changes',true))return;onClose();};
 const roleOf=(c:Collaborator)=>{const d=current(c);return d.levels?presetFor(d.levels,d.authority):null;};
 const expiryText=(c:Collaborator)=>{const d=current(c);if(!d.levels)return '';return d.duration==='project'?'Until project ends':d.duration==='date'&&d.date?'Until '+d.date:'';};

 const title=view.screen==='person'?'Permissions':view.screen==='review'?'Review changes':view.screen==='preview'?'Preview access':view.screen==='done'?'Access saved':'Manage access';
 const back=view.screen!=='people'&&view.screen!=='done';
 return <RecordPopup onClose={close} className="ma-dialog">
  <RecordPopupHeader className="ma-head">
   {back&&<Button variant="ghost" size="sm" className="ma-back" onClick={()=>setView(view.screen==='preview'&&view.mode==='proposed'?{screen:'person',email:view.email}:{screen:'people'})}><ArrowLeft/>Manage access</Button>}
   <DialogTitle>{title}</DialogTitle>
   <DialogDescription>{data?.project.name||project}</DialogDescription>
  </RecordPopupHeader>
  {error?<div className="ma-body"><p role="alert">{error}</p><Button variant="outline" onClick={()=>void load()}>Try again</Button></div>:!data?<div className="ma-body"><p role="status">Loading access…</p></div>:
  view.screen==='people'?<>
   <nav className="ma-tabs" role="tablist" aria-label="Manage access"><button role="tab" aria-selected={tab==='people'} onClick={()=>setTab('people')}><Users size={15}/>People</button><button role="tab" aria-selected={tab==='history'} onClick={()=>setTab('history')}><History size={15}/>Access history</button></nav>
   {tab==='history'?<div className="ma-body ma-history">{data.history.length?<ol>{data.history.map((h,i)=><li key={i}><time>{new Date(h.at).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</time><p><b>{h.actor}</b> changed <b>{h.email}</b></p><p className="ma-muted">{h.summary}</p></li>)}</ol>:<p className="ma-muted">No access changes yet.</p>}</div>:
   <div className="ma-body">
    <div className="ma-add">
     <div className="ma-add-row"><div className="ma-add-input"><UserRoundPlus size={16}/><input data-plain type="text" aria-label="Add people by name or email" placeholder="Add people by name or email" value={addText} onChange={e=>setAddText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'||e.key===','){e.preventDefault();if(addText.trim())queue(suggestions[0]&&!addText.includes('@')?suggestions[0].email:addText);}}} onPaste={e=>{const t=e.clipboardData.getData('text');if(/[\s,;]/.test(t.trim())){e.preventDefault();queue(t);}}}/></div><Button variant="outline" onClick={()=>addText.trim()&&queue(suggestions[0]&&!addText.includes('@')?suggestions[0].email:addText)} disabled={!addText.trim()}>Add</Button></div>
     {suggestions.length>0&&<ul className="ma-suggest" role="listbox" aria-label="Staff">{suggestions.map(p=><li key={p.email}><button type="button" onClick={()=>{setAdding(a=>[...a,p.email]);setAddText('');}}><span className="ma-avatar">{initials(p)}</span><span><b>{p.name}</b><small>{p.email}</small></span></button></li>)}</ul>}
     {adding.length>0&&<div className="ma-add-panel">
      <ul className="ma-chips">{adding.map(e=><li key={e}><Check size={13}/>{data.directory.find(p=>p.email===e)?.name||e}<button aria-label={'Remove '+e} onClick={()=>setAdding(a=>a.filter(x=>x!==e))}><X size={12}/></button></li>)}</ul>
      <div className="ma-add-grid"><label>Role<select value={addPreset} onChange={e=>setAddPreset(e.target.value as PresetId)}>{data.presets.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
       <label>Access duration<select value={addDuration} onChange={e=>setAddDuration(e.target.value as Duration)}>{(Object.keys(data.durations) as Duration[]).map(d=><option key={d} value={d}>{data.durations[d]}</option>)}</select></label>
       {addDuration==='date'&&<label>End date<DateInput type="date" min={today()} value={addDate} onChange={e=>setAddDate(e.target.value)}/></label>}</div>
      <p className="ma-muted">{data.presets.find(p=>p.id===addPreset)?.summary}{addDuration==='project'?' Access lasts until the project end date'+(data.project.end?' ('+data.project.end.slice(0,10)+')':'')+'.':''}</p>
      <div className="ma-add-actions"><Button variant="ghost" onClick={()=>setAdding([])}>Cancel</Button><Button onClick={commitAdd}>Add {adding.length} {adding.length===1?'person':'people'}</Button></div>
     </div>}
    </div>
    <div className="ma-filters"><div className="ma-chipset" role="group" aria-label="Show">{(['all','internal','external'] as const).map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f==='all'?'All members':f==='internal'?'Internal':'External'}</button>)}</div><label className="ma-search"><Search size={15}/><input data-plain type="search" aria-label="Search people" placeholder="Search" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
    {editableSelected.length>0?<div className="ma-bulk" role="toolbar" aria-label="Change selected people"><b>{editableSelected.length} selected</b>
     <select aria-label="Change role" value="" onChange={e=>{const id=e.target.value as PresetId;editableSelected.forEach(m=>applyPreset(m,id));}}><option value="">Change role…</option>{data.presets.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select>
     <select aria-label="Set one permission" value="" onChange={e=>{const [f,l]=e.target.value.split(':') as [ProjectFunction,Level];editableSelected.forEach(m=>{const d=current(people.find(p=>p.email===m)!);if(d.levels)setDraft(m,{levels:{...d.levels,[f]:l}});});}}><option value="">Permissions…</option>{[...data.functions.operational,...data.functions.sensitive].map(f=><optgroup key={f.id} label={f.label}>{(MAX_LEVEL[f.id]==='edit'?['hide','view','edit']:['hide','view']).map(l=><option key={l} value={f.id+':'+l}>{f.label}: {LEVEL_LABEL[l as Level]}</option>)}</optgroup>)}</select>
     <select aria-label="Change expiry" value="" onChange={e=>{const v=e.target.value as Duration;editableSelected.forEach(m=>setDraft(m,{duration:v,date:''}));}}><option value="">Expiry…</option><option value="project">Until project ends</option><option value="none">No expiry</option></select>
     <select aria-label="Copy permissions from" value="" onChange={e=>{const src=people.find(p=>p.email===e.target.value);if(!src)return;const d=current(src);editableSelected.filter(m=>m!==src.email).forEach(m=>setDraft(m,{levels:d.levels&&{...d.levels},authority:{...d.authority}}));}}><option value="">Copy from…</option>{people.filter(p=>p.editable&&current(p).levels).map(p=><option key={p.email} value={p.email}>{p.name||p.email}</option>)}</select>
     <Button variant="ghost" size="sm" onClick={()=>editableSelected.forEach(m=>setDraft(m,{levels:null}))}><Trash2/>Remove</Button><Button variant="ghost" size="sm" onClick={()=>setSelected([])}>Clear</Button></div>
    :<p className="ma-count"><b>People with access</b><span>{people.filter(p=>p.kind!=='grant'||current(p).levels).length} members</span></p>}
    <ul className="ma-people">{visible.map(c=>{const d=current(c),role=roleOf(c),removed=c.editable&&!d.levels,isChanged=changed.includes(c);return <li key={c.email} className={(removed?'is-removed ':'')+(isChanged?'is-changed':'')}>
     {c.editable?<input type="checkbox" aria-label={'Select '+(c.name||c.email)} checked={selected.includes(c.email)} onChange={e=>setSelected(s=>e.target.checked?[...s,c.email]:s.filter(x=>x!==c.email))}/>:<span className="ma-check-gap"/>}
     <span className="ma-avatar" aria-hidden="true">{initials(c)}</span>
     <span className="ma-who"><b>{c.name||c.email.split('@')[0]}</b><small>{c.email}</small><span className="ma-badges">{!c.internal&&<em>External</em>}{c.warning&&<em className="is-warn">{c.warning}</em>}{expiryText(c)&&!c.warning&&<em>{expiryText(c)}</em>}{d.authority.approve||d.authority.publish?<em className="is-auth">Can {[d.authority.approve&&'approve',d.authority.publish&&'publish'].filter(Boolean).join(' & ')}</em>:null}{isChanged&&<em className="is-changed">Unsaved</em>}</span>{c.note&&<small className="ma-note">{c.note}</small>}</span>
     {c.editable?(removed?<span className="ma-role"><span>{c.levels?'Access removed':'Not added'}</span><Button variant="ghost" size="sm" onClick={()=>{setDrafts(x=>{const n={...x};delete n[c.email];return n;});setAdded(a=>a.filter(e=>e!==c.email));}}>Undo</Button></span>:
      <span className="ma-role"><select aria-label={'Role for '+(c.name||c.email)} value={role||'custom'} onChange={e=>applyPreset(c.email,e.target.value as PresetId)}>{data.presets.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}<option value="custom" disabled>Custom</option></select><Button variant="ghost" size="icon" aria-label={'Permissions for '+(c.name||c.email)} onClick={()=>{setContentOpen(false);setView({screen:'person',email:c.email});}}><Settings2/></Button></span>)
     :<span className="ma-role ma-inherited">{c.kind==='owner'?'Admin':c.kind==='project-owner'?'Project Owner':'Inherited'}</span>}
    </li>;})}</ul>
    {status&&<p role="status" className="ma-status">{status}</p>}
   </div>}
   <footer className="ma-footer"><span>{changed.length?changed.length+' '+(changed.length===1?'member':'members')+' changed':'No unsaved changes'}</span><Button variant="outline" onClick={close} disabled={busy}>Cancel</Button><Button disabled={!changed.length||busy} onClick={()=>setView({screen:'review'})}>Review changes</Button></footer>
  </>:
  view.screen==='person'?(()=>{const c=people.find(p=>p.email===view.email);if(!c)return null;const d=current(c);const levels=d.levels||PRESETS[DEFAULT_PRESET as keyof typeof PRESETS].levels,role=presetFor(levels,d.authority);
   const rights=effectiveAuthority(d.authority);const setLevel=(f:ProjectFunction,l:Level)=>setDraft(c.email,{levels:{...levels,[f]:l},authority:f==='content'&&l!=='edit'?NO_AUTHORITY:d.authority});
   return <><div className="ma-body ma-person">
    <div className="ma-person-head"><span className="ma-avatar is-large">{initials(c)}</span><span><b>{c.name||c.email.split('@')[0]}</b><small>{c.email}</small>{c.note&&<small className="ma-note">{c.note}</small>}</span></div>
    <div className="ma-fields"><label>Role<select value={role} onChange={e=>applyPreset(c.email,e.target.value as PresetId)}>{data.presets.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}<option value="custom" disabled>Custom</option></select><small>{role==='custom'?'Individually configured permissions.':data.presets.find(p=>p.id===role)?.summary}</small></label>
     <label>Access duration<select value={d.duration} onChange={e=>setDraft(c.email,{levels,duration:e.target.value as Duration})}>{(Object.keys(data.durations) as Duration[]).map(x=><option key={x} value={x}>{data.durations[x]}</option>)}</select>{d.duration==='date'?<DateInput type="date" aria-label="End date" min={today()} value={d.date} onChange={e=>setDraft(c.email,{levels,date:e.target.value})}/>:<small>{d.duration==='project'?(data.project.end?'Ends '+data.project.end.slice(0,10)+' and follows changes to the project end date.':'The project has no end date yet, so access does not expire.'):'Access stays until removed.'}</small>}</label></div>
    <section className="ma-group"><h3>Project functions</h3>{data.functions.operational.map(f=><div className="ma-fn" key={f.id}><span>{f.label}</span><Segmented label={f.label} value={levels[f.id]} max={MAX_LEVEL[f.id]} onChange={l=>setLevel(f.id,l)}/></div>)}</section>
    <section className="ma-group is-sensitive"><h3>Sensitive information</h3>{data.functions.sensitive.map(f=><div className="ma-fn" key={f.id}><span>{f.label}</span><Segmented label={f.label} value={levels[f.id]} max={MAX_LEVEL[f.id]} onChange={l=>setLevel(f.id,l)}/></div>)}<p className="ma-muted">Project collaborators can view these at most. Hidden means hidden everywhere: records, files, exports and history.</p></section>
    <section className="ma-group"><button type="button" className="ma-collapse" aria-expanded={contentOpen} onClick={()=>setContentOpen(o=>!o)}><span><h3>Content permissions</h3><small>{levels.content==='edit'?'Included with Content: Edit'+(d.authority.approve||d.authority.publish?' · publishing authority on':''):'Needs Content: Edit'}</small></span><ChevronDown size={16}/></button>
     {contentOpen&&<div className="ma-content-perms">
      <h4>Content management</h4>
      <div className="ma-switch"><span><b>Create and edit content</b><small>Includes duplication. Turn off to keep view access only.</small></span><button type="button" role="switch" className="ma-toggle" aria-label="Create and edit content" aria-checked={levels.content==='edit'} onClick={()=>setLevel('content',levels.content==='edit'?'view':'edit')}><span/></button></div>
      {data.authority.map(a=><div key={a.id}>{a.id==='creative'&&<h4>Approval authority</h4>}{a.id==='publish'&&<h4>Publishing authority</h4>}<div className="ma-switch"><span><b>{a.label}</b><small>{a.detail}</small></span><button type="button" role="switch" className="ma-toggle" aria-label={a.label} aria-checked={levels.content==='edit'&&rights[a.id]} disabled={levels.content!=='edit'} onClick={()=>setDraft(c.email,{levels,authority:{...rights,[a.id]:!rights[a.id]}})}><span/></button></div></div>)}
      <div className="ma-switch"><span><b>Manage publishing connections</b><small>Only Office owners and administrators can connect accounts.</small></span><span>Restricted</span></div>
      {levels.content==='edit'&&rights.automatic&&(!rights.schedule||!rights.approve||!rights.configure)&&<p role="alert">To approve and schedule independently, enable scheduling, automatic publishing setup and final approval.</p>}
      {levels.content==='edit'&&rights.approve&&!rights.creative&&<p role="status">Another approver must approve the media first.</p>}
      <p className="ma-muted">Only approved posts with completed production work and confirmed rights can run.</p></div>}</section>
    <div className="ma-preview-actions"><Button variant="outline" size="sm" onClick={()=>void openPreview(c.email,'proposed')}><Eye/>Preview after saving</Button>{c.levels&&!added.includes(c.email)?<Button variant="ghost" size="sm" onClick={()=>void openPreview(c.email,'saved')}>Current saved access</Button>:null}</div>
    {status&&<p role="status" className="ma-status">{status}</p>}
   </div>
   <footer className="ma-footer"><span>{changed.length?changed.length+' changed':''}</span><Button variant="ghost" onClick={()=>{setDrafts(x=>{const n={...x};delete n[c.email];return n;});if(!c.levels)setAdded(a=>a.filter(e=>e!==c.email));setView({screen:'people'});}}>Cancel</Button><Button onClick={()=>{if(d.duration==='date'&&(!d.date||d.date<today())){setStatus('Choose an end date in the future.');return;}setStatus('');if(!d.levels)setDraft(c.email,{levels});setView({screen:'people'});}}>Apply</Button></footer></>;})():
  view.screen==='preview'?<><div className="ma-body">{!preview?<p role="status">Calculating with the live permission rules…</p>:preview.access?<><p className="ma-muted">{view.mode==='saved'?'Current saved access.':'Access after saving. Nothing has been saved yet.'} Calculated by the same server rules as their Studio. Nobody is signed in as them.</p><EffectiveView access={preview.access} name={people.find(p=>p.email===view.email)?.name||view.email} project={data.project.name}/></>:<p>{preview.message}</p>}</div>
   <footer className="ma-footer"><span/><Button variant="outline" onClick={()=>setView(view.mode==='proposed'?{screen:'person',email:view.email}:{screen:'people'})}>Back</Button></footer></>:
  view.screen==='review'?<><div className="ma-body ma-review">{changed.map(c=>{const before=c.levels?{levels:c.levels,authority:c.authority||NO_AUTHORITY}:null,d=current(c),after=d.levels?{levels:d.levels,authority:d.authority}:null;const lines=describeChange(before,after);const o=original(c);if(after&&(o.duration!==d.duration||o.date!==d.date))lines.push('Access duration: '+(d.duration==='date'?'until '+d.date:data.durations[d.duration]));
    return <section key={c.email}><h3>{c.name||c.email}<small>{c.email}</small></h3><ul>{lines.map(l=>{const sensitive=/KPIs|Budget|Financial|Approve|Publish|removed/.test(l);return <li key={l} className={sensitive?'is-sensitive':''}>{l.replace(/: (hide|view|edit) → (hide|view|edit)/,(_,a,b)=>': '+LEVEL_LABEL[a as Level]+' → '+LEVEL_LABEL[b as Level])}</li>;})}</ul></section>;})}
    {status&&<p role="alert" className="ma-status">{status}</p>}<p className="ma-muted">Nothing is emailed. People added here can sign in with that Google account and open only this project.</p></div>
   <footer className="ma-footer"><span>{changed.length} {changed.length===1?'member':'members'}</span><Button variant="outline" onClick={()=>setView({screen:'people'})} disabled={busy}>Back</Button><Button onClick={()=>void save()} disabled={busy||!changed.length}>{busy?'Saving…':'Confirm and save'}</Button></footer></>:
  <><div className="ma-body ma-review"><p>Saved and checked. This is the access each person now has, read back from the server:</p>{view.verified.map(v=><section key={v.email}><h3>{people.find(p=>p.email===v.email)?.name||v.email}<small>{v.email}</small></h3>{v.access?<p className="ma-muted">{presetLabel(v.access.preset)} · edits {v.access.canEdit.join(', ')||'nothing'}{v.access.restricted.length?' · restricted: '+v.access.restricted.join(', '):''}{v.access.authority.length?' · '+v.access.authority.join(', '):''}</p>:<p className="ma-muted">No project access.</p>}</section>)}</div>
   <footer className="ma-footer"><span/><Button onClick={()=>setView({screen:'people'})}>Done</Button></footer></>}
 </RecordPopup>;
}
