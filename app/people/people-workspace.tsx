'use client';
import { askConfirm } from '@/components/ui/ask';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Columns3,GitBranch,List,MoreHorizontal,Plus,Search,SlidersHorizontal} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {DropdownMenu,DropdownMenuCheckboxItem,DropdownMenuContent,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {ListPager,usePagedList} from '@/components/list-pager';
import HeadSettings from '../assignments/head-settings';
import DatabaseModulePage,{type DatabaseModule} from '../marketing/database-module-page';
import {ACCESS_LABEL,accessLevel,accessSummary,departmentNames,departmentsOf,filterPeople,groupPeople,GROUPINGS,noFilters,personStatus,roleName,shownName,unassigned,type AccessLevel,type Filters,type Grouping,type OrgUnit,type Person} from '@/lib/people/model';
import AccessPreview from './access-preview';
import PeopleOrg from './people-org';
import AgentCharacter from '@/app/workforce/agent-character';
import PersonDialog,{type DialogData} from './person-dialog';
import {PersonAvatar} from './person-avatar';
import {useWords} from './words';
import './people.css';

type Tab='directory'|'organization'|'access'|'performance';
type Data=DialogData&{role:string;agents?:import('@/lib/workforce/roster').AiMember[]};
type Column='department'|'position'|'team'|'manager'|'access'|'role'|'projects'|'kind'|'employment'|'status';
const COLUMNS:[Column,string][]=[['department','Department'],['position','Position'],['team','Team'],['manager','Manager'],['access','Access'],['role','Role'],['projects','Projects'],['kind','Type'],['employment','Employment'],['status','Status']];
const DEFAULT_COLUMNS:Column[]=['department','position','access','status'];
const ACCESS_COLUMNS:Column[]=['role','access','projects','status'];
const TABS:Tab[]=['directory','organization','access','performance'];
const STORE='people:view:v1';
type Saved={filters:Filters;group:Grouping|'';columns:Column[]};
function restore():Saved{try{const raw=JSON.parse(sessionStorage.getItem(STORE)||'null') as Partial<Saved>|null;return {filters:{...noFilters,...(raw?.filters||{})},group:raw?.group||'',columns:raw?.columns?.length?raw.columns:DEFAULT_COLUMNS};}catch{return {filters:noFilters,group:'',columns:DEFAULT_COLUMNS};}}
const tabFromUrl=(fallback:Tab):Tab=>{const value=new URLSearchParams(window.location.search).get('tab');return TABS.includes(value as Tab)?value as Tab:fallback;};

/** The one place for the team directory, the organization, page access and (later) employee performance. */
export default function PeopleWorkspace({entry,sheet,canEditSheet}:{entry:Tab;sheet:DatabaseModule;canEditSheet:boolean}){
 const t=useWords();
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[tab,setTabState]=useState<Tab>(entry);
 const [saved,setSaved]=useState<Saved>({filters:noFilters,group:'',columns:DEFAULT_COLUMNS});
 const [editing,setEditing]=useState<{person:Person|null;tab?:'profile'|'organization'|'permissions'|'projects'|'history'}|null>(null),[previewing,setPreviewing]=useState<Person|null>(null),[showSheet,setShowSheet]=useState(false);
 const scroll=useRef<Record<string,number>>({});
 const load=useCallback(()=>{setError('');void fetch('/api/people',{cache:'no-store'}).then(async response=>{const body=await response.json() as Data&{error?:string};if(!response.ok)throw Error(body.error||'People directory unavailable.');setData(body);}).catch(reason=>setError(reason instanceof Error?reason.message:'People directory unavailable.'));},[]);
 useEffect(()=>{load();setSaved(restore());},[load]);
 // The address decides the tab, so /people?tab=organization is a link that works, and Back returns to the tab you left.
 useEffect(()=>{const sync=()=>setTabState(tabFromUrl(entry));sync();window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync);},[entry]);
 useEffect(()=>{try{sessionStorage.setItem(STORE,JSON.stringify(saved));}catch{}},[saved]);
 const can=data?.can||{access:false,org:false,admin:false};
 const allowed=TABS.filter(item=>item!=='access'||can.access);
 const current=allowed.includes(tab)?tab:'directory';
 function setTab(next:Tab){scroll.current[current]=window.scrollY;const url=new URL(window.location.href);url.pathname='/people';if(next==='directory')url.searchParams.delete('tab');else url.searchParams.set('tab',next);window.history.replaceState(window.history.state,'',url);setTabState(next);requestAnimationFrame(()=>window.scrollTo({top:scroll.current[next]||0}));}
 const people=data?.people||[];
 const nameOf=useCallback((email:string)=>{const found=people.find(person=>person.email===email);return found?shownName(found):email;},[people]);
 const shown=useMemo(()=>filterPeople(current==='access'?people.filter(person=>accessLevel(person.access)!=='none'):people,saved.filters),[people,saved.filters,current]);
 const setFilter=(key:keyof Filters,value:string)=>setSaved(now=>({...now,filters:{...now.filters,[key]:value}}));
 const filtered=Object.values(saved.filters).some(Boolean),extra=[saved.filters.project,saved.filters.level,saved.filters.kind].filter(Boolean).length;
 const departments=useMemo(()=>departmentNames(data?.units||[],people),[data,people]);
 const roles=useMemo(()=>[...new Set(people.map(person=>roleName(person.access)))].sort(),[people]);
 const statuses=useMemo(()=>[...new Set(people.map(personStatus))].sort(),[people]);
 const projectIds=useMemo(()=>[...new Set(people.flatMap(person=>person.projects))].sort(),[people]);
 const projectName=(id:string)=>data?.projects.find(project=>project.id===id)?.name||id;
 const headMembers=useMemo(()=>people.filter(person=>person.email&&person.access).map(person=>({id:null,email:person.email,role:person.access!.role,permissions:person.access!.permissions,addedBy:'',createdAt:'',name:person.name,teamId:person.teamId,teamStatus:person.teamStatus,accessGranted:person.access!.granted})),[people]);
 async function remove(person:Person){
  if(!await askConfirm('Remove sign-in for '+shownName(person)+'? Their directory entry, profile and history stay.','Remove sign-in',true))return;
  const response=await fetch('/api/roles?email='+encodeURIComponent(person.email),{method:'DELETE'}),body=await response.json() as {error?:string};
  if(!response.ok){toast.error(body.error||'Could not remove sign-in.');return;}
  toast.success('Sign-in removed',{description:person.email});load();
 }
 async function sync(){const response=await fetch('/api/roles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({command:'syncDirectory'})}),body=await response.json() as {error?:string};if(!response.ok){toast.error(body.error||'Could not match the directory.');return;}toast.success('Directory matched. Existing access kept.');load();}

 const toolbar=<div className="people-toolbar">
  <label className="people-search"><Search size={15} aria-hidden/><input type="search" data-plain value={saved.filters.q} placeholder={t('Search people…')} aria-label={t('Search people…')} onChange={event=>setFilter('q',event.target.value)}/></label>
  <select aria-label={t('Department')} value={saved.filters.department} onChange={event=>setFilter('department',event.target.value)}><option value="">{t('All departments')}</option>{departments.map(item=><option key={item}>{item}</option>)}<option>{unassigned}</option></select>
  {can.access&&<select aria-label={t('Role')} value={saved.filters.role} onChange={event=>setFilter('role',event.target.value)}><option value="">{t('All roles')}</option>{roles.map(item=><option key={item}>{item}</option>)}</select>}
  <select aria-label={t('Status')} value={saved.filters.status} onChange={event=>setFilter('status',event.target.value)}><option value="">{t('All statuses')}</option>{statuses.map(item=><option key={item}>{item}</option>)}</select>
  <Popover><PopoverTrigger asChild><button type="button" className={'people-tool'+(extra||saved.group?' on':'')} aria-label={t('More filters')+(extra?' ('+extra+' on)':'')} title={t('More filters')}><SlidersHorizontal size={16}/>{extra>0&&<b>{extra}</b>}</button></PopoverTrigger><PopoverContent align="start" className="people-pop">
   {can.access&&<label className="people-field"><span>{t('Project')}</span><select value={saved.filters.project} onChange={event=>setFilter('project',event.target.value)}><option value="">{t('All projects')}</option>{projectIds.map(id=><option key={id} value={id}>{id} — {projectName(id)}</option>)}</select></label>}
   {can.access&&<label className="people-field"><span>{t('Access level')}</span><select value={saved.filters.level} onChange={event=>setFilter('level',event.target.value)}><option value="">{t('All access levels')}</option>{(Object.keys(ACCESS_LABEL) as AccessLevel[]).map(level=><option key={level} value={level}>{ACCESS_LABEL[level]}</option>)}</select></label>}
   <label className="people-field"><span>{t('Type')}</span><select value={saved.filters.kind} onChange={event=>setFilter('kind',event.target.value)}><option value="">{t('Internal and external')}</option><option>Internal</option><option>External</option></select></label>
   <label className="people-field"><span>{t('Group by')}</span><select value={saved.group} onChange={event=>setSaved(now=>({...now,group:event.target.value as Grouping|''}))}><option value="">{t('No grouping')}</option>{GROUPINGS.filter(([key])=>can.access||key!=='project'&&key!=='access').map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  </PopoverContent></Popover>
  {current!=='organization'&&<DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="people-tool" aria-label={t('Columns')} title={t('Columns')}><Columns3 size={16}/></button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuLabel>{t('Columns')}</DropdownMenuLabel>{COLUMNS.filter(([key])=>can.access||!['access','role','projects'].includes(key)).map(([key,label])=><DropdownMenuCheckboxItem key={key} checked={saved.columns.includes(key)} onSelect={event=>event.preventDefault()} onCheckedChange={on=>setSaved(now=>({...now,columns:on?[...now.columns,key]:now.columns.filter(item=>item!==key)}))}>{t(label)}</DropdownMenuCheckboxItem>)}</DropdownMenuContent></DropdownMenu>}
  {filtered&&<button type="button" className="people-link" onClick={()=>setSaved(now=>({...now,filters:noFilters}))}>{t('Clear filters')}</button>}
  {current!=='access'&&<div className="people-view" role="group" aria-label="View"><button type="button" aria-pressed={current==='directory'} onClick={()=>setTab('directory')}><List size={15}/>{t('List')}</button><button type="button" aria-pressed={current==='organization'} onClick={()=>setTab('organization')}><GitBranch size={15}/>{t('Tree')}</button></div>}
 </div>;

 return <section className="people-ws">
  <div className="people-head">
   <nav className="module-source-tabs" aria-label={t('People & Access')}>{allowed.map(item=><button key={item} type="button" className={current===item?'active':''} aria-pressed={current===item} onClick={()=>setTab(item)}>{t(item[0].toUpperCase()+item.slice(1))}</button>)}</nav>
   {data&&<span className="people-count">{people.length} {t('people')}</span>}
   {can.access&&<Button onClick={()=>setEditing({person:null})}><Plus/>{t('Add member')}</Button>}
  </div>
  {error?<div className="people-empty" role="alert"><p>{error}</p><Button variant="outline" onClick={load}>Try again</Button></div>
  :!data?<p className="people-empty" role="status">{t('Loading people…')}</p>
  :current==='performance'?<section className="people-placeholder"><span className="eyebrow">{t('Performance')}</span><h2>{t('Not set up yet.')}</h2><p>{t('The employee performance management system is being prepared for a future update.')}</p></section>
  :<>
   {toolbar}
   {current==='organization'?<PeopleOrg people={shown} all={people} units={data.units} query={saved.filters.q} canOrg={can.org} agents={data.agents} onOpen={person=>setEditing({person,tab:'organization'})} onChanged={next=>setData(now=>now?{...now,...next}:now)}/>
   :<PeopleTable people={shown} columns={current==='access'?ACCESS_COLUMNS:saved.columns.filter(key=>can.access||!['access','role','projects'].includes(key))} group={saved.group} nameOf={nameOf} projectName={projectName} can={can} me={data.me} resetKey={JSON.stringify(saved.filters)+saved.group+current} onOpen={(person,to)=>setEditing({person,tab:to})} onPreview={setPreviewing} onRemove={remove}/>}
   {current==='directory'&&!!data.agents?.length&&<AiMembers agents={data.agents} nameOf={email=>nameOf(email)}/>}
   {current==='access'&&<div className="people-panels">
    <details className="people-panel"><summary>Department head acceptance</summary><HeadSettings key={data.me} managerEmail={data.me} members={headMembers}/></details>
    {people.some(person=>!person.teamId&&person.access?.role!=='owner')&&<details className="people-panel"><summary>Access without a directory entry</summary><p className="people-note">{people.filter(person=>!person.teamId&&person.access?.role!=='owner').length} access profile(s) have no Team Directory entry. Matching adds the entry; access stays as it is.</p><Button variant="outline" size="sm" onClick={()=>void sync()}>Match access profiles to Directory</Button></details>}
   </div>}
   {current==='directory'&&canEditSheet&&<details className="people-panel" open={showSheet} onToggle={event=>setShowSheet(event.currentTarget.open)}><summary>Team Directory source records</summary>{showSheet&&<DatabaseModulePage module={sheet} canEdit={canEditSheet}/>}</details>}
  </>}
  {editing&&data&&<PersonDialog key={editing.person?.email||'new'} person={editing.person} data={data} initialTab={editing.tab} onClose={()=>setEditing(null)} onPreview={person=>{setEditing(null);setPreviewing(person);}} onSaved={next=>setData(now=>now?{...now,people:next.people,units:next.units||now.units}:now)}/>}
  {previewing&&data&&<AccessPreview person={previewing} projects={data.projects} onExit={()=>setPreviewing(null)}/>}
 </section>;
}

function PeopleTable({people,columns,group,nameOf,projectName,can,me,resetKey,onOpen,onPreview,onRemove}:{people:Person[];columns:Column[];group:Grouping|'';nameOf:(email:string)=>string;projectName:(id:string)=>string;can:{access:boolean;org:boolean;admin:boolean};me:string;resetKey:string;onOpen:(person:Person,tab?:'profile'|'organization'|'permissions')=>void;onPreview:(person:Person)=>void;onRemove:(person:Person)=>void}){
 const t=useWords();
 // Grouped lists keep their order through paging: a group's heading is drawn before its first row on each page.
 const ordered=useMemo(()=>group?groupPeople(people,group,nameOf).flatMap(set=>set.members.map(person=>({person,group:set.name,size:set.members.length}))):people.map(person=>({person,group:'',size:0})),[people,group,nameOf]);
 const pager=usePagedList(ordered,resetKey,25);
 const cell=(person:Person,column:Column)=>{
  if(column==='department')return departmentsOf(person).join(', ')||<em>{unassigned}</em>;
  if(column==='position')return person.position||'—';
  if(column==='team')return person.team||'—';
  if(column==='manager')return person.manager?nameOf(person.manager):'—';
  if(column==='access'){const level=accessLevel(person.access);return <span className="people-access"><b className={'lv-'+level}>{ACCESS_LABEL[level]}</b><small>{accessSummary(person.access)}</small></span>;}
  if(column==='role')return roleName(person.access);
  if(column==='projects')return person.projects.length?<span className="people-chips">{person.projects.map(id=><i key={id} title={projectName(id)}>{id}</i>)}</span>:'—';
  if(column==='kind')return person.kind||'Internal';
  if(column==='employment')return person.employmentType||'—';
  const status=personStatus(person);return <span className={'people-status '+(/^active$/i.test(status)?'on':/inactive|profile needed/i.test(status)?'off':'idle')}>{status}</span>;
 };
 if(!people.length)return <p className="people-empty">{t('No one matches these filters.')}</p>;
 return <div className="people-table-wrap" aria-busy={pager.busy||undefined}>
  <table className="people-table"><thead><tr><th scope="col">{t('Name')}</th>{columns.map(column=><th scope="col" key={column}>{t(COLUMNS.find(([key])=>key===column)![1])}</th>)}<th scope="col"><span className="sr-only">{t('Actions')}</span></th></tr></thead>
   <tbody>{pager.visible.map((row,index)=>{const {person}=row,heading=row.group&&(index===0||pager.visible[index-1].group!==row.group),key=(person.email||person.teamId||index)+':'+row.group;
    return [heading&&<tr className="people-group" key={'g:'+row.group}><th colSpan={columns.length+2} scope="colgroup">{row.group}<span>{row.size}</span></th></tr>,
     <tr key={key}>
      <th scope="row"><button type="button" className="people-name" onClick={()=>onOpen(person,'profile')}><PersonAvatar person={person}/><span><strong>{shownName(person)}{person.email===me&&<i>You</i>}</strong><small>{person.nickname&&<span>“{person.nickname}” · </span>}<span>{person.email||'Email needed in the directory'}</span></small></span></button></th>
      {columns.map(column=><td key={column} data-label={COLUMNS.find(([key])=>key===column)![1]}>{cell(person,column)}</td>)}
      <td className="people-actions">{person.email&&<DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="people-icon" aria-label={'Actions for '+shownName(person)}><MoreHorizontal size={18}/></button></DropdownMenuTrigger><DropdownMenuContent align="end">
       <DropdownMenuItem onSelect={()=>onOpen(person,'profile')}>{t('View profile')}</DropdownMenuItem>
       {can.org&&<DropdownMenuItem onSelect={()=>onOpen(person,'organization')}>{t('Edit organization')}</DropdownMenuItem>}
       {can.access&&<><DropdownMenuItem onSelect={()=>onOpen(person,'permissions')}>{t('Edit access')}</DropdownMenuItem><DropdownMenuItem onSelect={()=>onPreview(person)}>{t('Preview access')}</DropdownMenuItem></>}
       {can.access&&person.access?.granted&&person.access.role!=='owner'&&person.email!==me&&<><DropdownMenuSeparator/><DropdownMenuItem variant="destructive" onSelect={()=>onRemove(person)}>{t('Remove sign-in')}</DropdownMenuItem></>}
      </DropdownMenuContent></DropdownMenu>}</td>
     </tr>];})}</tbody></table>
  <ListPager pager={pager} label="people"/>
 </div>;
}

/** AI members: a sub-category of the team, in the same departments. Settings open in AI Office. */
function AiMembers({agents,nameOf}:{agents:import('@/lib/workforce/roster').AiMember[];nameOf:(email:string)=>string}){
 return <section className="people-ai" aria-label="AI members"><header><h3>AI members<small>{agents.length}</small></h3><p>Each AI member works for one department and has a person who supervises it. They never get page access or approval authority.</p></header>
  <ul>{agents.map(agent=><li key={agent.id}><a href={'/ai-workforce?agent='+agent.id}><AgentCharacter profile={agent.id} size={32}/><span><strong>{agent.name}</strong><small>{agent.role}</small></span><span><small>Department</small>{agent.departmentLabel}</span><span><small>Supervisor</small>{agent.owner?nameOf(agent.owner):'Not set'}</span><span className={'people-ai-status is-'+agent.status}>{agent.status==='active'?'Active':agent.status==='paused'?'Paused':'Setup incomplete'}</span></a></li>)}</ul></section>;
}
