'use client';
import type {ReactNode} from 'react';
import KpiBudgetMeter from './kpi-budget-meter';
import {Archive,History,Pencil,RotateCcw,Eye} from 'lucide-react';
import {type Kpi,type KpiPermissions,activeKpi} from '@/lib/kpi/model';
import {budgetLimit,calculationHelp,perClipTargetLabel,reconciliationIssues} from '@/lib/kpi/presentation';
const number=(v:number|null|undefined)=>v==null?'—':v.toLocaleString(undefined,{maximumFractionDigits:1});
export default function KpiOverviewRow({k,permission,onRecords,onEdit,onHistory,onArchive,editor}:{editor?:ReactNode;k:Kpi;permission:KpiPermissions;onRecords:()=>void;onEdit:()=>void;onHistory:()=>void;onArchive:()=>void}){
 const name=String(k.definition['KPI Name']),achieved=k.progress!==null&&k.progress>=1&&!budgetLimit(k),warnings=[...(k.configurationIssues||[]),...reconciliationIssues(k)];
 return <article className={'kpi-overview-row '+(!activeKpi(k)?'kpi-archived':'')}>
 <div className="kpi-row-title"><h3><button type="button" onClick={permission.edit?onEdit:onRecords}>{name}</button></h3><p>{String(k.definition['KPI Category']||'')} · {String(k.definition.Platform||'All platforms')}</p></div>
 <span className={'kpi-state '+(achieved?'success':warnings.length?'attention':'')}>{!activeKpi(k)?'Archived':budgetLimit(k)?'Budget rule unavailable':k.status}</span>
 <div className="kpi-row-result"><strong>{number(k.currentValue)}</strong><span> / {number(k.mode==='Per Clip'?k.requiredClips:k.targetValue)} {k.mode==='Per Clip'?'clips':String(k.definition['Metric Unit']||'')}</span></div>
 <div className="kpi-row-progress"><div className="kpi-meter" role="progressbar" aria-label={name+' achievement'} aria-valuenow={k.progressPercent==null?undefined:Math.max(0,Math.min(100,k.progressPercent))}><i className={achieved?'achieved':''} style={{width:Math.max(0,Math.min(100,k.progressPercent||0))+'%'}}/></div><b>{k.progressPercent==null?'—':Math.round(k.progressPercent)+'%'}</b></div>
 <div className="kpi-row-actions"><button type="button" aria-label={'View records for '+name} title="View records" onClick={onRecords}><Eye/></button>{permission.edit&&<button type="button" aria-label={'Edit KPI '+name} title="Edit KPI" aria-expanded={!!editor} onClick={onEdit}><Pencil/></button>}{permission.history&&<button type="button" aria-label={'History for '+name} title="History" onClick={onHistory}><History/></button>}{permission.admin&&<button type="button" aria-label={(activeKpi(k)?'Archive ':'Restore ')+name} title={activeKpi(k)?'Archive':'Restore'} onClick={onArchive}>{activeKpi(k)?<Archive/>:<RotateCcw/>}</button>}</div>
 {k.budget&&<div className="kpi-row-budget"><KpiBudgetMeter compact source={{id:k.budget.id,projectId:k.projectId,name:k.budget.name}} planned={k.budget.planned} spent={k.budget.spent} committed={k.budget.committed} label={k.budget.shared?`Shared budget · ${k.budget.name}`:'Budget used'}/></div>}
 {!!k.recordCoverage?.pending&&<p className="kpi-row-pending kpi-muted">{k.pendingResult?.value!=null?number(k.pendingResult.value)+' '+String(k.definition['Metric Unit']||'')+' pending approval · ':''}{k.recordCoverage.pending} pending result{k.recordCoverage.pending===1?'':'s'} · {k.currentValue==null?'No approved result yet':'Approved total unchanged'}</p>}<details className="kpi-row-details"><summary className="site-native-chevron">{warnings.length?'Needs attention · ':''}{k.recordCoverage?.reported||0} approved results · {k.lastUpdated?'Updated '+new Date(k.lastUpdated).toLocaleDateString():k.recordCoverage?.pending?'Awaiting approval':'Not reported'}</summary><p>{calculationHelp(k)}</p>{k.mode==='Per Clip'&&<p>{perClipTargetLabel(k)}</p>}{k.baselineValue!=null&&<p>Starting value {number(k.baselineValue)} · {k.recordRule?.goal?'reporting-period goal':'legacy record goal'}</p>}{warnings.map(w=><p className="kpi-configuration-warning" key={w}>{w}</p>)}</details>
 {editor}
 </article>;
}
