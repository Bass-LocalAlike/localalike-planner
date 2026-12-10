import React,{useState,useRef} from 'react';
import RecordEditor from '../app/studio/record-editor';
import type {StudioData} from '../app/studio/use-studio';
import ProjectTeam from '../app/studio/project-team';
import type {ProjectSectionSave} from '../lib/studio/project-section-save';
function TeamFixture(){const save=useRef<ProjectSectionSave|null>(null);const [dirty,setDirty]=useState(false);return <div className="studio-popup-ui studio-parent-workspace" style={{height:'90vh',display:'flex',flexDirection:'column'}}><ProjectTeam projectId="PROJECT-TEST" kind="Projects" saveRef={save} onDirtyChange={setDirty}/><button disabled={!dirty} onClick={()=>void save.current?.save()}>Save synthetic team</button></div>;}
function DesignFixture(){const headers=['Project ID','Project Name','Project Type','Owner','Start Date','End Date','Booking Deadline','Status','KPI / Target','Actual Result','Budget (THB)','Drive Folder / Brief','Platforms','Remarks'];const values=['PROJECT-TEST','Synthetic project','Marketing Project','Alex','2026-12-01','2026-12-31','','Active','Existing target narrative','Existing result narrative','100000','https://example.test/folder','Facebook','Original remarks'];const record={id:'PROJECT-TEST',row:1,values};const data={syncedAt:'',completedStatuses:['completed'],tables:{Project:{sheet:'Project',schema:{headers,fields:headers.map((name,i)=>({name,column:i+1,editable:true,type:name.includes('Date')||name==='Booking Deadline'?'date':undefined}))},rows:[record]}},permissions:{Project:{view:true,edit:true}}} as StudioData;return <RecordEditor target={{source:'Project',record}} data={data} onClose={()=>{}} onSaved={async()=>{}} onOpen={()=>{}}/>;}

import {useTaskNotices} from '../app/notifications/task-notifications';
function NoticeProbe(){const inbox=useTaskNotices('issuer@example.test',true,false);return <main><h1>Review notice probe</h1>{inbox.notices.map(n=><article key={n.id} data-read={n.read?'yes':'no'}><h2>{n.title}</h2><button disabled={!inbox.syncAvailable} onClick={()=>void inbox.update(n,'read')}>Read review notice</button></article>)}{inbox.error&&<p>{inbox.error}</p>}</main>;}
import {createRoot} from 'react-dom/client';
import SharedStudioView from '../app/sharing/shared-studio-view';
import type {SharedView} from '../lib/sharing/presentation';
import SharedProject from '../app/shared/[token]/shared-project';
import {useShareView} from '../app/sharing/view-context';
function ProjectPopupCapture(){useShareView({mode:'List',date:'2026-12-18',dateMode:'Range',start:'2026-12-01',end:'2026-12-31',project:'PROJECT-TEST',popup:{type:'marketing.Project',id:'PROJECT-TEST'},tab:'KPIs',kpiTab:'Records',types:['Projects'],query:'',filters:{},kpiFilters:{kpi:'KPI-POPUP',type:'Video',query:'popup'}},window.fixtureReferences||[{type:'marketing.KPI Track',id:'KPI-POPUP'},{type:'marketing.KPI Records',id:'KPC-POPUP'}],true,30);return <ShareButton records={[window.fixtureReference]}/>;}
function CapturedShare(){useShareView({mode:'List',date:'2026-12-18',dateMode:'Range',start:'2026-12-01',end:'2026-12-31',query:'journeys',types:['Content'],filters:{'Content:Platform':['Instagram']}});return new URLSearchParams(location.search).has('project-popup')?<ProjectPopupCapture/>:<ShareButton records={window.fixtureReferences||[window.fixtureReference]}/>;}
import ShareButton from '../app/sharing/share-button';
import GuestClient from '../app/share/guest-client';
import '../app/design-system.css';
declare global {interface Window {fixtureProjectView?:SharedView;fixtureReferences?:Array<{type:string;id:string}>;fixtureReference:{type:string;id:string}}}
const internal=location.pathname==='/internal';
createRoot(document.getElementById('root')!).render(location.pathname==='/team-design-fixture'?<TeamFixture/>:location.pathname==='/project-design-fixture'?<DesignFixture/>:location.pathname==='/project-popup-fixture'?<SharedStudioView view={window.fixtureProjectView!}/>:location.pathname==='/legacy-fixture'?<SharedProject token="synthetic"/>:location.pathname==='/inbox-fixture'?<NoticeProbe/>:internal?<main style={{maxWidth:1000,margin:'60px auto',padding:24,fontFamily:'system-ui'}}><span style={{fontSize:12,color:'var(--muted-foreground)'}}>ISOLATED SECURITY TEST · SYNTHETIC RECORDS</span><h1 style={{fontSize:30,margin:'12px 0'}}>Community-led journeys</h1><p style={{color:'var(--muted-foreground)'}}>A saved record in the Local Alike workspace.</p><CapturedShare/></main>:<GuestClient/>);
