import {startSaveQueue} from '../lib/save-queue';
import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import KpiRecords from '../app/studio/kpi-records';
import KpiBudget from '../app/studio/kpi-budget';
import KpiPanel from '../app/studio/kpi-panel';
import '../app/studio/popup-workspace.css';
import KpiForm from '../app/studio/kpi-form';
import type {Kpi,KpiData} from '../lib/kpi/model';
import {permissionsForKpi} from '../lib/kpi/model';
import '../app/design-system.css';
import '../app/studio/kpi.css';
function App(){const [tab,setTab]=useState('Budget'),[kpis,setKpis]=useState<Kpi[]>((window as unknown as {fixture:KpiData}).fixture.kpis),[editing,setEditing]=useState<Kpi>();const permission=permissionsForKpi({role:'admin'});const post=async(payload:Record<string,unknown>)=>{const r=await fetch('/api/kpi?project=PRJ001',{method:'POST',body:JSON.stringify(payload)});const b=await r.json() as Record<string,unknown>;if(!r.ok)throw Error(String(b.error));const fresh=await fetch('/api/kpi?project=PRJ001').then(r=>r.json()) as KpiData;setKpis(fresh.kpis);return b;};return <main className="kpi-workspace" style={{maxWidth:1100,margin:'24px auto',padding:24}}><h1>Example project</h1><nav className="kpi-main-tabs"><button onClick={()=>setTab('Budget')}>Budget</button><button onClick={()=>setTab('Records')}>Records</button></nav>{editing?<KpiForm kpis={kpis} kpi={editing} projectId="PRJ001" permissions={permission} categories={[]} post={post} onSaved={()=>setEditing(undefined)} storageKey="budget-test-definition" onBusy={()=>{}}/>:tab==='Budget'?<KpiBudget kpis={kpis} endpoint="/api/kpi?project=PRJ001" onRecords={()=>setTab('Records')} onEdit={setEditing}/>:<KpiRecords projectId="PRJ001" endpoint="/api/kpi?project=PRJ001" kpis={kpis} permission={permission} post={post} onChanged={()=>{}}/>}</main>;}
startSaveQueue('inline-kpi-test@example.invalid');
createRoot(document.getElementById('root')!).render(location.search.includes('recordpopup')?<div className="studio-popup-ui studio-parent-workspace" style={{height:'100dvh',maxHeight:'100dvh'}}><header style={{padding:16}}>Example project</header><div className="studio-parent-kpis"><KpiPanel projectId="PRJ001" embedded/></div><footer style={{height:64,padding:16,flexShrink:0}}>Project actions</footer></div>:location.search.includes('panel')?<KpiPanel projectId="PRJ001" embedded/>:<App/>);
