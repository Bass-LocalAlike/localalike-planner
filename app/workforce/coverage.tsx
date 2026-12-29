'use client';
import {useState} from 'react';
import {ChevronRight} from '@/components/ui/chevron';
import {PROFILES,isSpecialist,type Assignment,type ProfileId} from '@/lib/workforce/model';
import {agentDepartment,AI_DEPARTMENTS,supervisionGaps} from '@/lib/workforce/supervision';
import {AGENT_IDENTITIES} from './agent-identity';
import {agentTaskSections} from './office-model';
import styles from './coverage.module.css';

type Props={
 control?:Assignment;
 controls:Partial<Record<ProfileId,boolean>>;
 tasks:{id:string;title:string;taskStatus?:string;assignment:Assignment}[];
 team:boolean;
 onOpen:(id:ProfileId)=>void;
};
export default function Coverage({control,controls,tasks,team,onOpen}:Props){
 const [filter,setFilter]=useState('All');
 const [query,setQuery]=useState('');
 const rows=PROFILES.map(p=>{
  const s=control?.supervision?.[p.id];
  const gaps=control?supervisionGaps(s):[];
  const {active}=agentTaskSections(tasks,p.id);
  return {...p,person:AGENT_IDENTITIES[p.id].name,department:AI_DEPARTMENTS[agentDepartment(p.id,control)],
   open:active.length,enabled:controls[p.id],gaps,owner:s?.owner};
 });
 const filters={
  All:rows,
  'Open work':rows.filter(r=>r.open).sort((a,b)=>b.open-a.open),
  'Setup needed':rows.filter(r=>r.gaps.length),
  'Specialists':rows.filter(r=>isSpecialist(r.id))
 };
 const shown=filters[filter as keyof typeof filters].filter(r=>
  [r.person,r.name,r.department,r.responsibility].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 return <details className={styles.panel} open={!team}>
  <summary>Team coverage <span>{rows.filter(r=>r.enabled).length} enabled · {control?filters['Setup needed'].length+' need setup':'Supervision unavailable'}</span></summary>
  <div className={styles.tools}>
   {Object.entries(filters).map(([name,list])=><button key={name} type="button" aria-pressed={filter===name} onClick={()=>setFilter(name)}>{name} {list.length}</button>)}
   <input type="search" placeholder="Find a role or skill" aria-label="Find a role or skill" value={query} onChange={e=>setQuery(e.target.value)}/>
  </div>
  <div className={styles.grid}>
   {shown.map(r=><button type="button" key={r.id} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onOpen(r.id)}}>
    <small>{r.department} · {r.enabled===undefined?'Unknown':r.enabled?'Enabled':'Off'}</small>
    <strong>{r.person} <ChevronRight size={16}/></strong>
    <span>{r.name}</span>
    <small>{r.open} open · {!control?'Routing unavailable':r.gaps[0]||'Routing set'}</small>
   </button>)}
  </div>
  {!shown.length&&<p>No matching roles in this view.</p>}
  <p>Open work excludes standing duties and history. Enabled roles still require an approved scope and an available worker.</p>
 </details>;
}
