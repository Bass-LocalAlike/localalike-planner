import {numeric,measurementDate} from './calculate';
import type {Kpi,KpiRecord} from './model';
export const money=(value:number|null|undefined)=>value==null?'Not set':new Intl.NumberFormat('en-GB',{style:'currency',currency:'THB',maximumFractionDigits:2}).format(value);
export const amount=(value:unknown)=>{const n=numeric(value);return n!==null&&n>=0?n:null;};
const add=(a:number,b:number)=>(Math.round(a*100)+Math.round(b*100))/100;
export const allocationId=(k:Kpi)=>String(k.definition['Budget Source KPI ID']||k.id);
export function budgetWorkspace(kpis:Kpi[],records:KpiRecord[]){
 const groups=kpis.filter(k=>!k.definition['Budget Source KPI ID']).map(k=>({id:k.id,projectId:k.projectId,name:String(k.definition['KPI Name']),planned:amount(k.definition['Planned Budget']),kpiIds:kpis.filter(x=>x.projectId===k.projectId&&allocationId(x)===k.id).map(x=>x.id),spent:0,recordIds:[] as string[]}));
 const seen=new Set<string>();let spent=0,unallocated=0;const dated=new Map<string,number>();
 const eligible=records.filter(r=>{const key=r.projectId+':'+r.id;if(seen.has(key)||!kpis.some(k=>k.projectId===r.projectId))return false;seen.add(key);return true; /* Cancelling production does not undo money already spent. */});
 for(const r of eligible){const value=amount(r.values['Actual Spend']);if(value===null)continue;spent=add(spent,value);const date=measurementDate(r.values['Record Date']);if(date)dated.set(date,add(dated.get(date)||0,value));
 const possible=groups.filter(g=>g.projectId===r.projectId&&g.kpiIds.some(id=>r.relatedKpiIds.includes(id))),selected=String(r.values['Budget KPI ID']||''),linked=kpis.find(k=>k.projectId===r.projectId&&k.id===selected),group=selected?possible.find(g=>g.id===(linked?allocationId(linked):selected)):possible.length===1?possible[0]:undefined;
 if(group){group.spent=add(group.spent,value);group.recordIds.push(r.id);}else unallocated=add(unallocated,value);
 }
 const allocations=groups.filter(g=>g.planned!==null||g.recordIds.length||g.kpiIds.length>1),planned=allocations.reduce((sum,g)=>add(sum,g.planned??0),0);let cumulative=0;
 return {planned,spent,remaining:add(planned,-spent),hasPlan:allocations.some(g=>g.planned!==null),unallocated,allocations,trend:[...dated].sort(([a],[b])=>a.localeCompare(b)).map(([date,value])=>({date,spent:cumulative=add(cumulative,value)})),partial:false};
}
export type BudgetWorkspace=ReturnType<typeof budgetWorkspace>;
