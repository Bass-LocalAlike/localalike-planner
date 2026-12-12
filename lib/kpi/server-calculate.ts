import {budgetWorkspace,allocationId} from './budget';
import {callStudio} from '@/lib/studio/server';
import {calculateWorkspace,completedStatus,recordAchievement,recordTargets} from './calculate';
import type {Kpi,KpiRecord,BudgetAllocation} from './model';
export async function calculateSavedResponse<T extends Record<string,any>>(body:T,email:string,projectId:string,budgetAccess=true){
 const safeBody={...body};if(!budgetAccess){delete safeBody.budgetAllocations;delete safeBody.budgetHistory;}
 const rows=body.records as KpiRecord[]|undefined;
 const recordResponse=rows?body:await callStudio({action:'kpi.records.list',actorEmail:email,projectId},1) as {records:KpiRecord[];budgetAllocations?:BudgetAllocation[];budgetHistory?:Array<{at:string;by:string;notes:string}>};
 const records=(rows||recordResponse.records) as KpiRecord[];
 const budgetAllocations=budgetAccess?(recordResponse.budgetAllocations||[]) as BudgetAllocation[]:[];
 const definitions=(!body.kpi&&!body.record?body.kpis as Kpi[]|undefined:undefined)||(await callStudio({action:'kpi.getProject',actorEmail:email,projectId,includeInactive:budgetAccess},1) as {kpis:Kpi[]}).kpis;
 const budget=budgetWorkspace(definitions,records,budgetAllocations);
 const kpis=calculateWorkspace(definitions,records).map(k=>{const g=budget.allocations.find(g=>g.projectId===k.projectId&&g.id===allocationId(k));const safe={...k};if(budgetAccess)safe.budgetAllocations=budgetAllocations;if(!budgetAccess){delete safe.budget;delete safe.budgetAllocations;}return {...safe,...(!budgetAccess?{definition:Object.fromEntries(['KPI Name','KPI Category','Metric Unit','Platform','Owner','Deadline'].map(h=>[h,k.definition[h]])),editableFields:[]}:{}),...(g&&budgetAccess?{budget:{id:g.id,name:g.name,planned:g.planned,spent:g.spent,committed:g.committed,shared:g.kpiIds.length>1}}:{})};});
 const adapt=(r:KpiRecord)=>({...r,targets:recordTargets(r,kpis),numericProgress:recordAchievement(r,kpis.find(k=>r.relatedKpiIds.includes(k.id))),completionProgress:r.measurementType==='Numeric'?null:r.values.Status?completedStatus(r.values.Status)?1:0:null});
 return {...safeBody,...(budgetAccess?{budgetAllocations,budgetHistory:recordResponse.budgetHistory||[]}:{}),kpis,...(body.kpi?{kpi:kpis.find(k=>k.id===body.kpi.id)}:{}),...(body.record?{record:adapt(body.record)}:{}),...(rows?{records:records.map(adapt)}:{})};
}
