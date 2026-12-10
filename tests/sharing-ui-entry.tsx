import React from 'react';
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
createRoot(document.getElementById('root')!).render(location.pathname==='/project-popup-fixture'?<SharedStudioView view={window.fixtureProjectView!}/>:location.pathname==='/legacy-fixture'?<SharedProject token="synthetic"/>:location.pathname==='/inbox-fixture'?<NoticeProbe/>:internal?<main style={{maxWidth:1000,margin:'60px auto',padding:24,fontFamily:'system-ui'}}><span style={{fontSize:12,color:'var(--muted-foreground)'}}>ISOLATED SECURITY TEST · SYNTHETIC RECORDS</span><h1 style={{fontSize:30,margin:'12px 0'}}>Community-led journeys</h1><p style={{color:'var(--muted-foreground)'}}>A saved record in the Local Alike workspace.</p><CapturedShare/></main>:<GuestClient/>);
