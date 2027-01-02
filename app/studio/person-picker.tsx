'use client';
// One way to choose who does or approves work, everywhere: Department › Team › people, with the department's
// AI members beside them. Every default department is listed; a person appears under each department they belong to.
// Picking returns the name (what Assigned To stores), the department it was chosen under, and the person.
import {useEffect,useMemo,useState} from 'react';
import {Check,Search,Sparkles} from 'lucide-react';
import {ChevronDown} from '@/components/ui/chevron';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import AgentCharacter from '@/app/workforce/agent-character';
import {AGENT_IDENTITIES} from '@/app/workforce/agent-identity';
import type {AssignDepartment,AssignOptions,AssignPerson} from '@/lib/work/assign-options';
import type {ProfileId} from '@/lib/workforce/model';
import './person-picker.css';

let cache:Promise<AssignOptions>|null=null;
/** Loaded once per page and shared by every picker on it. */
export function loadAssignOptions(fresh=false){
 if(fresh||!cache)cache=fetch('/api/work/assign-options',{cache:'no-store'}).then(async r=>{const j=await r.json().catch(()=>({})) as AssignOptions&{error?:string};if(!r.ok)throw Error(j.error||'People could not be loaded.');return j;}).catch(e=>{cache=null;throw e;});
 return cache;
}
export function useAssignOptions(){
 const [options,setOptions]=useState<AssignOptions|null>(null),[error,setError]=useState('');
 useEffect(()=>{let live=true;loadAssignOptions().then(o=>{if(live)setOptions(o);}).catch(e=>{if(live)setError(e instanceof Error?e.message:'People could not be loaded.');});return()=>{live=false;};},[]);
 return {options,error};
}

const agentName=(id:ProfileId)=>AGENT_IDENTITIES[id as keyof typeof AGENT_IDENTITIES]?.name||id;
const agentRole=(id:ProfileId)=>AGENT_IDENTITIES[id as keyof typeof AGENT_IDENTITIES]?.role||'AI member';
/** Why someone is listed: lead of the department, on one of its projects, or from outside the company. Plain members carry no tag. */
export const personTag=(p:AssignPerson)=>[p.role==='lead'?'Lead':p.role==='project'?(p.via?'Project · '+p.via:'Project'):'',p.external?'External':''].filter(Boolean).join(' · ');

type Props={
 value:string;
 onPick:(name:string,department:string,person:AssignPerson|null)=>void;
 label:string;
 placeholder?:string;
 disabled?:boolean;
 title?:string;
 /** Only these people can be picked (for example, people allowed to approve). Others are hidden. */
 allow?:(person:AssignPerson)=>boolean;
 /** Offer "Unassigned". */
 allowEmpty?:boolean;
 /** AI members: shown with their heads. Picking one calls onPickAi; without it they are listed but not selectable. */
 onPickAi?:(profile:ProfileId,department:string)=>void;
 aiHint?:string;
 /** Names to offer when the department list is unavailable (for example, project-only accounts). */
 fallback?:string[];
 /** People who can be picked even if they are not in a department yet; they are listed under "Not in a department yet". */
 others?:AssignPerson[];
 className?:string;
};

export default function PersonPicker({value,onPick,label,placeholder='Choose a person',disabled,title,allow,allowEmpty,onPickAi,aiHint='AI members take work through Add step › Task for AI.',fallback=[],others=[],className}:Props){
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 const {options,error}=useAssignOptions();
 const needle=query.trim().toLowerCase();
 const departments=useMemo(()=>(options?.departments||[]).map(d=>({...d,people:d.people.filter(p=>(!allow||allow(p))&&(!needle||p.name.toLowerCase().includes(needle)||p.email.includes(needle)||d.label.toLowerCase().includes(needle))),agents:allow?[]:d.agents.filter(a=>!needle||agentName(a).toLowerCase().includes(needle)||d.label.toLowerCase().includes(needle))})).filter(d=>!allow||d.people.length),[options,allow,needle]);// a limited choice (approvers) shows only departments with someone to pick, and no AI
 const listed=useMemo(()=>new Set((options?.departments||[]).flatMap(d=>d.people.filter(p=>!allow||allow(p)).map(p=>p.email.toLowerCase()))),[options,allow]);
 const unplaced=options?others.filter(p=>!listed.has(p.email.toLowerCase())&&(!needle||p.name.toLowerCase().includes(needle)||p.email.toLowerCase().includes(needle))):[];
 const noDirectory=!!options&&!options.departments.length;
 const loose=(noDirectory||error?fallback:[]).filter(name=>!needle||name.toLowerCase().includes(needle));
 const pick=(name:string,department:string,person:AssignPerson|null)=>{onPick(name,department,person);setOpen(false);setQuery('');};
 // modal: the list is portalled out of the surrounding dialog; without its own scroll lock the dialog's lock blocks wheel and touch scrolling.
 return <Popover modal open={open} onOpenChange={setOpen}>
  <PopoverTrigger asChild><button type="button" className={'person-picker-trigger '+(className||'')} aria-label={label} title={title} disabled={disabled}><span className={value?undefined:'person-picker-placeholder'}>{value||placeholder}</span><ChevronDown size={16} aria-hidden="true"/></button></PopoverTrigger>
  <PopoverContent align="start" className="person-picker" onOpenAutoFocus={e=>{e.preventDefault();(e.currentTarget as HTMLElement).querySelector('input')?.focus();}}>
   <label className="person-picker-search"><Search size={15} aria-hidden="true"/><input type="search" placeholder="Search people, AI or departments" value={query} onChange={e=>setQuery(e.target.value)} aria-label="Search people"/></label>
   <div className="person-picker-list" role="listbox" aria-label={label}>
    {allowEmpty&&!needle&&<button type="button" role="option" aria-selected={!value} className="person-picker-option" onClick={()=>pick('','',null)}><span className="person-picker-name">Unassigned</span>{!value&&<Check size={15}/>}</button>}
    {!options&&!error&&<p className="person-picker-note" role="status">Loading people…</p>}
    {error&&!loose.length&&<p className="person-picker-note" role="alert">{error}</p>}
    {loose.map(name=><button key={name} type="button" role="option" aria-selected={value===name} className="person-picker-option" onClick={()=>pick(name,'',null)}><span className="person-picker-name">{name}</span>{value===name&&<Check size={15}/>}</button>)}
    {departments.map(d=><Department key={d.id} department={d} value={value} needle={needle} onPick={pick} onPickAi={onPickAi?(id,dep)=>{onPickAi(id,dep);setOpen(false);}:undefined} aiHint={aiHint}/>)}
    {unplaced.length>0&&<section className="person-picker-department" aria-label="Not in a department yet"><h4>Not in a department yet<small>{unplaced.length}</small></h4><div className="person-picker-team">{unplaced.map(p=><button key={p.email} type="button" role="option" aria-selected={value===p.name} className="person-picker-option" onClick={()=>pick(p.name,'',p)}><span className="person-picker-name">{p.name}</span>{value===p.name&&<Check size={15}/>}</button>)}</div></section>}
   </div>
  </PopoverContent>
 </Popover>;
}

function Department({department:d,value,needle,onPick,onPickAi,aiHint}:{department:AssignDepartment;value:string;needle:string;onPick:(name:string,department:string,person:AssignPerson)=>void;onPickAi?:(id:ProfileId,department:string)=>void;aiHint:string}){
 if(needle&&!d.people.length&&!d.agents.length)return null;
 const teams=[...new Set(d.people.map(p=>p.team||''))].sort((a,b)=>(a?1:0)-(b?1:0)||a.localeCompare(b));
 return <section className="person-picker-department" aria-label={d.label}>
  <h4>{d.label}<small>{d.people.length?d.people.length+(d.people.length===1?' person':' people'):'Nobody yet'}{d.agents.length?' · '+d.agents.length+' AI':''}</small></h4>
  {teams.map(team=><div key={team||'-'} className="person-picker-team">{team&&<h5>{team}</h5>}
   {d.people.filter(p=>(p.team||'')===team).map(p=><button key={p.email} type="button" role="option" aria-selected={value===p.name} className="person-picker-option" onClick={()=>onPick(p.name,d.id,p)}><span className="person-picker-name">{p.name}</span>{personTag(p)&&<small>{personTag(p)}</small>}{value===p.name&&<Check size={15}/>}</button>)}
  </div>)}
  {d.agents.length>0&&<div className="person-picker-team person-picker-ai"><h5><Sparkles size={12} aria-hidden="true"/>AI members</h5>
   {d.agents.map(id=><button key={id} type="button" role="option" aria-selected={false} aria-disabled={!onPickAi} title={onPickAi?undefined:aiHint} className="person-picker-option" onClick={()=>onPickAi?.(id,d.id)}><AgentCharacter profile={id} size={22}/><span className="person-picker-name">{agentName(id)}</span><small>{agentRole(id)}</small></button>)}
   {!onPickAi&&<p className="person-picker-note">{aiHint}</p>}
  </div>}
 </section>;
}
