import {permissionsForKpi,type Kpi,type KpiData,type KpiRecord,type KpiHistory} from '../../lib/kpi/model';
import type {SharedView} from '@/lib/sharing/presentation';
/** Only server-confirmed relationships between explicitly granted records enter a project tab. */
export function projectKpiProjection(view:SharedView,projectId:string){
 const items=view.items.filter(i=>i.relatedRecords?.some(r=>r.type.startsWith('marketing.Project')&&r.id===projectId));
 const numeric=(value:string|undefined)=>value!==undefined&&value.trim()!==''&&Number.isFinite(Number(value))?Number(value):null;
 const kpis:Kpi[]=items.filter(i=>i.type==='marketing.KPI Track').map(i=>({id:i.recordId,projectId,definition:i.values,currentValue:numeric(i.values['Calculated Current Value']),currentValueUnit:i.values['Metric Unit']||'',progress:numeric(i.values['Calculated Progress (%)'])===null?null:Number(i.values['Calculated Progress (%)'])/100,progressPercent:numeric(i.values['Calculated Progress (%)']),status:numeric(i.values['Calculated Progress (%)'])===null?'Not reported':Number(i.values['Calculated Progress (%)'])>=100?'Achieved':'In Progress',lastUpdated:null,mode:'Total',reportedClips:0,qualifyingClips:0,requiredClips:null,compliancePercent:null,editableFields:[]}));
 const records:KpiRecord[]=items.filter(i=>i.type==='marketing.KPI Records').map(i=>({id:i.recordId,projectId,values:i.values,measurementType:'Numeric',completionProgress:null,numericProgress:null,verified:/^verified$/i.test(i.values['Verification Status']||''),relatedKpiIds:(i.relatedRecords||[]).filter(r=>r.type==='marketing.KPI Track').map(r=>r.id),version:'',editableFields:[]}));
 const updates=items.filter(i=>i.type==='marketing.KPI Updates');
 const history:KpiHistory|undefined=updates.length?{history:updates.map(i=>({...i.values,'Update ID':i.recordId})),total:updates.length}:undefined;
 const data:KpiData={kpis,permissions:permissionsForKpi(),apiVersion:'kpi-4.shared'};
 return {data,records,history,available:!!items.length};
}
