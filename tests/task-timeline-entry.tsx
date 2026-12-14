import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {WorkRecordDialog} from '../app/work/record-dialog';
import type {WorkItem} from '../lib/work/model';
import RecordEditor from '../app/studio/record-editor';
import type {StudioData} from '../app/studio/use-studio';
import '../app/design-system.css';
import {startSaveQueue} from '../lib/save-queue';
startSaveQueue('example@example.com');
function Fixture(){
 const [data,setData]=useState<StudioData|null>(null),[outerDrags,setOuterDrags]=useState(0);
 const refresh=async()=>{const next=await (await fetch('/api/studio')).json() as StudioData;if(location.search.includes('guest')){next.sharedView=true;next.permissions={Tracker:{view:true,edit:false},Project:{view:true,edit:false}};}setData(next);};
 useEffect(()=>{void Promise.resolve().then(refresh);const saved=()=>void refresh();window.addEventListener('la-save-complete',saved);return()=>window.removeEventListener('la-save-complete',saved);},[]);
 if(!data)return null;
 if(location.search.includes('hubtask'))return <WorkRecordDialog item={{key:'marketing:Tracker:T001',title:'Example task',source:{system:'Marketing',table:'Tracker',id:'T001'}} as unknown as WorkItem} onClose={()=>{}}/>;
 if(location.search.includes('hub'))return <div onDragStart={()=>setOuterDrags(n=>n+1)} onDrop={()=>setOuterDrags(n=>n+1)}><output aria-label="Calendar drag events">{outerDrags}</output><WorkRecordDialog item={{key:'marketing:Project:PRJ001',title:'Example',source:{system:'Marketing',table:'Project',id:'PRJ001'}} as unknown as WorkItem} onClose={()=>{}}/></div>;
 const source=location.search.includes('content')?'Planner':location.search.includes('taskonly')||location.search.includes('standalone')?'Tracker':'Project';
 return <RecordEditor target={{source,record:data.tables[source]!.rows[0],tab:'Tasks'}} data={data} onClose={()=>{}} onSaved={refresh} onOpen={()=>{}} recommendTasks={false}/>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
