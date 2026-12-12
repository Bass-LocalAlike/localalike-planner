import {allocationId} from './budget';
import type {Kpi,KpiRecord,BudgetAllocation} from './model';
export type BudgetSource={id:string;projectId:string;name?:string};
// Identity-based colors remain stable across filtering, ordering and views.
export function budgetSourceColor(source:BudgetSource){
 let hash=0;for(const char of source.projectId+':'+source.id)hash=(Math.imul(hash,31)+char.charCodeAt(0))>>>0;
 const palette=['#e87919','#0d9488','#8b5cf6','#0891b2','#c026d3','#b58a0d','#6366f1','#43875b'];
 return palette[hash%palette.length];
}
export function recordBudgetSource(kpis:Kpi[],record:KpiRecord,allocations:BudgetAllocation[]=kpis.flatMap(k=>k.budgetAllocations||[])):BudgetSource|undefined{
 const explicit=allocations.find(a=>a.projectId===record.projectId&&a.id===record.values['Budget Allocation ID']);if(explicit)return explicit;
 const linked=kpis.filter(k=>k.projectId===record.projectId&&record.relatedKpiIds.includes(k.id));
 const ids=new Set(linked.map(allocationId)),selected=String(record.values['Budget KPI ID']||'');
 const selectedKpi=kpis.find(k=>k.projectId===record.projectId&&k.id===selected);
 const id=selected?(selectedKpi?allocationId(selectedKpi):selected):ids.size===1?[...ids][0]:undefined;
 const source=kpis.find(k=>k.projectId===record.projectId&&k.id===id&&!k.definition['Budget Source KPI ID']);
 return source&&ids.has(source.id)?{id:source.id,projectId:source.projectId,name:String(source.definition['KPI Name'])}:undefined;
}
