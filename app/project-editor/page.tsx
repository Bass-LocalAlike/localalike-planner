'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {signOut} from 'next-auth/react';
import {Button} from '@/components/ui/button';
import ProjectSetup from '@/app/projects/project-setup';
import ProjectTeam from '@/app/studio/project-team';
import type {ProjectSectionSave} from '@/lib/studio/project-section-save';
import type {editorRecords} from '@/lib/projects/editor-policy';
import './workspace.css';

type Rows=ReturnType<typeof editorRecords>;
const tabs=['Project','Team','Content','Tasks','Timeline','Partners','Documents'] as const;
type Tab=typeof tabs[number];
const panels={Timeline:'timeline',Partners:'links',Documents:'documents'} as const;
const noop=()=>{};
export default function Editor(){
 const [grants,setGrants]=useState<string[]>([]),[staff,setStaff]=useState(false);
 const [project,setProject]=useState(''),[rows,setRows]=useState<Rows>([]),[tab,setTab]=useState<Tab>('Project');
 const [dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const section=useRef<ProjectSectionSave>(null);
 const url='/api/project-editor?project='+encodeURIComponent(project);
 const load=useCallback(async()=>{
  const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('This project is unavailable for your account.');
  const data=await r.json() as {records:Rows};setRows(data.records);return data.records as Rows;
 },[url]);
 useEffect(()=>{
  const id=new URLSearchParams(location.search).get('project');
  if(id)setProject(id);
  void fetch('/api/me',{cache:'no-store'}).then(async r=>{
   if(!r.ok)throw Error();
   const me=await r.json() as import('@/lib/workspace-access').WorkspaceAccess;
   setGrants(me.editorProjects||[]);
   setStaff(Object.values(me.permissions||{}).some(p=>p==='read'||p==='edit'));
   if(!id){if(me.editorProjects?.length)setProject(me.editorProjects[0]);else setMessage('No editable projects assigned.');}
  }).catch(()=>{if(!id)setMessage('Sign in to open a project.');});
 },[]);
 useEffect(()=>{if(project)void load().catch(e=>setMessage(e.message));},[project,load]);
 const props={projectId:project,kind:'Projects',saveRef:section,onDirtyChange:setDirty};
 async function save(row?:Rows[number],form?:HTMLFormElement){
  setBusy(true);setMessage('');
  try{
   if(row&&form){
    const fields=row.fields.filter(f=>f.editable),data=new FormData(form);
    const changes=Object.fromEntries(fields.filter(f=>data.get(f.name)!==f.value).map(f=>[f.name,data.get(f.name)]));
    if(!Object.keys(changes).length){setMessage('No changes.');return;}
    const expected=Object.fromEntries(fields.map(f=>[f.name,f.value]));
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source:row.source,id:row.id,changes,expected})});
    if(!r.ok)throw Error('Save failed. Refresh and check the current record.');
    const saved=(await load()).find(x=>x.source===row.source&&x.id===row.id);
    if(!saved||Object.entries(changes).some(([k,v])=>!saved.fields.some(f=>f.name===k&&f.value===v)))throw Error('Saved values could not be verified. Refresh before retrying.');
   }else await section.current?.save();
   setDirty(false);setMessage('Changes saved.');
  }catch(e){setMessage(e instanceof Error?e.message:'Check your connection.');}finally{setBusy(false);}
 }
 return <main className="operational-editor"><header><div className="editor-links"><small>Local Alike · Project editor</small>
 {staff&&<a href="/">Planner</a>}
 {grants.length>1&&grants.map((id,i)=><a key={id} href={'/project-editor?project='+encodeURIComponent(id)}>Project {i+1}</a>)}
 <Button variant="ghost" onClick={()=>void signOut({callbackUrl:'/sign-in'})}>Sign out</Button></div>
 <h1>{rows.length?project+' — '+rows[0].title:'Project workspace'}</h1></header>
 <p role="status">{message||(!rows.length?'Opening project…':'')}</p>
 {!!rows.length&&<><nav>{tabs.map(t=><Button variant={t===tab?'default':'outline'} key={t} disabled={busy||dirty} onClick={()=>{setTab(t);setMessage('')}}>{t}</Button>)}</nav>
 {tab==='Team'?<ProjectTeam {...props}/>:tab in panels?<ProjectSetup key={tab} {...props} onSections={noop} mode={panels[tab as keyof typeof panels]}/>:rows.filter(r=>r.source===({Content:'Planner',Tasks:'Tracker',Project:'Project'} as Record<string,string>)[tab]).map(row=>
 <details key={row.source+row.id} open={tab==='Project'}><summary>{row.id} — {row.title}</summary>
 <form onSubmit={e=>{e.preventDefault();void save(row,e.currentTarget)}}><fieldset disabled={busy}>
 {row.fields.map(f=><label key={f.name+f.value}>{f.name}
 {f.options.length?<select name={f.name} disabled={!f.editable} defaultValue={f.value}>{[...new Set([f.value,...f.options])].map(o=><option key={o}>{o}</option>)}</select>:<textarea rows={f.value.length>100?5:1} name={f.name} readOnly={!f.editable} defaultValue={f.value}/>}</label>)}
 <Button type="submit">Save changes</Button></fieldset></form></details>)}
 {(tab==='Team'||tab in panels)&&<Button disabled={!dirty||busy} onClick={()=>void save()}>Save changes</Button>}</>}</main>
}
