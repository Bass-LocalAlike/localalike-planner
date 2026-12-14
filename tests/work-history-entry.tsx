import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import WorkGroups from '../app/workforce/work-groups';
import type {Assignment,ProfileId} from '../lib/workforce/model';
import '../app/design-system.css';
import '../app/workforce/ai-workbench.css';
import '../app/workforce/ai-office.css';
const now=Date.now(),stamp=(offset:number)=>new Date(now-offset).toISOString();
const task=(id:string,at?:string)=>({id,title:id,raw:'',assignment:{version:1,profile:'social',state:'approved',events:at?[{at,actor:'fixture@example.test',action:'complete',text:'Synthetic completion'}]:[],...(at?{lifecycle:{state:'completed',reason:'Synthetic done',at}}:{})} as Assignment});
const tasks=[{...task('Retained video archive'),assignment:{...task('Retained video archive').assignment,profile:'video' as ProfileId}},task('Yesterday',stamp(86400000)),task('Today',stamp(60000)),task('Undated'),{...task('Approval only'),assignment:{...task('Approval only').assignment,events:[{at:stamp(30000),actor:'fixture@example.test',action:'approve',text:'Synthetic approval'}]}}];
function App(){const [action,setAction]=useState('');return <main style={{maxWidth:1000,margin:'auto',padding:20}}><h1>Work & history</h1><output aria-label="Selected action">{action}</output><WorkGroups tasks={tasks} canEdit={!location.search.includes('readonly')} canControl={false} locked={false} onSave={async()=>false} onOpen={(_p,id)=>setAction('open:'+id)} onAssign={(profile:ProfileId,id?:string)=>setAction('assign:'+profile+':'+id)}/></main>}
createRoot(document.getElementById('root')!).render(<App/>);
