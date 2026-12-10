'use client';
import KpiBudgetMeter from './kpi-budget-meter';
import {Archive,History,Pencil,RotateCcw,MoreHorizontal} from 'lucide-react';
import {type Kpi,type KpiPermissions,activeKpi} from '@/lib/kpi/model';
import {budgetLimit,calculationHelp,perClipTargetLabel,reconciliationIssues} from '@/lib/kpi/presentation';
const number=(v:number|null|undefined)=>v==null?'—':v.toLocaleString(undefined,{maximumFractionDigits:1});
export default function KpiOverviewRow({k,permission,onRecords,onEdit,onHistory,onArchive}:{k:Kpi;permission:KpiPermissions;onRecords:()=>void;onEdit:()=>void;onHistory:()=>void;onArchive:()=>void}){
 const name=String(k.definition['KPI Name']),achieved=k.progress!==null&&k.progress>=1&&!budgetLimit(k),warnings=[...(k.configurationIssues||[]),...reconciliationIssues(k)];
 return <article className={'kpi-overview-row '+(!activeKpi(k)?'kpi-archived':'')}>
 <div className="kpi-row-title"><h3><button type="button" onClick={permission.edit?onEdit:onRecords}>{name}</button></h3><p>{String(k.definition['KPI Category']||'')} · {String(k.definition.Platform||'All platforms')}</p></div>
 <span className={'kpi-state '+(achieved?'success':warnings.length?'attention':'')}>{!activeKpi(k)?'Archived':budgetLimit(k)?'Budget rule unavailable':k.status}</span>
 <div className="kpi-row-result"><strong>{number(k.currentValue)}</strong><span> / {number(k.mode==='Per Clip'?k.requiredClips:k.targetValue)} {k.mode==='Per Clip'?'clips':String(k.definition['Metric Unit']||'')}</span></div>
 <div className="kpi-row-progress"><div className="kpi-meter" role="progressbar" aria-label={name+' achievement'} aria-valuenow={k.progressPercent==null?undefined:Math.max(0,Math.min(100,k.progressPercent))}><i className={achieved?'achieved':''} style={{width:Math.max(0,Math.min(100,k.progressPercent||0))+'%'}}/></div><b>{k.progressPercent==null?'—':Math.round(k.progressPercent)+'%'}</b></div>
 <button className="studio-text-link kpi-view-records" type="button" onClick={onRecords}>View Records</button>
 <details className="kpi-row-menu"><summary aria-label={'Actions for '+name}><MoreHorizontal/></summary><div>{permission.edit&&<button type="button" onClick={onEdit}><Pencil/>Edit KPI</button>}{permission.history&&<button type="button" onClick={onHistory}><History/>History</button>}{permission.admin&&<button type="button" onClick={onArchive}>{activeKpi(k)?<Archive/>:<RotateCcw/>}{activeKpi(k)?'Archive':'Restore'}</button>}</div></details>
 {k.budget&&<div className="kpi-row-budget"><KpiBudgetMeter planned={k.budget.planned} spent={k.budget.spent} label={k.budget.shared?`Shared budget · ${k.budget.name}`:'Budget used'}/></div>}
 <details className="kpi-row-details"><summary className="site-native-chevron">{warnings.length?'Needs attention · ':''}{k.recordCoverage?.reported||0} reported records · {k.lastUpdated?'Updated '+new Date(k.lastUpdated).toLocaleDateString():'Not reported'}</summary><p>{calculationHelp(k)}</p>{k.mode==='Per Clip'&&<p>{perClipTargetLabel(k)}</p>}{k.baselineValue!=null&&<p>Starting value {number(k.baselineValue)} · from records</p>}{warnings.map(w=><p className="kpi-configuration-warning" key={w}>{w}</p>)}</details>
 </article>;
}
