'use client';
import {useMemo,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {ChevronLeft,ChevronRight} from '@/components/ui/chevron';
import {entries,iso,onDate,validDate,type Dataset,type Entry} from '@/lib/studio/model';
import {calendarDays} from '@/lib/studio/calendar-layout';
import {todayInBangkok} from '@/lib/studio/actions';
import {passesFilters,type Selections} from '@/lib/studio/filters';
import type {SharedView} from '@/lib/sharing/presentation';
import {normalizeSharedView,type SharedViewSettings} from '@/lib/sharing/view-settings.mjs';
import type {StudioData} from '@/app/studio/use-studio';
import type {EditTarget} from '@/app/studio/record-editor';
import StudioCalendar from '@/app/studio/studio-calendar';
import KpiRecords from '@/app/studio/kpi-records';
import type {KpiRecord} from '@/lib/kpi/model';
import RecordCard from '@/app/studio/studio-record-card';
import FilterPanel from '@/app/studio/filter-panel';
import WorkspaceHeader from '@/app/studio/workspace-header';
import {defaultPreferences} from '@/app/studio/view-preferences';
import {studioProjection} from './studio-projection';
import {RecordPresentation} from './record-presentation';
import '@/app/studio/studio-ux.css';
import '@/app/studio/compact-calendar.css';
import '@/app/studio/popup-workspace.css';
type Props={view?:SharedView;dataset?:Dataset;initial?:SharedViewSettings;title?:string;loadFile?:Parameters<typeof RecordPresentation>[0]['loadFile'];onPin?:Parameters<typeof RecordPresentation>[0]['onPin'];extra?:React.ReactNode};
export default function SharedStudioView({view,dataset,initial,title='Shared workspace',loadFile,onPin,extra}:Props){
 const defaults=normalizeSharedView(initial||view?.viewSettings),projected=useMemo(()=>dataset||studioProjection(view!),[dataset,view]);
 // Edit/drag permissions are deliberately absent even for signed-in employees on a guest URL.
 const data:StudioData=useMemo(()=>({...projected,sharedView:true,permissions:{Planner:{view:true,edit:false},Tracker:{view:true,edit:false},Project:{view:true,edit:false},Exhibition:{view:true,edit:false}}}),[projected]);
 const all=useMemo(()=>entries(data),[data]),available=Array.from(new Set(all.map(e=>e.category)));
 const [mode,setMode]=useState<SharedViewSettings['mode']>(all.some(e=>e.start)?defaults.mode:'List'),[date,setDate]=useState(validDate(defaults.date)?defaults.date:todayInBangkok()),[query,setQuery]=useState(defaults.query),[types,setTypes]=useState(defaults.types.length?defaults.types:available),[filters,setFilters]=useState<Selections>(defaults.filters),[range,setRange]=useState(defaults.dateMode),[start,setStart]=useState(defaults.start),[end,setEnd]=useState(defaults.end),[target,setTarget]=useState<EditTarget|null>(()=>defaults.tab==='Details'&&all.length===1?{source:all[0].source,record:all[0].record}:null);
 const anchor=new Date(date+'T12:00:00'),days=calendarDays(anchor,mode==='Week');
 const shown=all.filter(e=>(!defaults.project||e.source!=='Project'||e.record.id===defaults.project)&&types.includes(e.category)&&passesFilters(data,e,Object.fromEntries(Object.entries(filters).filter(([key])=>{const field=key.slice(key.indexOf(':')+1);return data.tables[e.source]?.schema.headers.includes(field);})),defaults.assignment,defaults.assigners)&&(!query||[e.title,e.record.id,...e.record.values].join(' ').toLowerCase().includes(query.toLowerCase()))&&(mode!=='List'?!!e.start&&e.start<=days.at(-1)!&&e.end>=days[0]:range==='Range'?!!e.start&&(!validDate(start)||e.end>=start)&&(!validDate(end)||e.start<=end):range==='Month'?e.start.slice(0,7)===date.slice(0,7):range==='Unscheduled'?!e.start:true));
 shown.sort((a,b)=>defaults.sort==='title'?a.title.localeCompare(b.title):defaults.sort==='status'?a.status.localeCompare(b.status):(a.start||'9999').localeCompare(b.start||'9999'));
 const open=(next:EditTarget)=>setTarget(next),shift=(amount:number)=>{const d=new Date(date+'T12:00:00');if(mode==='Week')d.setDate(d.getDate()+amount*7);else d.setMonth(d.getMonth()+amount);setDate(iso(d));};
 const selected=target?.record&&view?.items.find(i=>i.recordId===target.record!.id&&((target.source==='Planner'&&i.type==='marketing.Planner')||(target.source==='Tracker'&&i.type==='marketing.Tracker')||(target.source==='Project'&&i.type.startsWith('marketing.Project'))));
 const kpiRecords=useMemo(()=>view?.items.filter(i=>i.type==='marketing.KPI Records').map(i=>({id:i.recordId,projectId:'',values:i.values,measurementType:'Numeric',completionProgress:null,numericProgress:null,verified:/^verified$/i.test(i.values['Verification Status']||''),relatedKpiIds:[],version:'',editableFields:[]} as KpiRecord))||[],[view]);
 const other=view?.items.filter(i=>!['marketing.Planner','marketing.Tracker','marketing.KPI Records'].includes(i.type)&&!i.type.startsWith('marketing.Project'))||[];
 return <section className="studio-page studio-dense-page shared-studio-workspace"><WorkspaceHeader title={title} scope="Only explicitly shared records and information" metrics={[]} onMetric={()=>{}} navigation={<><Button variant="outline" aria-label="Previous period" onClick={()=>shift(-1)}><ChevronLeft/></Button><input type="date" aria-label="Shared calendar date" value={date} onChange={e=>{if(validDate(e.target.value))setDate(e.target.value);}}/><Button variant="outline" aria-label="Next period" onClick={()=>shift(1)}><ChevronRight/></Button><Button variant="outline" onClick={()=>setDate(todayInBangkok())}>Today</Button></>} toolbar={<><select aria-label="Workspace view" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}>{['Month','Week','Timeline','List'].map(v=><option key={v}>{v}</option>)}</select><input aria-label="Search shared records" placeholder="Search records…" value={query} onChange={e=>setQuery(e.target.value)}/></>} filters={<><FilterPanel focused data={data} all={all} categories={available} types={types as Entry['category'][]} onToggle={type=>setTypes(v=>v.includes(type)?v.filter(t=>t!==type):[...v,type])} selected={filters} onChange={(key,values)=>setFilters(v=>({...v,[key]:values}))} assignment={null} onAssignment={()=>{}} assigners={null} onAssigners={()=>{}} onClear={()=>{setFilters({});setTypes(available);setQuery('');}}/><label>Date range<select aria-label="Shared date range" value={range} onChange={e=>setRange(e.target.value)}>{['All records','Entire project','Month','Range','Unscheduled'].map(v=><option key={v}>{v}</option>)}</select></label>{range==='Range'&&<><input aria-label="Shared from date" type="date" value={start} onChange={e=>setStart(e.target.value)}/><input aria-label="Shared to date" type="date" value={end} onChange={e=>setEnd(e.target.value)}/></>}</>}/>
 {extra}{all.length>0&&(mode==='List'?<div className="studio-list">{shown.map(entry=><RecordCard key={entry.key} data={data} entry={entry} onOpen={open} onComplete={()=>{}}/>)}{!shown.length&&<p>No matching shared records.</p>}</div>:<><StudioCalendar mode={mode} data={data} preferences={defaultPreferences} days={days} month={date.slice(0,7)} entries={shown} sortedOn={day=>shown.filter(e=>onDate(e,day))} expanded={[]} onExpand={()=>{}} onOpen={open} onComplete={()=>{}} onDrag={()=>{}} onDrop={()=>{}}/>{all.some(e=>!e.start)&&<Button variant="ghost" onClick={()=>{setMode('List');setRange('All records');}}>View shared records without dates</Button>}</>)}
 {kpiRecords.length>0&&<KpiRecords shareActive={false} providedRecords={kpiRecords} initialFilters={{type:defaults.kpiFilters.type||'All',verification:defaults.kpiFilters.verification||'All',query:defaults.kpiFilters.query||''}} projectId="" endpoint="/shared-projected-kpi" kpis={[]} permission={{role:'viewer',view:true,report:false,create:false,edit:false,admin:false,history:false}} post={async()=>{throw Error('Shared records are read-only.');}} onChanged={()=>{}}/>}
 {other.length>0&&<RecordPresentation view={{...view!,items:other}} loadFile={loadFile} onPin={onPin}/>}
 {target&&<Dialog open onOpenChange={open=>{if(!open)setTarget(null);}}><DialogContent className="studio-popup-ui studio-record-editor"><DialogHeader><DialogTitle>Shared record</DialogTitle></DialogHeader>{selected?<RecordPresentation view={{...view!,items:[selected]}} loadFile={loadFile} onPin={onPin}/>:target.record&&<dl className="shared-record-fields">{data.tables[target.source]?.schema.headers.map((name,i)=><div key={name}><dt>{name}</dt><dd>{target.record!.values[i]||'—'}</dd></div>)}</dl>}</DialogContent></Dialog>}
 </section>;
}
