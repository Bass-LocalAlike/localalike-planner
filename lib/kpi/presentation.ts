import {isBudgetKpi,type Kpi,type KpiData,type KpiRecord} from './model';
export type KpiMutationResult=Record<string,unknown>&{record?:KpiRecord|null;kpi?:Kpi;kpis?:Kpi[];records?:KpiRecord[];recalculationWarning?:string};
export function applyKpiResult(data:KpiData|null,result:KpiMutationResult){
 const changed=[...(result.kpis||[]),...(result.kpi?[result.kpi]:[])];
 if(!data||!changed.length)return data;
 const byId=new Map(changed.map(k=>[k.id,k]));return {...data,kpis:[...data.kpis.map(k=>byId.get(k.id)||k),...changed.filter(k=>!data.kpis.some(old=>old.id===k.id))]};
}
export const calculationChoices=[{value:'Numeric Latest',label:'Latest total',help:'Use the latest dated total. Suitable for followers, balances and cumulative reports.'},{value:'Numeric Sum',label:'Sum individual results',help:'Add unique individual results, such as expenses or contributions. Do not mix cumulative totals with individual entries.'},{value:'Completion Count',label:'Count completed records',help:'Count unique approved completed activities or published posts.'},{value:'Per Record Target',label:'Count records reaching their target',help:'Each record must meet its applicable threshold. Extra views on one clip cannot compensate for another.'},{value:'Numeric Average',label:'Average individual results',help:'Average the latest eligible results.'}] as const;
export const budgetLimit=isBudgetKpi;
export function calculationHelp(k:Kpi){const choice=calculationChoices.find(c=>c.value===k.recordRule?.aggregation);const base=k.definition['Baseline Value'];return (choice?.help||'Legacy reporting rule; review before changing.')+(k.mode!=='Per Clip'&&base!==''&&base!==null&&base!==undefined&&Number(base)>0?' Progress measures growth from the starting value toward the target.':'');}
export function reconciliationIssues(k:Kpi){const out:string[]=[];const v=k.definition['Current Value'];if(v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))&&(k.currentValue===null||Number(v)!==k.currentValue))out.push(`Sheet value ${Number(v).toLocaleString()} differs from saved-record result ${k.currentValue===null?'not reported':k.currentValue.toLocaleString()}.`);if(k.reportingMethod==='Manual')out.push('Legacy manual reporting needs reconciliation before switching to records.');return out;}
export function reportCategory(k?:Kpi){if(!k)return 'Other';const unit=String(k.definition['Metric Unit']).toLowerCase();if(/followers|page likes/.test(unit))return 'Audience / Reach';if(unit==='thb')return 'Financial';if(unit==='clips'||k.mode==='Per Clip')return 'Video';if(unit==='posts')return 'Static Post';return ({Leads:'Lead / Conversion',Sales:'Financial',Events:'Event / Activity',Impact:'Feedback / Impact'} as Record<string,string>)[String(k.definition['KPI Category'])]||'Other';}
export function reportLabel(metric:unknown){return /^followers?$/i.test(String(metric))?'Follower count':String(metric||'Result');}
export function localReportDate(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function readableKpiError(error:unknown){const m=error instanceof Error?error.message:String(error||'');if(/data validation|violates.*validation/i.test(m))return 'A field does not match the sheet’s allowed choices. Your original request has been kept so it can be retried safely.';if(/D1_ERROR|Network connection lost/i.test(m))return 'The connection was interrupted. Retry the same request; your entered values have been kept.';return m||'The result was not confirmed. Retry the same request.';}

export function recordNumericProgress(record:KpiRecord,kpis:Kpi[]){
 const raw=record.values['Metric Value'];if(raw===''||raw===null||raw===undefined)return null;
 const k=record.relatedKpiIds.length===1?kpis.find(k=>k.id===record.relatedKpiIds[0]):undefined;
 if(!k||k.recordRule?.aggregation!=='Numeric Latest')return record.numericProgress;
 const base=Number(k.definition['Baseline Value'])||0,target=record.targets?.[0]?.target??Number(k.definition['Target Value']),actual=Number(raw);
 if(k.definition.Direction==='Decrease')return base>target?Math.max(0,(base-actual)/(base-target)):record.numericProgress;
 return target>base?Math.max(0,(actual-base)/(target-base)):record.numericProgress;
}
