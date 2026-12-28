'use client';
import {DateInput} from '@/components/ui/date-input';
import {calendarOccurrences} from '@/lib/studio/date-window';
import {useMemo,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {ChevronLeft,ChevronRight} from '@/components/ui/chevron';
import {entries,iso,onDate,validDate,type Dataset,type Entry} from '@/lib/studio/model';
import {calendarDays} from '@/lib/studio/calendar-layout';
import {recordPresentation} from '@/app/studio/record-status';
import {completed} from '@/lib/studio/actions';
import {todayInBangkok} from '@/lib/studio/actions';
import {passesFilters,type Selections} from '@/lib/studio/filters';
import type {SharedView} from '@/lib/sharing/presentation';
import {normalizeSharedView,type SharedViewSettings} from '@/lib/sharing/view-settings.mjs';
import type {StudioData} from '@/app/studio/use-studio';
import RecordEditor,{type EditTarget} from '@/app/studio/record-editor';
import KpiPanel from '@/app/studio/kpi-panel';
import {projectKpiProjection} from './project-kpi-projection';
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
import '@/app/studio/work-view-layout.css';
type Props={view?:SharedView;dataset?:Dataset;initial?:SharedViewSettings;title?:string;loadFile?:Parameters<typeof RecordPresentation>[0]['loadFile'];onPin?:Parameters<typeof RecordPresentation>[0]['onPin'];extra?:React.ReactNode;legacyShareToken?:string};
export default function SharedStudioView({view,dataset,initial,title='Shared workspace',loadFile,onPin,extra,legacyShareToken}:Props){
 const defaults=normalizeSharedView(initial||view?.viewSettings),projected=useMemo(()=>dataset||studioProjection(view!),[dataset,view]);
 // Edit/drag permissions are deliberately absent even for signed-in employees on a guest URL.
 const data:StudioData=useMemo(()=>({...projected,sharedView:true,permissions:{Planner:{view:true,edit:false},Tracker:{view:true,edit:false},Project:{view:true,edit:false},Exhibition:{view:true,edit:false}}}),[projected]);
 const all=useMemo(()=>entries(data),[data]),available=Array.from(new Set(all.map(e=>e.category)));
 const [mode,setMode]=useState<SharedViewSettings['mode']>(all.some(e=>e.start)?defaults.mode:'List'),[date,setDate]=useState(validDate(defaults.date)?defaults.date:todayInBangkok()),[query,setQuery]=useState(defaults.query),[types,setTypes]=useState(defaults.types.length?defaults.types:available),[filters,setFilters]=useState<Selections>(defaults.filters),[range,setRange]=useState(defaults.dateMode),[start,setStart]=useState(defaults.start),[end,setEnd]=useState(defaults.end),[target,setTarget]=useState<EditTarget|null>(()=>{const parent=all.find(e=>e.source==='Project'&&e.record.id===defaults.popup?.id);return parent?{source:parent.source,record:parent.record,tab:(['Details','Team','Creators','KPIs','Tasks','History'].includes(defaults.tab)?defaults.tab:'Details') as EditTarget['tab']}:defaults.tab==='Details'&&all.length===1?{source:all[0].source,record:all[0].record}:null;});
 const anchor=new Date(date+'T12:00:00'),days=calendarDays(anchor,mode==='Week');
 const shown=(mode==='List'?all:calendarOccurrences(all)).filter(e=>(!defaults.hideCompleted||!completed(data,e.status,e.source))&&(!defaults.project||e.source!=='Project'||e.record.id===defaults.project)&&types.includes(e.category)&&passesFilters(data,e,Object.fromEntries(Object.entries(filters).filter(([key])=>{const field=key.slice(key.indexOf(':')+1);return data.tables[e.source]?.schema.headers.includes(field);})),defaults.assignment,defaults.assigners)&&(!query||[e.title,e.record.id,...e.record.values].join(' ').toLowerCase().includes(query.toLowerCase()))&&(mode!=='List'?!!e.start&&e.start<=days.at(-1)!&&e.end>=days[0]:range==='Range'?!!e.start&&(!validDate(start)||e.end>=start)&&(!validDate(end)||e.start<=end):range==='Month'?e.start.slice(0,7)===date.slice(0,7):range==='Unscheduled'?!e.start:true));
 const statusShown=shown.filter(e=>{if(defaults.statusFilter==='all')return true;const status=recordPresentation(data,e);return defaults.statusFilter==='publish'?status.tone==='publish':['urgent','priority','blocked'].includes(status.tone)||!status.quiet&&e.source==='Planner'&&!!e.end&&e.end<todayInBangkok();});
 statusShown.sort((a,b)=>defaults.sort==='title'?a.title.localeCompare(b.title):defaults.sort==='status'?a.status.localeCompare(b.status):(a.start||'9999').localeCompare(b.start||'9999'));
 const open=(next:EditTarget)=>setTarget(next),shift=(amount:number)=>{const d=new Date(date+'T12:00:00');if(mode==='Week')d.setDate(d.getDate()+amount*7);else d.setMonth(d.getMonth()+amount);setDate(iso(d));};
 const selected=target?.record&&view?.items.find(i=>i.recordId===target.record!.id&&((target.source==='Planner'&&i.type==='marketing.Planner')||(target.source==='Tracker'&&i.type==='marketing.Tracker')||(target.source==='Project'&&i.type.startsWith('marketing.Project'))));
 const kpiRecords=useMemo(()=>view?.items.filter(i=>i.type==='marketing.KPI Records'&&!i.relatedRecords?.some(r=>r.type.startsWith('marketing.Project')&&all.some(e=>e.source==='Project'&&e.record.id===r.id))).map(i=>({id:i.recordId,projectId:'',values:i.values,measurementType:'Numeric',completionProgress:null,numericProgress:null,verified:/^verified$/i.test(i.values['Verification Status']||''),relatedKpiIds:[],version:'',editableFields:[]} as KpiRecord))||[],[view,all]);
 const popupRecord=target?.record&&data.tables[target.source]?.rows.find(r=>r.id===target.record!.id);
 const projectId=target&&['Project','Exhibition'].includes(target.source)?target.record?.id||'':'';
 const projectedKpis=useMemo(()=>view&&projectId?projectKpiProjection(view,projectId):undefined,[view,projectId]);
 const parent=all.find(e=>e.source==='Project'||e.source==='Exhibition');
 const parentId=parent?.record.id||'';
 const parentKpis=useMemo(()=>view&&parentId?projectKpiProjection(view,parentId):undefined,[view,parentId]);
 const other=view?.items.filter(i=>!(i.type.startsWith('marketing.KPI ')&&i.relatedRecords?.some(r=>r.type.startsWith('marketing.Project')&&all.some(e=>e.source==='Project'&&e.record.id===r.id)))&&!['marketing.Planner','marketing.Tracker','marketing.KPI Records'].includes(i.type)&&!i.type.startsWith('marketing.Project'))||[];
 return <section className="studio-page studio-dense-page shared-studio-workspace"><WorkspaceHeader title={title} scope="Only explicitly shared records and information" metrics={[]} onMetric={()=>{}} navigation={<><Button variant="outline" aria-label="Previous period" onClick={()=>shift(-1)}><ChevronLeft/></Button><DateInput type="date" aria-label="Shared calendar date" value={date} onChange={e=>{if(validDate(e.target.value))setDate(e.target.value);}}/><Button variant="outline" aria-label="Next period" onClick={()=>shift(1)}><ChevronRight/></Button><Button variant="outline" onClick={()=>setDate(todayInBangkok())}>Today</Button></>} toolbar={<><select aria-label="Workspace view" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}>{['Month','Week','Timeline','List'].map(v=><option key={v}>{v}</option>)}</select><input aria-label="Search shared records" placeholder="Search records…" value={query} onChange={e=>setQuery(e.target.value)}/></>} filters={<><FilterPanel focused data={data} all={all} categories={available} types={types as Entry['category'][]} onToggle={type=>setTypes(v=>v.includes(type)?v.filter(t=>t!==type):[...v,type])} selected={filters} onChange={(key,values)=>setFilters(v=>({...v,[key]:values}))} assignment={null} onAssignment={()=>{}} assigners={null} onAssigners={()=>{}} onClear={()=>{setFilters({});setTypes(available);setQuery('');}}/><label>Date range<select aria-label="Shared date range" value={range} onChange={e=>setRange(e.target.value)}>{['All records','Entire project','Month','Range','Unscheduled'].map(v=><option key={v}>{v}</option>)}</select></label>{range==='Range'&&<><DateInput aria-label="Shared from date" type="date" value={start} onChange={e=>setStart(e.target.value)}/><DateInput aria-label="Shared to date" type="date" value={end} onChange={e=>setEnd(e.target.value)}/></>}</>}/>
 {extra}{!legacyShareToken&&parent&&parentKpis?.available&&<KpiPanel projectId={parent.record.id} providedData={parentKpis.data} providedRecords={parentKpis.records} providedHistory={parentKpis.history} compact shareActive={false} onOpen={()=>setTarget({source:parent.source,record:parent.record,tab:'KPIs'})}/>} {legacyShareToken&&parent&&<KpiPanel projectId={parent.record.id} shareToken={legacyShareToken} compact onOpen={()=>setTarget({source:parent.source,record:parent.record,tab:'KPIs'})}/>} {all.length>0&&(mode==='List'?<div className="studio-list">{statusShown.map(entry=><RecordCard key={entry.key} data={data} entry={entry} onOpen={open} onComplete={()=>{}}/>)}{!statusShown.length&&<p className="list-empty">No matching shared records.</p>}</div>:<><StudioCalendar mode={mode} data={data} preferences={defaultPreferences} days={days} month={date.slice(0,7)} entries={statusShown} sortedOn={day=>statusShown.filter(e=>onDate(e,day))} expanded={[]} onExpand={()=>{}} onOpen={open} onComplete={()=>{}} onDrag={()=>{}} onDrop={()=>{}}/>{all.some(e=>!e.start)&&<Button variant="ghost" onClick={()=>{setMode('List');setRange('All records');}}>View shared records without dates</Button>}</>)}
 {kpiRecords.length>0&&<KpiRecords shareActive={false} providedRecords={kpiRecords} initialFilters={{type:defaults.kpiFilters.type||'All',verification:defaults.kpiFilters.verification||'All',query:defaults.kpiFilters.query||''}} projectId="" endpoint="/shared-projected-kpi" kpis={[]} permission={{role:'viewer',view:true,report:false,create:false,edit:false,admin:false,history:false}} post={async()=>{throw Error('Shared records are read-only.');}} onChanged={()=>{}}/>}
 {other.length>0&&<RecordPresentation view={{...view!,items:other}} loadFile={loadFile} onPin={onPin}/>}
 {target&&projectId&&popupRecord?<RecordEditor key={target.source+':'+popupRecord.id} target={{...target,record:popupRecord}} data={data} sharedProject={{initialDetailTab:defaults.detailTab,kpi:legacyShareToken?(history,onDirtyChange,budgetRequest)=><KpiPanel budgetRequest={budgetRequest} onDirtyChange={onDirtyChange} embedded shareActive={false} historyOnly={history} projectId={projectId} shareToken={legacyShareToken} initialView={defaults}/>:projectedKpis?.available?(history,_onDirtyChange,budgetRequest)=><KpiPanel budgetRequest={budgetRequest} embedded shareActive={false} historyOnly={history} projectId={projectId} providedData={projectedKpis.data} providedRecords={projectedKpis.records} providedHistory={projectedKpis.history} initialView={defaults}/>:undefined}} onClose={()=>setTarget(null)} onSaved={async()=>{}} onOpen={open}/>:target&&<Dialog open onOpenChange={open=>{if(!open)setTarget(null);}}><DialogContent className="studio-popup-ui studio-record-editor"><DialogHeader><DialogTitle>Shared record</DialogTitle></DialogHeader>{selected?<RecordPresentation view={{...view!,items:[selected]}} loadFile={loadFile} onPin={onPin}/>:target.record&&<dl className="shared-record-fields">{data.tables[target.source]?.schema.headers.map((name,i)=><div key={name}><dt>{name}</dt><dd>{target.record!.values[i]||'—'}</dd></div>)}</dl>}</DialogContent></Dialog>}
 </section>;
}
