import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import StudioCalendar from '../app/studio/studio-calendar';
import {defaultPreferences} from '../app/studio/view-preferences';
import type {Entry} from '../lib/studio/model';
import type {StudioData} from '../app/studio/use-studio';
const day='2026-12-06',days=Array.from({length:7},(_,i)=>'2026-12-'+String(6+i).padStart(2,'0'));
const entries:Entry[]=Array.from({length:14},(_,i)=>({key:'fixture-'+i,source:'Tracker',category:'Tasks',record:{id:'fixture-'+i,row:i+2,values:[]},title:'Synthetic '+(i<7?'day ':'timeline ')+i+' — Community travel campaign with a long business-specific title',status:i%3===0?'Completed':'Not Started',start:day,end:i<7?day:days[6]}));
entries[8].start=days[2];entries[8].end=days[4];
entries[9].start=days[1];entries[9].end=days[3];
entries[12].start='2026-12-01';entries[12].end='2026-12-20';
entries[5].milestones=[{field:'Departure Date',label:'Departure',date:day}];
const data={tables:{Tracker:{sheet:'Tracker',schema:{headers:[],fields:[]},rows:entries.map(e=>e.record)}},permissions:{Tracker:{view:true,edit:false}},currentUser:{email:'fixture@example.test'},completedStatuses:['Completed'],syncedAt:'',assigneeNames:[],sharedView:true} as unknown as StudioData;
function Fixture(){const [selected,setSelected]=useState(''),[mode,setMode]=useState<'Month'|'Week'|'Timeline'>('Month');return <div className="studio-page"><select aria-label="Fixture mode" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}>{['Month','Week','Timeline'].map(x=><option key={x}>{x}</option>)}</select><p role="status">{selected}</p><StudioCalendar mode={mode} data={data} preferences={{...defaultPreferences,density:'Compact'}} days={days} month="2026-12" entries={entries} sortedOn={d=>entries.filter(e=>e.start<=d&&e.end>=d)} expanded={[]} onExpand={()=>{}} onOpen={t=>setSelected(t.record!.id)} onComplete={()=>{throw Error('Read-only completion');}} onDrag={()=>{}} onDrop={()=>{}}/></div>}
createRoot(document.getElementById('root')!).render(<Fixture/>);
