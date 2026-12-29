'use client';
import {useEffect,useMemo,useState} from 'react';
import {Eye,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {MENU_ITEMS,sidebarSections} from '../navigation/company-menu';
import {PAGE_KEYS,PERMISSION_GROUPS,ROLE_LABELS,ROLE_PERMISSIONS,normalizeRole,permissionsFor,type PageKey,type PermissionMap} from '@/lib/page-permissions';
import {LEVEL_LABEL,shownName,type Person} from '@/lib/people/model';
import {PersonAvatar} from './person-avatar';
import {adminPageVisible,pageVisible} from './page-visible';
import {useWords} from './words';

type Preview={email:string;role:string|null;granted:boolean;owner:boolean;permissions:PermissionMap|null;scope:string[]|null;ownedProjects:string[];directProjects:string[];projects:{id:string;owner:boolean;restricted:boolean;kpis:boolean;budget:boolean}[]};
const SENSITIVE:[PageKey,string][]=[['finance.budgets','Budgets'],['finance.expenses','Expenses & reimbursements'],['finance.invoices','Invoices & payments'],['website.bookings','Website bookings, customer details and payments'],['ugc.finance','UGC financial details'],['settings.roles','Access management'],['settings.connections','Connections & sources']];

/**
 * What one member can see and do, worked out by the same rules their own requests go through.
 * It is a report, not a session: nobody is signed in as them, nothing of theirs is opened, and nothing can be saved from here.
 */
export default function AccessPreview({person,projects,onExit}:{person:Person;projects:{id:string;name:string}[];onExit:()=>void}){
 const t=useWords(),[preview,setPreview]=useState<Preview|null>(null),[error,setError]=useState('');
 useEffect(()=>{let live=true;void fetch('/api/people/insight?view=preview&email='+encodeURIComponent(person.email),{cache:'no-store'}).then(async response=>{const body=await response.json() as Preview&{error?:string};if(!response.ok)throw Error(body.error||'Preview unavailable.');if(live)setPreview(body);}).catch(reason=>{if(live)setError(reason instanceof Error?reason.message:'Preview unavailable.');});return()=>{live=false;};},[person.email]);
 const permissions=preview?.permissions||null;
 const sections=useMemo(()=>permissions?sidebarSections(MENU_ITEMS.filter(item=>pageVisible(permissions,item.page)||adminPageVisible(preview?.role,item.page))):[],[permissions,preview?.role]);
 const pages=sections.reduce((sum,section)=>sum+section.blocks.reduce((n,block)=>n+block.items.length,0),0);
 const base=preview?.role?preview.role==='owner'?permissionsFor('owner'):ROLE_PERMISSIONS[normalizeRole(preview.role)]:null;
 const name=(id:string)=>projects.find(project=>project.id===id)?.name||id;
 const external=!!preview?.granted&&!!permissions&&!PAGE_KEYS.some(key=>permissions[key]!=='none')&&preview.directProjects.length>0;
 return <Dialog open onOpenChange={open=>{if(!open)onExit();}}><DialogContent showCloseButton={false} className="people-dialog people-preview" aria-describedby="people-preview-sub">
  <div className="people-banner" role="status"><Eye size={18} aria-hidden/><span><strong>{t('Read-only preview')}</strong> — {shownName(person)}. You are still signed in as yourself; nothing here can be saved, sent, published or approved.</span><Button size="sm" onClick={onExit}><X/>{t('Exit preview')}</Button></div>
  <header className="people-dialog-head"><PersonAvatar person={person} size={40}/><div><DialogTitle>{t('Preview access')} — {shownName(person)}</DialogTitle><DialogDescription id="people-preview-sub">{person.email}{preview?.role?' · '+(preview.role==='owner'?ROLE_LABELS.admin:ROLE_LABELS[normalizeRole(preview.role)]):''}</DialogDescription></div></header>
  <div className="people-dialog-body">{error?<p className="people-error" role="alert">{error}</p>:!preview?<p className="people-empty" role="status">Working out access…</p>
  :!preview.granted||!permissions?<p className="people-empty">This person cannot sign in. They see the sign-in page and nothing else.</p>:<>
   {external&&<p className="people-note warn">External project editor. After signing in they land directly in Project Studio for {preview.directProjects.map(name).join(', ')} and never see the Planner menu.</p>}
   {preview.scope!==null&&<p className="people-note warn">Selected projects only: every page except Projects &amp; Campaigns is hidden.</p>}
   <section className="people-preview-grid">
    <div><h3>{t('Visible navigation')} <small>{pages} page{pages===1?'':'s'}</small></h3>{sections.length?<ul className="people-nav-preview">{sections.map(section=><li key={section.id}><strong>{section.label}</strong><ul>{section.blocks.flatMap(block=>block.items).map(item=><li key={item.page}>{item.label}</li>)}</ul></li>)}</ul>:<p className="people-empty">No menu. {external?'Project Studio only.':'No page is available.'}</p>}</div>
    <div><h3>Pages and what they can do there</h3>
     <table className="people-preview-table"><thead><tr><th scope="col">Page</th><th scope="col">Level</th><th scope="col">Comes from</th></tr></thead><tbody>{PERMISSION_GROUPS.flatMap(group=>group.pages.filter(([key])=>permissions[key]!=='none').map(([key,label])=><tr key={key}><th scope="row">{label}<small>{group.label}</small></th><td><b className={'lv-'+permissions[key]}>{LEVEL_LABEL[permissions[key]]}</b><small>{permissions[key]==='edit'?'Can open, add and change':'Can open; every field is read-only'}</small></td><td>{preview.owner?'Role':base&&base[key]===permissions[key]?'Role':'Set for this person'}</td></tr>))}</tbody></table>
     {!PAGE_KEYS.some(key=>permissions[key]!=='none')&&<p className="people-empty">No page permissions.</p>}
     <h3>{t('Accessible projects')}</h3>
     {preview.owner||preview.scope===null&&permissions['marketing.projects']!=='none'?<p className="people-note">Every project the Projects &amp; Campaigns page shows ({LEVEL_LABEL[permissions['marketing.projects']]}).</p>:null}
     {preview.projects.length?<table className="people-preview-table"><thead><tr><th scope="col">Project</th><th scope="col">How</th><th scope="col">KPIs</th><th scope="col">Budget &amp; finance</th></tr></thead><tbody>{preview.projects.map(project=><tr key={project.id}><th scope="row">{name(project.id)}<small>{project.id}</small></th><td>{project.restricted?'Restricted project editor: operational tabs only':project.owner?'Project owner':'Selected project · '+LEVEL_LABEL[permissions['marketing.projects']]}</td><td>{project.kpis?'Yes':'No'}</td><td>{project.restricted?'No':'Only if granted on the project'}</td></tr>)}</tbody></table>:preview.owner||permissions['marketing.projects']!=='none'?null:<p className="people-empty">No project.</p>}
     <h3>{t('Restricted information')}</h3>
     <ul className="people-denied">{SENSITIVE.map(([key,label])=><li key={key} className={permissions[key]==='none'?'no':'yes'}><span>{label}</span><b>{permissions[key]==='none'?'Hidden':LEVEL_LABEL[permissions[key]]}</b></li>)}</ul>
    </div>
   </section>
  </>}</div>
  <footer className="people-dialog-foot"><span className="people-foot-msg">This preview was recorded in the access history.</span><Button onClick={onExit}>{t('Exit preview')}</Button></footer>
 </DialogContent></Dialog>;
}
