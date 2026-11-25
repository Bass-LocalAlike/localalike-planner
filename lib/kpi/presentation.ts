import {recordAchievement,recordExcluded} from './calculate';
import {isBudgetKpi,type Kpi,type KpiData,type KpiRecord} from './model';
export type KpiMutationResult=Record<string,unknown>&{record?:KpiRecord|null;kpi?:Kpi;kpis?:Kpi[];records?:KpiRecord[];recalculationWarning?:string};
export function applyKpiResult(data:KpiData|null,result:KpiMutationResult){
 const changed=[...(result.kpis||[]),...(result.kpi?[result.kpi]:[])];
 if(!data||!changed.length)return data;
 const byId=new Map(changed.map(k=>[k.id,k]));return {...data,kpis:[...data.kpis.map(k=>byId.get(k.id)||k),...changed.filter(k=>!data.kpis.some(old=>old.id===k.id))]};
}
export const calculationChoices=[{value:'Numeric Latest',label:'Latest total',help:'Use the actual, target and baseline from the latest dated approved record. Repeated follower snapshots are not added together.'},{value:'Numeric Sum',label:'Sum individual results',help:'Sum unique planned record targets and baselines, with approved reported actuals. Planned records with a target remain part of the goal before a result is reported.'},{value:'Completion Count',label:'Count completed records',help:'Each unique planned activity is one goal. Only approved completed activities contribute results.'},{value:'Per Record Target',label:'Count records reaching their target',help:'The goal count comes from unique planned clip records. Each clip must meet its own Record Target; extra views on one clip cannot compensate for another.'},{value:'Numeric Average',label:'Average individual results',help:'Average the latest eligible results.'}] as const;
export const budgetLimit=isBudgetKpi;
export function calculationHelp(k:Kpi){const choice=calculationChoices.find(c=>c.value===k.recordRule?.aggregation);const base=k.baselineValue;return (choice?.help||'Legacy reporting rule; review before changing.')+(k.mode!=='Per Clip'&&base!==null&&base!==undefined&&Number(base)>0?' Progress measures growth from the starting value toward the target.':'');}
export function reconciliationIssues(k:Kpi){const out:string[]=[];const v=k.definition['Current Value'];if(v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))&&(k.currentValue===null||Number(v)!==k.currentValue))out.push(`Sheet value ${Number(v).toLocaleString()} differs from saved-record result ${k.currentValue===null?'not reported':k.currentValue.toLocaleString()}.`);if(k.reportingMethod==='Manual')out.push('Legacy manual reporting needs reconciliation before switching to records.');return out;}
export function reportCategory(k?:Kpi){if(!k)return 'Other';const unit=String(k.definition['Metric Unit']).toLowerCase();if(/followers|page likes/.test(unit))return 'Audience / Reach';if(unit==='thb')return 'Financial';if(unit==='clips'||k.mode==='Per Clip')return 'Video';if(unit==='posts')return 'Static Post';return ({Leads:'Lead / Conversion',Sales:'Financial',Events:'Event / Activity',Impact:'Feedback / Impact'} as Record<string,string>)[String(k.definition['KPI Category'])]||'Other';}
export function reportLabel(metric:unknown){return /^followers?$/i.test(String(metric))?'Follower count':String(metric||'Result');}
export function localReportDate(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function readableKpiError(error:unknown){const m=error instanceof Error?error.message:String(error||'');if(/data validation|violates.*validation/i.test(m))return 'A field does not match the sheet’s allowed choices. Your original request has been kept so it can be retried safely.';if(/D1_ERROR|Network connection lost/i.test(m))return 'The connection was interrupted. Retry the same request; your entered values have been kept.';return m||'The result was not confirmed. Retry the same request.';}

export function recordNumericProgress(record:KpiRecord,kpis:Kpi[]){return recordAchievement(record,kpis.find(k=>record.relatedKpiIds.includes(k.id)));}

export function perClipTargetLabel(k:Kpi){return `Each clip has its own target · Combined target ${k.targetValue==null?'not set':k.targetValue.toLocaleString()} ${String(k.definition['Metric Unit']||'')}`;}

export function recordNeedsReview(r:KpiRecord){return !recordExcluded(r)&&!!(r.metaSync?.discrepancy||!r.verified&&r.values['Metric Value']!==''&&r.values['Metric Value']!=null);}
