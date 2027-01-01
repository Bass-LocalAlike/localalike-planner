'use client';
import {useState} from 'react';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Button} from '@/components/ui/button';
import {ongoing,type ProjectKind} from '@/lib/studio/project-scope';
import type {Entry} from '@/lib/studio/model';
import MultiFilter from './multi-filter';
import './project-picker.css';
type CatalogEntry={id:string;name:string;parent?:string};
export type PickerCategory={id:string;name:string;catalog:CatalogEntry[];subcategories:CatalogEntry[]};
/** A category's (or kind's) projects in a popup over the page: choose one, or view them all in Studio. */
export default function ProjectPicker({kind,items,loading,error,onSelect,onAll,onClose,keyCategory,allLabel,action}:{kind:ProjectKind;items:Entry[];loading:boolean;error:string;onSelect:(entry:Entry)=>void;onAll:()=>void;onClose:()=>void;keyCategory?:PickerCategory;allLabel?:string;action?:React.ReactNode}){
 const [query,setQuery]=useState(''),[statuses,setStatuses]=useState<string[]|null|undefined>(undefined),[sub,setSub]=useState('');
 const tours=kind==='Join-Tour',exhibitions=kind==='Exhibitions',singular=exhibitions?'exhibition or booth':tours?'join tour':'project',plural=exhibitions?'exhibitions and booths':tours?'tours':'projects';
 // A project filed under a sub-category still belongs to its key category.
 const keyOf=(id='')=>keyCategory?.catalog.find(c=>c.id===id)?.parent||id;
 const inCategory=keyCategory?items.filter(e=>keyOf(e.record.projectCategoryId)===keyCategory.id):items;
 const subCounts=new Map(keyCategory?.subcategories.map(s=>[s.id,inCategory.filter(e=>e.record.projectSubcategoryId===s.id).length])||[]);
 const scoped=sub?inCategory.filter(e=>e.record.projectSubcategoryId===sub):inCategory;
 const options=Array.from(new Set(scoped.map(e=>e.status))).sort();
 const shown=scoped.filter(e=>(statuses===undefined?ongoing(e.status):statuses===null||statuses.includes(e.status))&&(!query||`${e.title} ${e.record.id}`.toLowerCase().includes(query.toLowerCase()))).sort((a,b)=>a.title.localeCompare(b.title));
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="studio-project-picker">
  <DialogHeader><DialogTitle>{keyCategory?keyCategory.name:<>Choose {exhibitions?'an':'a'} {singular}</>}</DialogTitle></DialogHeader>
  <p>{keyCategory?'Projects in this category. Choose one to track its content and tasks together.':<>Track the {exhibitions?'event':tours?'tour':'project'}, its content and all related tasks together.</>}</p>
  {keyCategory&&keyCategory.subcategories.length>0&&<div className="project-picker-subcategories" role="group" aria-label="Sub-categories"><button type="button" aria-pressed={!sub} onClick={()=>setSub('')}>All<span>{inCategory.length}</span></button>{keyCategory.subcategories.map(s=><button type="button" key={s.id} aria-pressed={sub===s.id} onClick={()=>setSub(sub===s.id?'':s.id)}>{s.name}<span>{subCounts.get(s.id)||0}</span></button>)}</div>}
  <div className="project-picker-tools"><Input aria-label={"Search "+plural} placeholder={'Search '+plural+'…'} value={query} onChange={e=>setQuery(e.target.value)}/><MultiFilter label={exhibitions?"Exhibition status":"Project status"} shortLabel="Status" options={options} selected={statuses===undefined?options.filter(ongoing):statuses} onChange={setStatuses}/><Button variant="ghost" onClick={()=>setStatuses(undefined)}>Ongoing</Button></div>
  {loading&&<p role="status">Refreshing {plural}…</p>}{error&&<p role="alert">{error}</p>}
  <div className="project-picker-list">{shown.map(e=><button key={e.key} onClick={()=>onSelect(e)}><span><strong>{e.title}</strong><small>{e.record.id}</small></span><span className="project-picker-meta"><span className="studio-status">{e.status||'No status'}</span><small>{projectDates(e)}</small></span></button>)}{!loading&&!shown.length&&<p>{keyCategory&&!inCategory.length?'No '+plural+' in this category yet. Choose it as the category in a project’s setup to list the project here.':'No matching '+plural+'. Change the status filter to see more.'}</p>}</div>
  <div className="project-picker-actions">{action}<Button variant="outline" onClick={onAll}>{allLabel||'All '+plural}</Button></div>
 </DialogContent></Dialog>;
}
/** A project's dates as written: one day, or first and last. */
export const projectDates=(e:Entry,none='No dates')=>{const f=(d:string)=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});return !e.start?none:e.end&&e.end!==e.start?f(e.start)+' – '+f(e.end):f(e.start);};
