export type KpiRole='viewer'|'reporter'|'editor'|'admin';
export type KpiPermissions={role:KpiRole;view:boolean;report:boolean;create:boolean;edit:boolean;admin:boolean;history:boolean};
export function permissionsForKpi(raw?:Partial<KpiPermissions>&{edit?:boolean;admin?:boolean}):KpiPermissions {
 const role=raw?.role||(raw?.admin?'admin':raw?.edit?'reporter':'viewer');
 return {role,view:true,report:role!=='viewer',create:role==='editor'||role==='admin',edit:role==='editor'||role==='admin',admin:role==='admin',history:role!=='viewer'};
}
export type BudgetAllocation={id:string;projectId:string;name:string;planned:number|null;active:boolean;version:number;updatedAt?:string};
export type Kpi={budgetAllocations?:BudgetAllocation[];budget?:{id:string;planned:number|null;spent:number;committed?:number;shared:boolean;name:string};targetValue?:number|null;baselineValue?:number|null;configurationIssues?:string[];recordTargetPolicy?:'record-first';reportingMethod?:'Manual'|'Record-derived';recordRule?:KpiRecordRule;pendingResult?:{value:number|null;date:string;name:string};recordCoverage?:{pending?:number;total:number;verified:number;eligible:number;reported:number;duplicatesIgnored:number};editableFields?:string[];id:string;projectId:string;definition:Record<string,string|number|boolean|null>;currentValue:number|null;currentValueUnit:string;progress:number|null;progressPercent:number|null;status:string;lastUpdated:string|null;mode:string;reportedClips:number;qualifyingClips:number;requiredClips:number|null;compliancePercent:number|null};
export type KpiData={kpis:Kpi[];budgetAllocations?:BudgetAllocation[];categories?:string[];permissions?:KpiPermissions;apiVersion?:string;error?:string};
export type KpiHistory={history:Record<string,unknown>[];total:number;trend?:Array<{date:string;result:Kpi}>;error?:string};
export type Deliverable={id:string;title:string;category:string};
export const measurementFields=['Metric Unit','Direction','Aggregation Mode','Required Clips','Active'];
export function activeKpi(k:Kpi){return k.definition.Active!==false&&String(k.definition.Active).toLowerCase()!=='false';}
export function isBudgetKpi(k:Kpi){return /budget|spending|expense|cost limit|งบประมาณ/i.test(String(k.definition['KPI Name']))&&!/savings|saving|contribution/i.test(String(k.definition['KPI Name']));}
export function achievement(items:Kpi[]){const all=items.filter(activeKpi),active=all.filter(k=>!isBudgetKpi(k)),reported=active.filter(k=>k.progress!==null&&Number.isFinite(k.progress));return {pending:active.filter(k=>(k.recordCoverage?.pending||0)>0).length,total:all.length,excludedBudget:all.length-active.length,reported:reported.length,achieved:active.filter(k=>['Achieved','Overachieved'].includes(k.status)).length,percent:reported.length?reported.reduce((sum,k)=>sum+Math.max(0,Math.min(1,k.progress!)),0)/reported.length*100:null};}

export const categories=['Social Media','Content','Leads','Sales','Events','Engagement','Impact','Operations','Other'];
export const units=['Followers','Views','Posts','Clips','People','Leads','THB','Percent','Count','Other'];
export const definitionFields=['Planned Budget','Budget Source KPI ID','KPI Name','KPI Description','KPI Category','Metric Unit','Aggregation Mode','Direction','Owner','Start Date','Deadline','Update Frequency','Platform','Required Clips','Data Source','Remarks','Active'];
export function mayEditField(k:Kpi|undefined,name:string,permission:KpiPermissions){return permission.edit&&(!k||(!k.editableFields||k.editableFields.includes(name))&&(permission.admin||!measurementFields.includes(name)));}

export type KpiRecordRule={method:'Manual'|'Record-derived';aggregation:'Completion Count'|'Numeric Sum'|'Numeric Average'|'Numeric Latest'|'Per Record Target';completedOnly:boolean;version?:number;goal?:{baseline:number;target:number;start:string;end:string};inferred?:boolean};
export type KpiRecord={targets?:Array<{kpiId:string;name:string;target:number;inherited:boolean}>;metaSync?:{discrepancy?:boolean;resolution?:'accept'|'keep';resolvedValue?:number;pageName:string;postId:string;actual:number|null;metric:string;syncedAt:string;kind?:'page'|'post';approved?:boolean;pending?:boolean;lastSavedAt?:string;error?:string};id:string;projectId:string;values:Record<string,string|number|boolean|null>;measurementType:'Completion'|'Numeric'|'Hybrid';completionProgress:number|null;numericProgress:number|null;verified:boolean;relatedKpiIds:string[];version:string;editableFields:string[]};
