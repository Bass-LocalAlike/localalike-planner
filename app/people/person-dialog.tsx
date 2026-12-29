'use client';
import {useEffect,useMemo,useState} from 'react';
import ManageAccess from '@/app/studio/manage-access';
import {Eye,RotateCcw,Search,X} from 'lucide-react';
import {ChevronDown} from '@/components/ui/chevron';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {PERMISSION_GROUPS,ROLE_LABELS,ROLE_PERMISSIONS,ROLE_PRESETS,type PageKey,type PagePermission,type RolePreset} from '@/lib/page-permissions';
import {ACCOUNT_STATUSES,blocksAccess,accessChanges,accessNotes,chain,departmentNames,draftOf,effective,EMPLOYMENT_TYPES,isHeadRole,LEVEL_LABEL,overridden,PERSON_KINDS,personStatus,reportingLoop,roleName,shownName,type AccessDraft,type Change,type OrgUnit,type Person} from '@/lib/people/model';
import {PersonAvatar} from './person-avatar';
import {useWords} from './words';

export type DialogData={people:Person[];units:OrgUnit[];projects:{id:string;name:string;active?:boolean;department?:string}[];me:string;can:{access:boolean;org:boolean;admin:boolean}};
type Tab='profile'|'organization'|'permissions'|'projects'|'history';
type Entry={id:number;at:string;actor:string;kind:string;summary:string};
const LEVELS:PagePermission[]=['none','read','edit'];
const ORG_KEYS=['department','otherDepartments','team','position','manager','employmentType','kind','employeeId','status'] as const;
type Org=Record<(typeof ORG_KEYS)[number],string>;
const ORG_LABEL:Record<keyof Org,string>={department:'Department',otherDepartments:'Also in',team:'Team',position:'Position',manager:'Reporting manager',employmentType:'Employment type',kind:'Internal or external',employeeId:'Employee ID',status:'Account status'};
const splitList=(value:string)=>value.split(',').map(item=>item.trim()).filter(Boolean);
const when=(iso:string)=>new Date(iso).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'});

/** One popup for one person: who they are, where they sit, and what they can open. */
export default function PersonDialog({person,data,initialTab,onClose,onSaved,onPreview}:{person:Person|null;data:DialogData;initialTab?:Tab;onClose:()=>void;onSaved:(next:{people:Person[];units?:OrgUnit[]})=>void;onPreview:(person:Person)=>void}){
 const t=useWords(),{can,me}=data,creating=!person;
 const [name,setName]=useState(''),[email,setEmail]=useState('');
 const owner=person?.access?.role==='owner',self=person?.email===me;
 const lockedAccess=owner||self||(person?.access?.role==='admin'&&!can.admin);
 const tabs=useMemo(()=>(['profile','organization','permissions','projects','history'] as Tab[]).filter(tab=>creating?tab==='permissions'||tab==='projects':(tab!=='permissions'&&tab!=='projects')||can.access),[creating,can.access]);
 const [tab,setTab]=useState<Tab>(initialTab&&tabs.includes(initialTab)?initialTab:tabs[0]);
 const start=useMemo(()=>draftOf(person?.access),[person]);
 const [draft,setDraft]=useState<AccessDraft>(()=>creating?{...start,enabled:true}:start);
 const orgStart=useMemo(()=>({department:person?.department||'',otherDepartments:(person?.otherDepartments||[]).join(', '),team:person?.team||'',position:person?.position||'',manager:person?.manager||'',employmentType:person?.employmentType||'',kind:person?.kind||'',employeeId:person?.employeeId||'',status:person?.status||''}) as Org,[person]);
 const [org,setOrg]=useState<Org>(orgStart);
 // Owner and HR can correct the details a person normally sets in My profile.
 const profStart=useMemo(()=>({displayName:person?.displayName||'',nickname:person?.nickname||'',phone:person?.phone||'',workContact:person?.workContact||'',intro:person?.intro||'',skills:(person?.skills||[]).join(', ')}),[person]);
 const [prof,setProf]=useState(profStart);
 const PROF_LABEL={displayName:'Display name',nickname:'Nickname',phone:'Contact number',workContact:'Work contact',intro:'Short introduction',skills:'Skills and expertise'} as const;
 const profKeys=Object.keys(PROF_LABEL) as (keyof typeof PROF_LABEL)[];
 const [query,setQuery]=useState(''),[closed,setClosed]=useState<Set<string>>(()=>new Set(PERMISSION_GROUPS.filter(group=>!group.pages.some(([key])=>start.permissions[key]!=='none')).map(group=>group.label))),[review,setReview]=useState(false),[leaving,setLeaving]=useState(false),[saving,setSaving]=useState(false);
 const [entries,setEntries]=useState<Entry[]|null>(null),[direct,setDirect]=useState('');
 const projectName=(id:string)=>{const found=data.projects.find(project=>project.id===id);return found?found.id+' — '+found.name:id;};
 const [accessProject,setAccessProject]=useState('');
 const directProjects=person?.access?.directProjects||[];
 // Active projects, grouped by their lead department. A project already granted stays listed even if it has ended, so it can be removed.
 const projectGroups=useMemo(()=>{const chosen=new Set(draft.projectIds||[]),groups=new Map<string,DialogData['projects']>();for(const project of data.projects){if(project.active===false&&!chosen.has(project.id))continue;const key=project.department||'No department set';if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(project);}return [...groups.entries()].sort((a,b)=>(a[0]==='No department set'?1:0)-(b[0]==='No department set'?1:0)||a[0].localeCompare(b[0]));},[data.projects,draft.projectIds]);
 const accessDiff:Change[]=useMemo(()=>lockedAccess||!can.access?[]:accessChanges(creating?{...start,enabled:false}:start,draft,projectName),[draft,start,lockedAccess,can.access,creating]);// eslint-disable-line react-hooks/exhaustive-deps
 const nameOf=(address:string)=>{const found=data.people.find(item=>item.email===address);return found?shownName(found):address;};
 const orgDiff:Change[]=can.org&&!creating?ORG_KEYS.filter(key=>org[key]!==orgStart[key]).map(key=>({label:ORG_LABEL[key],before:(key==='manager'?orgStart.manager&&nameOf(orgStart.manager):orgStart[key])||'Not set',after:(key==='manager'?org.manager&&nameOf(org.manager):org[key])||'Not set'})):[];
 const profDiff:Change[]=can.org&&!creating?profKeys.filter(key=>prof[key]!==profStart[key]).map(key=>({label:PROF_LABEL[key],before:profStart[key]||'Not set',after:prof[key]||'Not set'})):[];
 const dirty=accessDiff.length>0||orgDiff.length>0||profDiff.length>0;
 const notes=accessNotes(draft,directProjects),eff=effective(draft);
 const departments=useMemo(()=>departmentNames(data.units,data.people),[data]);
 const also=splitList(org.otherDepartments);
 const toggleAlso=(name:string,on:boolean)=>setOrg(current=>({...current,otherDepartments:(on?[...splitList(current.otherDepartments),name]:splitList(current.otherDepartments).filter(item=>item!==name)).join(', ')}));
 const teams=useMemo(()=>{const parent=data.units.find(unit=>unit.kind==='department'&&unit.name===org.department);const list=data.units.filter(unit=>unit.kind==='team'&&!unit.archived&&unit.parent===parent?.id).map(unit=>unit.name);if(org.team&&!list.includes(org.team))list.push(org.team);return list;},[data,org.department,org.team]);
 const managerOf=useMemo(()=>Object.fromEntries(data.people.map(item=>[item.email,item.manager])),[data.people]);
 const loop=!!person&&!!org.manager&&reportingLoop(managerOf,person.email,org.manager);
 useEffect(()=>{if(tab!=='history'||!person||entries)return;let live=true;void fetch('/api/people/insight?view=history&email='+encodeURIComponent(person.email),{cache:'no-store'}).then(async response=>{const body=await response.json() as {entries?:Entry[]};if(live)setEntries(response.ok?body.entries||[]:[]);}).catch(()=>{if(live)setEntries([]);});return()=>{live=false;};},[tab,person,entries]);
 useEffect(()=>{if(!dirty)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty]);

 const close=()=>{if(dirty&&!saving)setLeaving(true);else onClose();};
 const setLevel=(key:PageKey,level:PagePermission)=>setDraft(current=>({...current,permissions:{...current.permissions,[key]:level}}));
 const chooseRole=(role:RolePreset)=>setDraft(current=>({...current,role,permissions:{...ROLE_PERMISSIONS[role]}}));
 const changed=new Set(overridden(draft.role,draft.permissions));
 const target=creating?email.trim().toLowerCase():person!.email||(person!.teamId?'team:'+person!.teamId:'');// a directory-only person is kept under their directory ID
 const validNew=!creating||(/^\S+@\S+\.\S+$/.test(target)&&!data.people.some(item=>item.email===target));
 const scopeBroken=draft.enabled&&draft.projectIds!==null&&(!draft.projectIds.length||draft.permissions['marketing.projects']==='none');

 async function save(){
  if(saving)return;setSaving(true);
  try{
   let next:{people:Person[];units?:OrgUnit[]}|null=null;
   if(accessDiff.length){
    const response=await fetch('/api/roles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:target,name:creating?name.trim()||target:person!.name,role:draft.role,permissions:draft.permissions,enabled:draft.enabled,projectIds:draft.projectIds})});
    const body=await response.json() as {error?:string};if(!response.ok)throw Error(body.error||'Could not save access.');
   }
   if(orgDiff.length){
    const fields=Object.fromEntries(ORG_KEYS.filter(key=>org[key]!==orgStart[key]).map(key=>[key,key==='otherDepartments'?splitList(org[key]):org[key]]));
    const response=await fetch('/api/people',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'organization',email:target,fields})});
    const body=await response.json() as {error?:string;people?:Person[];units?:OrgUnit[]};if(!response.ok)throw Error(body.error||'Could not save the organization details.');
    next={people:body.people||[],units:body.units};
   }
   if(profDiff.length){
    const fields=Object.fromEntries(profKeys.filter(key=>prof[key]!==profStart[key]).map(key=>[key,key==='skills'?splitList(prof[key]):prof[key]]));
    const response=await fetch('/api/people',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'profile',email:target,fields})});
    const body=await response.json() as {error?:string;people?:Person[];units?:OrgUnit[]};if(!response.ok)throw Error(body.error||'Could not save the profile details.');
    next={people:body.people||[],units:body.units};
   }
   if(!next){const response=await fetch('/api/people',{cache:'no-store'}),body=await response.json() as {people?:Person[];units?:OrgUnit[]};if(response.ok)next={people:body.people||[],units:body.units};}
   if(next)onSaved(next);
   toast.success(creating?'Member added':'Changes saved',{description:target});onClose();
  }catch(error){toast.error(error instanceof Error?error.message:'Could not save.');setReview(false);}finally{setSaving(false);}
 }
 async function restricted(id:string,remove:boolean){
  if(!person||saving||!id)return;setSaving(true);
  try{const response=await fetch('/api/roles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:'custom',email:person.email,directProject:id,removeDirect:remove})}),body=await response.json() as {error?:string};if(!response.ok)throw Error(body.error||'Could not update project editing.');
   const fresh=await fetch('/api/people',{cache:'no-store'}),list=await fresh.json() as {people?:Person[]};if(fresh.ok)onSaved({people:list.people||[]});
   toast.success(remove?'Project editing removed':'Project editing granted',{description:id});setDirect('');
  }catch(error){toast.error(error instanceof Error?error.message:'Could not update project editing.');}finally{setSaving(false);}
 }

 const field=(key:keyof Org,control:React.ReactNode)=><label className="people-field" key={key}><span>{t(ORG_LABEL[key])}</span>{control}</label>;
 const readOnly=(value:string)=><output className="people-value">{value||'—'}</output>;
 const needle=query.trim().toLowerCase();
 return <Dialog open onOpenChange={open=>{if(!open)close();}}><DialogContent showCloseButton={false} className="people-dialog" aria-describedby="people-dialog-sub" onEscapeKeyDown={event=>{if(dirty){event.preventDefault();setLeaving(true);}}} onPointerDownOutside={event=>{if(dirty){event.preventDefault();setLeaving(true);}}}>
  <header className="people-dialog-head">
   {person&&<PersonAvatar person={person} size={40}/>}
   <div><DialogTitle>{creating?t('Add member'):t('Edit access')+' — '+shownName(person!)}</DialogTitle><DialogDescription id="people-dialog-sub">{creating?'Name, work email and what they can open.':person!.email+' · '+roleName(person!.access)}</DialogDescription></div>
   <button type="button" className="people-icon" aria-label={t('Close')} onClick={close}><X size={18}/></button>
  </header>
  {!review&&<nav className="module-source-tabs people-dialog-tabs" aria-label="Sections">{tabs.map(item=><button key={item} type="button" className={tab===item?'active':''} aria-pressed={tab===item} onClick={()=>setTab(item)}>{t(item==='history'?'History':item[0].toUpperCase()+item.slice(1))}</button>)}</nav>}
  <div className="people-dialog-body">
   {review?<section className="people-review" aria-label="Changes to save"><h3>{t('Review changes')}</h3><p>{target}</p>
     <table><thead><tr><th scope="col">Setting</th><th scope="col">{t('Before')}</th><th scope="col">{t('After')}</th></tr></thead><tbody>{[...profDiff,...orgDiff,...accessDiff].map((change,index)=><tr key={index} className={change.more?'more':''}><th scope="row">{change.label}</th><td>{change.before}</td><td>{change.after}{change.more&&<em> · wider access</em>}</td></tr>)}</tbody></table>
     {orgDiff.length>0&&<p className="people-note">Organization changes do not change what this person can open, and do not remove any project.</p>}
    </section>
   :tab==='profile'&&person?<section className="people-profile-view">
     <div className="people-profile-top"><PersonAvatar person={person} size={72}/><div><strong>{shownName(person)}</strong>{person.nickname&&<span>“{person.nickname}”</span>}<small>{[person.position,person.department].filter(Boolean).join(' · ')||'No position set'}</small></div></div>
     <dl className="people-facts">
      <div><dt>{t('Official work email')}</dt><dd>{person.email}</dd></div>
      <div><dt>Directory name</dt><dd>{person.name}</dd></div>
      <div><dt>{t('Contact number')}</dt><dd>{person.phone||'—'}</dd></div>
      <div><dt>{t('Work contact')}</dt><dd>{person.workContact||'—'}</dd></div>
      <div><dt>{t('Status')}</dt><dd>{personStatus(person)}</dd></div>
      <div><dt>{t('Reporting manager')}</dt><dd>{person.manager?nameOf(person.manager):'—'}</dd></div>
      <div className="wide"><dt>{t('Short introduction')}</dt><dd>{person.intro||'—'}</dd></div>
      <div className="wide"><dt>{t('Skills and expertise')}</dt><dd>{person.skills.length?<span className="people-chips">{person.skills.map(skill=><i key={skill}>{skill}</i>)}</span>:'—'}</dd></div>
     </dl>
     {can.org?<div className="people-form people-profile-edit"><p className="people-note wide">As owner or HR you can correct these. The person can still change them in My profile; the photo is theirs to set.</p>{profKeys.map(key=><label key={key} className={'people-field'+(key==='intro'||key==='skills'?' wide':'')}><span>{t(PROF_LABEL[key])}</span>{key==='intro'?<textarea value={prof[key]} maxLength={600} rows={3} onChange={event=>setProf(current=>({...current,[key]:event.target.value}))}/>:<Input value={prof[key]} maxLength={key==='workContact'?160:80} placeholder={key==='skills'?'Comma separated':undefined} onChange={event=>setProf(current=>({...current,[key]:event.target.value}))}/>}</label>)}</div>
     :<p className="people-note">Name, photo and contact details are set by the person in My profile.</p>}
    </section>
   :tab==='organization'&&person?<section className="people-form">
     {!can.org&&<p className="people-note">Only people who manage the employee directory can change these.</p>}
     {field('department',can.org?<select value={org.department} onChange={event=>setOrg(current=>({...current,department:event.target.value,team:'',otherDepartments:splitList(current.otherDepartments).filter(item=>item!==event.target.value).join(', ')}))}><option value="">Not set</option>{departments.map(item=><option key={item}>{item}</option>)}</select>:readOnly(org.department))}
     <fieldset className="people-field people-also"><legend>{t('Also in')}</legend>{can.org?<div className="people-also-list">{departments.filter(item=>item!==org.department).map(item=><label key={item}><input type="checkbox" checked={also.includes(item)} onChange={event=>toggleAlso(item,event.target.checked)}/>{item}</label>)}</div>:readOnly(org.otherDepartments)}<small>Other departments this person works in. Their tasks there show on that department’s Work hub.</small></fieldset>
     {field('team',can.org?<select value={org.team} onChange={event=>setOrg(current=>({...current,team:event.target.value}))} disabled={!teams.length}><option value="">{teams.length?'Not set':'No teams in this department'}</option>{teams.map(item=><option key={item}>{item}</option>)}</select>:readOnly(org.team))}
     {field('position',can.org?<Input value={org.position} maxLength={80} onChange={event=>setOrg(current=>({...current,position:event.target.value}))}/>:readOnly(org.position))}
     {field('manager',can.org?<select value={org.manager} aria-invalid={loop} onChange={event=>setOrg(current=>({...current,manager:event.target.value}))}><option value="">{t('No manager')}</option>{data.people.filter(item=>item.email&&item.email!==person.email).map(item=><option key={item.email} value={item.email}>{shownName(item)}</option>)}</select>:readOnly(org.manager&&nameOf(org.manager)))}
     {loop&&<p className="people-error" role="alert">{nameOf(org.manager)} already reports to {shownName(person)}{chain(managerOf,org.manager).length>1?' through '+chain(managerOf,org.manager).slice(0,-1).map(nameOf).join(', '):''}. Choose someone else.</p>}
     {field('employmentType',can.org?<select value={org.employmentType} onChange={event=>setOrg(current=>({...current,employmentType:event.target.value}))}><option value="">Not set</option>{EMPLOYMENT_TYPES.map(item=><option key={item}>{item}</option>)}</select>:readOnly(org.employmentType))}
     {field('kind',can.org?<select value={org.kind} onChange={event=>setOrg(current=>({...current,kind:event.target.value}))}><option value="">Not set</option>{PERSON_KINDS.map(item=><option key={item}>{item}</option>)}</select>:readOnly(org.kind))}
     {field('employeeId',can.org?<Input value={org.employeeId} maxLength={80} onChange={event=>setOrg(current=>({...current,employeeId:event.target.value}))}/>:readOnly(org.employeeId))}
     {field('status',can.org?<select value={org.status} onChange={event=>setOrg(current=>({...current,status:event.target.value}))}><option value="">Follow the team directory ({person.teamStatus||'Active'})</option>{ACCOUNT_STATUSES.map(item=><option key={item}>{item}</option>)}</select>:readOnly(personStatus(person)))}{blocksAccess(org.status)&&<p className="people-error wide" role="status">{org.status} people cannot sign in or open any page. Their records and history stay.</p>}
     <p className="people-note wide">These describe where someone sits and never change page access or projects, except Account status: Inactive or Resigned removes all site access.</p>
    </section>
   :tab==='permissions'?<section className="people-perms">
     {creating&&<div className="people-form"><label className="people-field"><span>{t('Name')}</span><Input value={name} onChange={event=>setName(event.target.value)} placeholder="Full name"/></label><label className="people-field"><span>{t('Official work email')}</span><Input type="email" value={email} aria-invalid={!!email&&!validNew} onChange={event=>setEmail(event.target.value)} placeholder="name@company.com"/></label>{email&&data.people.some(item=>item.email===target)&&<p className="people-error wide" role="alert">This person is already in the directory. Close this and edit them there.</p>}</div>}
     {lockedAccess?<p className="people-note">{owner?'The main Admin account always has every page. This cannot be changed.':self?'You cannot change your own access. Ask another administrator.':'Only an Admin can change an Admin.'}</p>:<>
      <div className="people-form">
       <label className="people-check wide"><input type="checkbox" checked={draft.enabled} onChange={event=>setDraft(current=>({...current,enabled:event.target.checked}))}/> {t('Allow sign-in')}</label>
       <label className="people-field"><span>{t('Company role')}</span><select value={draft.role} disabled={!draft.enabled||draft.projectIds!==null} onChange={event=>chooseRole(event.target.value as RolePreset)}>{ROLE_PRESETS.filter(role=>can.admin||(role!=='admin'&&(!isHeadRole(role)||role===start.role))).map(role=><option key={role} value={role}>{ROLE_LABELS[role]}</option>)}</select></label>
       <div className="people-field"><span>{t('Access preset')}</span><output className="people-value">{changed.size?changed.size+' page'+(changed.size===1?'':'s')+' changed from '+ROLE_LABELS[draft.role]:'Exactly '+ROLE_LABELS[draft.role]}{changed.size>0&&<button type="button" className="people-link" onClick={()=>chooseRole(draft.role)}><RotateCcw size={13}/>{t('Reset to role')}</button>}</output></div>
      </div>
      {notes.map(note=><p className="people-note warn" key={note}>{note}</p>)}
      {draft.enabled&&draft.projectIds===null&&<>
       <div className="people-perm-tools"><h3>{t('Page permissions')} <small>levels come from the role unless marked {t('Changed')}</small></h3><label className="people-search"><Search size={15} aria-hidden/><input type="search" data-plain value={query} placeholder={t('Search permissions…')} aria-label={t('Search permissions…')} onChange={event=>setQuery(event.target.value)}/></label></div>
       {PERMISSION_GROUPS.map(group=>{const pages=group.pages.filter(([key,label])=>!needle||label.toLowerCase().includes(needle)||key.includes(needle)||group.label.toLowerCase().includes(needle));if(!pages.length)return null;const open=!!needle||!closed.has(group.label),on=group.pages.filter(([key])=>eff[key]!=='none').length;
        return <section className="people-perm-group" key={group.label}><button type="button" className="people-perm-toggle" aria-expanded={open} onClick={()=>setClosed(current=>{const next=new Set(current);if(next.has(group.label))next.delete(group.label);else next.add(group.label);return next;})}><ChevronDown size={15} aria-hidden/><strong>{group.label}</strong><span>{on} of {group.pages.length}</span></button>
         {open&&<div role="group" aria-label={group.label}>{pages.map(([key,label])=><div className="people-perm-row" key={key}><span>{label}{changed.has(key)&&<small className="changed">{t('Changed')} · role gives {LEVEL_LABEL[ROLE_PERMISSIONS[draft.role][key]]}</small>}</span><div className="people-levels" role="radiogroup" aria-label={label}>{LEVELS.map(level=><label key={level} className={draft.permissions[key]===level?'on '+level:level}><input type="radio" name={'perm-'+key} checked={draft.permissions[key]===level} onChange={()=>setLevel(key,level)}/><span>{t(LEVEL_LABEL[level])}</span></label>)}</div></div>)}</div>}
        </section>;})}
      </>}
      {draft.enabled&&draft.projectIds!==null&&<p className="people-note">Page permissions are replaced by the project scope on the Projects tab.</p>}
     </>}
    </section>
   :tab==='projects'?<section className="people-projects">
     {lockedAccess?<p className="people-note">{owner?'The main Admin account works on every project.':'Project access for this person cannot be changed here.'}</p>:<>
      <h3>{t('Project-specific access')}</h3>
      <label className="people-check"><input type="checkbox" checked={draft.projectIds!==null} disabled={!draft.enabled||directProjects.length>0&&draft.projectIds===null} onChange={event=>setDraft(current=>({...current,projectIds:event.target.checked?[]:null}))}/> {t('Selected projects only')}</label>
      {draft.projectIds!==null&&<><p className="people-note">Only Projects &amp; Campaigns and the chosen projects are available, with their KPIs. No publishing, connections, access management or new projects.</p>
       <label className="people-field"><span>Project permission</span><select value={draft.permissions['marketing.projects']} onChange={event=>setLevel('marketing.projects',event.target.value as PagePermission)}>{LEVELS.map(level=><option key={level} value={level}>{LEVEL_LABEL[level]}</option>)}</select></label>
       <div className="people-project-groups">{projectGroups.map(([department,list])=><fieldset key={department} className="people-project-group"><legend>{department}<small>{list.length}</small></legend><div className="people-project-list">{list.map(project=><label key={project.id} className="people-check"><input type="checkbox" checked={draft.projectIds!.includes(project.id)} disabled={directProjects.includes(project.id)} onChange={event=>setDraft(current=>({...current,projectIds:event.target.checked?[...current.projectIds!,project.id]:current.projectIds!.filter(id=>id!==project.id)}))}/> <span>{project.name}<small>{project.id}{project.active===false?' · not active':''}</small></span></label>)}</div></fieldset>)}{!projectGroups.length&&<p className="people-note">No active projects.</p>}</div>
       {scopeBroken&&<p className="people-error" role="alert">Choose at least one project and a permission above No access.</p>}</>}
      {!creating&&<><h3>Restricted project editing</h3>{accessProject&&<ManageAccess key={accessProject} project={accessProject} onClose={()=>setAccessProject('')}/>}<p className="people-note">Choose a project and open Manage access to assign a role or customize publishing permissions. Grant editing saves basic editing access immediately.</p>
       {directProjects.length?<ul className="people-direct">{directProjects.map(id=><li key={id}><span>{projectName(id)}<small>Project access</small></span><Button type="button" variant="outline" size="sm" disabled={dirty||saving} onClick={()=>setAccessProject(id)}>Manage access</Button><Button variant="outline" size="sm" disabled={saving} onClick={()=>void restricted(id,true)}>Remove</Button></li>)}</ul>:<p className="people-empty">No restricted project editing.</p>}
       <div className="people-direct-add"><select aria-label="Project to grant restricted editing" value={direct} onChange={event=>setDirect(event.target.value)}><option value="">Choose a project</option>{data.projects.filter(project=>project.active!==false&&!directProjects.includes(project.id)&&!person!.access?.projectIds?.includes(project.id)).map(project=><option key={project.id} value={project.id}>{project.id} — {project.name}</option>)}</select><Button type="button" variant="outline" size="sm" disabled={!direct||saving||dirty} onClick={()=>setAccessProject(direct)}>Manage access</Button><Button variant="outline" size="sm" disabled={!direct||saving||dirty} onClick={()=>void restricted(direct,false)}>Grant editing</Button></div>
       {dirty&&<p className="people-note">Save or discard your other changes before granting project editing.</p>}
       {person!.access?.projectOwners.length?<p className="people-note">Project owner of {person!.access.projectOwners.map(projectName).join(', ')}. Ownership is set from the project itself.</p>:null}</>}
     </>}
    </section>
   :<section className="people-history">{entries===null?<p className="people-empty">Loading history…</p>:entries.length?<ol>{entries.map(entry=><li key={entry.id}><time dateTime={entry.at}>{when(entry.at)}</time><span>{entry.summary}</span><small>{entry.kind} · {nameOf(entry.actor)}</small></li>)}</ol>:<p className="people-empty">No recorded changes yet. Changes made from this workspace are listed here.</p>}</section>}
  </div>
  <footer className="people-dialog-foot">
   {leaving?<><span className="people-foot-msg" role="alert">{t('You have unsaved changes.')}</span><Button variant="outline" onClick={()=>setLeaving(false)}>{t('Keep editing')}</Button><Button variant="destructive" onClick={onClose}>{t('Discard changes')}</Button></>
   :review?<><span className="people-foot-msg">{orgDiff.length+accessDiff.length} change{orgDiff.length+accessDiff.length===1?'':'s'}</span><Button variant="outline" disabled={saving} onClick={()=>setReview(false)}>{t('Back to editing')}</Button><Button disabled={saving} onClick={()=>void save()}>{saving?t('Saving…'):t('Confirm and save')}</Button></>
   :<>{person&&can.access&&<Button variant="ghost" className="people-foot-left" onClick={()=>onPreview(person)}><Eye/>{t('Preview access')}</Button>}<span className="people-foot-msg">{dirty?(orgDiff.length+accessDiff.length)+' unsaved':''}</span><Button variant="outline" onClick={close}>{dirty?t('Cancel'):t('Close')}</Button>{(can.access||can.org)&&<Button disabled={!dirty||loop||!validNew||scopeBroken} onClick={()=>setReview(true)}>{t('Save changes')}</Button>}</>}
  </footer>
 </DialogContent></Dialog>;
}
