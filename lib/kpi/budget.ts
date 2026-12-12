import {numeric,measurementDate,recordArchived} from './calculate';
import {activeKpi,type Kpi,type KpiRecord,type BudgetAllocation} from './model';
export const money=(value:number|null|undefined)=>value==null?'Not set':new Intl.NumberFormat('en-GB',{style:'currency',currency:'THB',maximumFractionDigits:2}).format(value);
export const amount=(value:unknown)=>{const n=numeric(value);return n!==null&&n>=0?n:null;};
const add=(a:number,b:number)=>(Math.round(a*100)+Math.round(b*100))/100;
export const allocationId=(k:Kpi)=>String(k.definition['Budget Source KPI ID']||k.id);
export function budgetWorkspace(kpis:Kpi[],records:KpiRecord[],savedAllocations?:BudgetAllocation[]){
 const allocations=savedAllocations||[...new Map(kpis.flatMap(k=>k.budgetAllocations||[]).map(a=>[a.projectId+':'+a.id,a])).values()];
 const groups=kpis.filter(k=>!k.definition['Budget Source KPI ID']).map(k=>({id:k.id,projectId:k.projectId,name:String(k.definition['KPI Name']),planned:amount(k.definition['Planned Budget']),active:activeKpi(k),legacy:true,kpiIds:kpis.filter(x=>x.projectId===k.projectId&&allocationId(x)===k.id).map(x=>x.id),spent:0,historicalSpent:0,committed:0,recordIds:[] as string[]}));
 groups.push(...allocations.map(a=>({...a,legacy:false,kpiIds:[] as string[],spent:0,historicalSpent:0,committed:0,recordIds:[] as string[]})));
 const seen=new Set<string>();let spent=0,unallocated=0,committed=0,pending=0,historicalSpent=0;const dated=new Map<string,number>();
 for(const r of records){const key=r.projectId+':'+r.id;if(seen.has(key)||!kpis.some(k=>k.projectId===r.projectId)&&!allocations.some(a=>a.projectId===r.projectId))continue;seen.add(key);
  const selected=String(r.values['Budget Allocation ID']||''),possible=groups.filter(g=>g.projectId===r.projectId&&g.kpiIds.some(id=>r.relatedKpiIds.includes(id))),legacy=String(r.values['Budget KPI ID']||''),linked=kpis.find(k=>k.projectId===r.projectId&&k.id===legacy);
  const group=selected?groups.find(g=>!g.legacy&&g.projectId===r.projectId&&g.id===selected):legacy?possible.find(g=>g.id===(linked?allocationId(linked):legacy)):possible.length===1?possible[0]:undefined;
  const active=!recordArchived(r)&&(!group||group.active)&& (!!selected||r.relatedKpiIds.some(id=>kpis.some(k=>k.projectId===r.projectId&&k.id===id&&activeKpi(k))));
  const approval=String(r.values['Spend Approval']||'Approved'),gross=amount(r.values['Actual Spend']),refund=amount(r.values['Refund Amount'])??0,value=gross===null?null:add(gross,-Math.min(gross,refund));
  // Legacy spending remains approved. New Pending/Excluded financial states are explicit and independent of result approval.
  if(approval==='Pending'){if(active&&value!==null)pending=add(pending,value);continue;}
  if(approval==='Excluded')continue;
  if(value!==null){if(active){spent=add(spent,value);if(group){group.spent=add(group.spent,value);group.recordIds.push(r.id);}else unallocated=add(unallocated,value);const date=measurementDate(r.values['Record Date']);if(date)dated.set(date,add(dated.get(date)||0,value));}else{historicalSpent=add(historicalSpent,value);if(group){group.historicalSpent=add(group.historicalSpent,value);group.recordIds.push(r.id);}}}
  const commitment=amount(r.values['Committed Spend'])??0;if(active){committed=add(committed,commitment);if(group)group.committed=add(group.committed,commitment);}
 }
 const visible=groups.filter(g=>g.active&&(g.planned!==null||g.recordIds.length||g.kpiIds.length>1||!g.legacy)),historicalAllocations=groups.filter(g=>!g.active&&(g.planned!==null||g.recordIds.length||!g.legacy));
 const planned=visible.reduce((sum,g)=>add(sum,g.planned??0),0);let cumulative=0;
 return {planned,spent,committed,pending,historicalSpent,totalSpent:add(spent,historicalSpent),remaining:add(add(planned,-spent),-committed),hasPlan:visible.some(g=>g.planned!==null),unallocated,allocations:visible,historicalAllocations,trend:[...dated].sort(([a],[b])=>a.localeCompare(b)).map(([date,value])=>({date,spent:cumulative=add(cumulative,value)})),partial:false};
}
export type BudgetWorkspace=ReturnType<typeof budgetWorkspace>;
