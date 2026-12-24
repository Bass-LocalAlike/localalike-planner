'use client';
import {useEffect,useMemo,useState} from 'react';
import {CalendarRange,FolderOpen,LayoutGrid,List,Plus,Search,Settings2,Store,TicketsPlane} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {ongoing,projectHref,type ProjectKind} from '@/lib/studio/project-scope';
import type {Entry} from '@/lib/studio/model';
import {CATEGORY_ICON_NAMES,CategoryIcon} from '../projects/category-icon';
import './projects-home.css';

type Category={id:string;name:string;order:number;parent?:string;department?:string;icon?:string;archived?:boolean};
type Folder={id:string;name:string;icon?:string;projects:Entry[];href:string;kind?:ProjectKind;category?:Category};

/** Each department's own projects, by category: folders or one list. A folder opens the category's project popup; a project opens its Studio. */
export default function ProjectsHome({department,entries,loading,error,onOpenCategory,onOpenProject,onChanged,onAddProject,onStudio}:{department:string;entries:Entry[];loading:boolean;error:string;onOpenCategory:(id:string)=>void;onOpenProject:(entry:Entry)=>void;onChanged:()=>void;onAddProject?:()=>void;onStudio:()=>void}){
 const [view,setView]=useState<'folders'|'list'>(()=>{try{return localStorage.getItem('projects-home-view')==='list'?'list':'folders';}catch{return 'folders';}});
 const [query,setQuery]=useState(''),[filter,setFilter]=useState(''),[showAll,setShowAll]=useState(false);
 const [catalog,setCatalog]=useState<{revision:number;categories:Category[]}|null>(null),[rights,setRights]=useState({canAdd:false,canManage:false});
 const [editing,setEditing]=useState<Category|'new'|null>(null);
 useEffect(()=>{try{localStorage.setItem('projects-home-view',view);}catch{/* The view still works without remembering it. */}},[view]);
 const loadCatalog=()=>fetch('/api/projects/categories',{cache:'no-store'}).then(r=>r.ok?r.json() as Promise<{catalog?:{revision:number;categories:Category[]};canAdd?:boolean;canManage?:boolean}>:null).then(json=>{if(json?.catalog){setCatalog(json.catalog);setRights({canAdd:!!json.canAdd,canManage:!!json.canManage});}}).catch(()=>{/* Folders still show from the project list. */});
 useEffect(()=>{void loadCatalog();},[]);

 const categories=catalog?.categories||[];
 const keyOf=(id='')=>categories.find(c=>c.id===id)?.parent||id;
 // A department sees only the projects it leads. Older projects without a lead department belong to Marketing.
 const own=entries.filter(e=>(e.record.projectDepartment||'Marketing')===department);
 const projects=own.filter(e=>e.category==='Projects'),visible=(list:Entry[])=>showAll?list:list.filter(e=>ongoing(e.status));
 const folders=useMemo(()=>{
  const keys=categories.filter(c=>!c.parent&&!c.archived).sort((a,b)=>a.order-b.order);
  const used=new Set(projects.map(e=>keyOf(e.record.projectCategoryId)));
  const list:Folder[]=keys.filter(c=>c.department===department||!c.department&&used.has(c.id)).map(c=>({id:c.id,name:c.name,icon:c.icon,category:c,projects:projects.filter(e=>keyOf(e.record.projectCategoryId)===c.id),href:''}));
  if(department==='Marketing'){
   list.push({id:'kind:Exhibitions',name:'Exhibitions & booths',projects:own.filter(e=>e.category==='Exhibitions'),href:projectHref('Exhibitions'),kind:'Exhibitions'});
   list.push({id:'kind:Join-Tour',name:'Join tours',projects:own.filter(e=>e.category==='Join-Tour'),href:projectHref('Join-Tour'),kind:'Join-Tour'});
  }
  const filed=new Set(list.flatMap(f=>f.projects.map(e=>e.key)));
  const loose=projects.filter(e=>!filed.has(e.key));
  if(loose.length)list.push({id:'none',name:'Not in a category',projects:loose,href:''});
  return list;
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[categories,entries,department]);
 const q=query.trim().toLowerCase();
 const rows=folders.flatMap(f=>f.projects.map(e=>({entry:e,folder:f}))).filter(({entry,folder})=>(!filter||folder.id===filter)&&(showAll||ongoing(entry.status))&&(!q||`${entry.title} ${entry.record.id} ${folder.name}`.toLowerCase().includes(q))).sort((a,b)=>a.entry.title.localeCompare(b.entry.title));
 function openFolder(f:Folder){if(f.kind){window.history.pushState({},'',f.href);window.dispatchEvent(new PopStateEvent('popstate'));}else if(f.id==='none'){setFilter('none');setView('list');}else onOpenCategory(f.id);}

 return <section className="projects-home" aria-labelledby="projects-home-title">
  <header className="projects-home-head">
   <div><h2 id="projects-home-title">{department} projects</h2><p>Every project {department} leads, by category. Open a category to choose a project and work in its Studio.</p></div>
   <div className="projects-home-actions">
    {rights.canAdd&&<Button variant="outline" onClick={()=>setEditing('new')}><Plus/>New category</Button>}
    {onAddProject&&<Button onClick={onAddProject}><Plus/>Add project</Button>}
    <div className="projects-home-switch" role="group" aria-label="View"><button type="button" aria-pressed={view==='folders'} onClick={()=>setView('folders')}><LayoutGrid aria-hidden="true"/>Folders</button><button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}><List aria-hidden="true"/>List</button><button type="button" title="Every project on the Studio calendar" onClick={onStudio}><CalendarRange aria-hidden="true"/>Studio</button></div>
   </div>
  </header>
  <div className="projects-home-tools">
   <label className="projects-home-search"><Search aria-hidden="true"/><Input aria-label="Search projects" placeholder="Search projects…" value={query} onChange={e=>{setQuery(e.target.value);if(e.target.value&&view==='folders')setView('list');}}/></label>
   <label className="projects-home-check"><input type="checkbox" checked={showAll} onChange={e=>setShowAll(e.target.checked)}/>Include finished and cancelled</label>
  </div>
  {loading&&!entries.length&&<p role="status" className="projects-home-note">Loading projects…</p>}
  {error&&<p role="alert" className="projects-home-note">{error}</p>}
  {view==='folders'?<div className="projects-home-folders">
   {folders.map(f=>{const live=visible(f.projects).length;return <article key={f.id} className="projects-home-folder">
    <button type="button" className="projects-home-folder-open" onClick={()=>openFolder(f)}>
     <span className="projects-home-icon">{f.kind==='Exhibitions'?<Store aria-hidden="true"/>:f.kind==='Join-Tour'?<TicketsPlane aria-hidden="true"/>:f.id==='none'?<FolderOpen aria-hidden="true"/>:<CategoryIcon icon={f.icon}/>}</span>
     <strong title={f.name}>{f.name}</strong>
     <small>{live} {showAll?'':'ongoing · '}{showAll?(live===1?'project':'projects'):f.projects.length+' in all'}</small>
    </button>
    {f.category&&rights.canManage&&<button type="button" className="projects-home-folder-settings" aria-label={'Category settings for '+f.name} title="Category settings" onClick={()=>setEditing(f.category!)}><Settings2 aria-hidden="true"/></button>}
   </article>;})}
   {!loading&&!folders.length&&<p className="projects-home-note">No categories yet.{rights.canAdd?' Add one to start filing projects.':''}</p>}
  </div>:<div className="projects-home-list">
   <div className="projects-home-filters" role="group" aria-label="Category"><button type="button" aria-pressed={!filter} onClick={()=>setFilter('')}>All</button>{folders.map(f=><button type="button" key={f.id} aria-pressed={filter===f.id} onClick={()=>setFilter(filter===f.id?'':f.id)}>{f.name}</button>)}</div>
   <table><thead><tr><th scope="col">Project</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Dates</th></tr></thead><tbody>
    {rows.map(({entry,folder})=><tr key={entry.key} onClick={()=>onOpenProject(entry)}><td><button type="button" onClick={event=>{event.stopPropagation();onOpenProject(entry);}}><strong>{entry.title}</strong><small>{entry.record.id}</small></button></td><td><span className="projects-home-cat">{folder.kind==='Exhibitions'?<Store aria-hidden="true"/>:folder.kind==='Join-Tour'?<TicketsPlane aria-hidden="true"/>:<CategoryIcon icon={folder.icon}/>}{folder.name}</span></td><td><span className="studio-status">{entry.status||'No status'}</span></td><td className="projects-home-dates">{dates(entry)}</td></tr>)}
   </tbody></table>
   {!rows.length&&!loading&&<p className="projects-home-note">No matching projects.{showAll?'':' Include finished and cancelled projects to see more.'}</p>}
  </div>}
  {editing&&<CategoryDialog department={department} category={editing==='new'?null:editing} canManage={rights.canManage} revision={catalog?.revision??0} onClose={()=>setEditing(null)} onSaved={async()=>{setEditing(null);await loadCatalog();window.dispatchEvent(new Event('projects:changed'));onChanged();}}/>}
 </section>;
}

function dates(e:Entry){const f=(d:string)=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});if(!e.start)return '—';return e.end&&e.end!==e.start?f(e.start)+' – '+f(e.end):f(e.start);}
const requestId=()=>'cat-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);

/** New category, or a category's icon. Names and archiving stay in project setup for company admins. */
function CategoryDialog({department,category,canManage,revision,onClose,onSaved}:{department:string;category:Category|null;canManage:boolean;revision:number;onClose:()=>void;onSaved:()=>void}){
 const [name,setName]=useState(''),[icon,setIcon]=useState(category?.icon||'folder'),[busy,setBusy]=useState(false);
 async function save(){
  if(!category&&!name.trim()){toast.error('Name the category.');return;}
  setBusy(true);
  const slug=name.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40);
  const change=category?{requestId:requestId(),expectedRevision:revision,action:'icon',id:category.id,icon}:{requestId:requestId(),expectedRevision:revision,action:'add',id:(/^[a-z]/.test(slug)?slug:'category')+'-'+Math.random().toString(36).slice(2,7),name:name.trim(),department,icon};
  try{const response=await fetch('/api/projects/categories',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(change)});const json=await response.json().catch(()=>({})) as {error?:string};if(!response.ok)throw Error(json.error||'Category could not be saved.');toast.success(category?'Icon saved.':'Category added.');onSaved();}
  catch(e){toast.error(e instanceof Error?e.message:'Category could not be saved.');}finally{setBusy(false);}
 }
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="projects-home-dialog">
  <DialogHeader><DialogTitle>{category?category.name:'New '+department+' category'}</DialogTitle></DialogHeader>
  {!category&&<label className="projects-home-field">Name<Input autoFocus maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Community trips"/></label>}
  <fieldset className="projects-home-icons"><legend>Icon</legend>{CATEGORY_ICON_NAMES.map(n=><button type="button" key={n} aria-pressed={icon===n} aria-label={n} title={n} onClick={()=>setIcon(n)}><CategoryIcon icon={n}/></button>)}</fieldset>
  <div className="projects-home-dialog-actions"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy?'Saving…':category?'Save icon':'Add category'}</Button></div>
 </DialogContent></Dialog>;
}
