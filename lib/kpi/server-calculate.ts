import {callStudio} from '@/lib/studio/server';
import {calculateWorkspace,completedStatus,recordAchievement} from './calculate';
import type {Kpi,KpiRecord} from './model';
export async function calculateSavedResponse<T extends Record<string,any>>(body:T,email:string,projectId:string){
 const rows=body.records as KpiRecord[]|undefined;
 const records=rows||(await callStudio({action:'kpi.records.list',actorEmail:email,projectId},1) as {records:KpiRecord[]}).records;
 const definitions=body.kpis as Kpi[]|undefined||(body.kpi?[body.kpi] as Kpi[]:(await callStudio({action:'kpi.getProject',actorEmail:email,projectId},1) as {kpis:Kpi[]}).kpis);
 const kpis=calculateWorkspace(definitions,records);
 const adapt=(r:KpiRecord)=>({...r,targets:r.targets?.filter(t=>typeof t.target==='number'&&Number.isFinite(t.target)),numericProgress:recordAchievement(r,kpis.find(k=>r.relatedKpiIds.includes(k.id))),completionProgress:r.measurementType==='Numeric'?null:r.values.Status?completedStatus(r.values.Status)?1:0:null});
 return {...body,kpis,...(body.kpi?{kpi:kpis.find(k=>k.id===body.kpi.id)}:{}),...(body.record?{record:adapt(body.record)}:{}),...(rows?{records:records.map(adapt)}:{})};
}
