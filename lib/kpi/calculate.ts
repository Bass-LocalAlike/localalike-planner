import {activeKpi,type Kpi,type KpiRecord} from './model';
export const numeric=(v:unknown):number|null=>v===''||v==null||typeof v==='string'&&!v.trim()||typeof v==='boolean'||!Number.isFinite(Number(v))?null:Number(v);
export function measurementDate(v:unknown){const s=String(v||'').trim();let iso=s.slice(0,10);const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(m)iso=`${Number(m[3])-(Number(m[3])>=2400?543:0)}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return /^\d{4}-\d{2}-\d{2}$/.test(iso)&&!isNaN(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso?iso:'';}
export const completedStatus=(v:unknown)=>/^(completed|success|published|posted|done|ลงแล้ว|เผยแพร่แล้ว|เสร็จแล้ว|เสร็จสิ้น|สำเร็จ)$/i.test(String(v||'').trim());
export const recordArchived=(r:KpiRecord)=>!!r.values['Archived At']||/^archived$/i.test(String(r.values.Status||''));
export const recordExcluded=(r:KpiRecord)=>recordArchived(r)||r.values['KPI Inclusion']==='Exclude'||/^(cancelled|canceled|archived|refunded|not kpis \[factors\])$/i.test(String(r.values.Status||'').trim());
function identity(r:KpiRecord,publication:boolean){const v=r.values;let url=String(v['Evidence URL']||'');try{const parsed=new URL(url);parsed.protocol='https:';parsed.hostname=parsed.hostname.replace(/^(www|m|mbasic)\./,'');parsed.hash='';for(const key of [...parsed.searchParams.keys()])if(/^(utm_|fbclid$|igshid$|igsh$|mibextid$|ref$|refsrc$|__tn__$|__cft__$)/i.test(key))parsed.searchParams.delete(key);parsed.searchParams.sort();url=parsed.toString().replace(/\/$/,'');}catch{}return publication&&/^https?:\/\//.test(url)?url:v['Source Reference']?[v['Source Type'],v.Channel,v['Source Reference'],v['Metric Name']].join(':'):r.id;}
const timestamp=(r:KpiRecord)=>String(r.values['Updated At']||r.values['Created At']||'');
export function recordAchievement(r:KpiRecord,k?:Kpi){const goal=k?.recordRule?.aggregation==='Numeric Latest'?k.recordRule.goal:undefined;const value=numeric(r.values['Metric Value']),target=goal?.target??numeric(r.values['Record Target']),base=goal?.baseline??numeric(r.values.Baseline)??0,down=k?.definition.Direction==='Decrease';return r.measurementType==='Completion'||value===null||target===null||target===base||down&&base<target||!down&&target<base?null:down?(base-value)/(base-target):(value-base)/(target-base);}
/** Explain the same eligibility gates used by Overview, without approving or altering a record. */
export function recordContribution(r:KpiRecord,k?:Kpi){
 if(recordArchived(r))return {counts:false,label:'Archived · historical result'};
 if(recordExcluded(r))return {counts:false,label:'Excluded from KPI'};
 if(r.values['Verification Status']==='Draft')return {counts:false,label:'Draft · not included in KPI'};
 if(!k)return {counts:false,label:'No linked KPI'};
 const rule=k.recordRule,publication=['Completion Count','Per Record Target'].includes(rule?.aggregation||''),unit=String(k.definition['Metric Unit']||'').trim().toLowerCase();
 if(rule?.aggregation!=='Completion Count'&&unit&&r.values['Metric Name']&&String(r.values['Metric Name']).trim().toLowerCase()!==unit)return {counts:false,label:'Different metric · not included in this KPI'};
 const date=measurementDate(r.values['Record Date']),goal=rule?.aggregation==='Numeric Latest'?rule.goal:undefined;
 if(goal&&(!date||date<goal.start||date>goal.end))return {counts:false,label:'Outside reporting period · not included in KPI'};
 if((publication||rule?.completedOnly)&&!completedStatus(r.values.Status))return {counts:false,label:'Activity not completed · not included in results'};
 if(rule?.aggregation!=='Completion Count'&&(numeric(r.values['Metric Value'])===null||!date))return {counts:false,label:'Result or reporting date missing'};
 return r.verified?{counts:true,label:'Approved result'}:{counts:false,label:'Pending approval · not included in KPI'};
}
export function calculateKpi(k:Kpi,records:KpiRecord[],asOf=''):Kpi{
 const d=k.definition,aggregation=k.recordRule?.aggregation|| (d['Aggregation Mode']==='Per Clip'?'Per Record Target':d['Aggregation Mode']==='Count'?'Completion Count':['Sum','Increment'].includes(String(d['Aggregation Mode']))?'Numeric Sum':'Numeric Latest'),publication=['Completion Count','Per Record Target'].includes(aggregation);
 const goal=aggregation==='Numeric Latest'?k.recordRule?.goal:undefined;
 const linked=records.filter(r=>r.projectId===k.projectId&&r.relatedKpiIds.includes(k.id)&&(!goal||!!measurementDate(r.values['Record Date'])&&measurementDate(r.values['Record Date'])>=goal.start&&measurementDate(r.values['Record Date'])<=goal.end)&&(!asOf||!!measurementDate(r.values['Record Date'])&&measurementDate(r.values['Record Date'])<=asOf)),seen=new Set<string>();let duplicates=0;
 // Newest source revision wins even when cancelled, pending or archived. Older revisions must not revive it.
 const unique=[...linked].sort((a,b)=>timestamp(b).localeCompare(timestamp(a))||b.id.localeCompare(a.id)).filter(r=>{const id=identity(r,publication);if(seen.has(id)){duplicates++;return false;}seen.add(id);return true;});
 const unit=String(d['Metric Unit']||'').trim().toLowerCase();
 const planned=unique.filter(r=>!recordExcluded(r)&&r.values['Verification Status']!=='Draft'&&(aggregation==='Completion Count'||!unit||!r.values['Metric Name']||String(r.values['Metric Name']).trim().toLowerCase()===unit));
 const eligible=planned.filter(r=>r.verified&&(!publication||completedStatus(r.values.Status))&&(!k.recordRule?.completedOnly||completedStatus(r.values.Status)));
 const pending=planned.filter(r=>!r.verified&&recordContribution(r,k).label==='Pending approval · not included in KPI');
 const measured=eligible.filter(r=>numeric(r.values['Metric Value'])!==null&&measurementDate(r.values['Record Date']));
 const down=d.Direction==='Decrease',issues:string[]=[];
 if(k.recordRule?.method==='Manual')issues.push('Review the legacy Manual reporting rule before adopting records.');
 if(!String(d['Metric Unit']||'').trim())issues.push('Set a measurement unit in KPI settings.');
 if(/budget|spending limit|cost limit/i.test(String(d['KPI Name'])))issues.push('Spending-limit utilisation needs a dedicated budget rule; it is not achievement.');
 let current:number|null=null,target:number|null=null,baseline:number|null=null,required:number|null=null,qualifying=0;
 const reported=aggregation==='Completion Count'?eligible.length:measured.length;
 const byDate=(a:KpiRecord,b:KpiRecord)=>measurementDate(b.values['Record Date']).localeCompare(measurementDate(a.values['Record Date']))||timestamp(b).localeCompare(timestamp(a))||b.id.localeCompare(a.id);
 if(aggregation==='Numeric Latest'){
  // A snapshot owns all three values. Never add repeated observations of the same account.
  const latest=[...measured].sort(byDate)[0]||[...planned].filter(r=>measurementDate(r.values['Record Date'])&&numeric(r.values['Record Target'])!==null).sort(byDate)[0];
  if(goal){target=goal.target;baseline=goal.baseline;current=measured.length?numeric([...measured].sort(byDate)[0].values['Metric Value']):null;}
  else if(latest){current=eligible.includes(latest)?numeric(latest.values['Metric Value']):null;target=numeric(latest.values['Record Target']);baseline=numeric(latest.values.Baseline)??0;if(target===null)issues.push('Set a reporting-period goal in Settings, or a target on the latest dated record.');}
 }else if(aggregation==='Completion Count'){
  // The plan is independent of result approval. Only verified completed activities contribute actuals.
  target=planned.length||null;baseline=target===null?null:0;current=eligible.length||planned.some(r=>r.verified)?eligible.length:null;
 }else{
  const missing=planned.filter(r=>numeric(r.values['Record Target'])===null);
  if(missing.length)issues.push(`Set a Record Target on ${missing.length} linked record${missing.length===1?'':'s'}.`);
  if(planned.length&&!missing.length){target=planned.reduce((sum,r)=>sum+numeric(r.values['Record Target'])!,0);baseline=planned.reduce((sum,r)=>sum+(numeric(r.values.Baseline)??0),0);if(aggregation==='Numeric Average'){target/=planned.length;baseline/=planned.length;}}
  if(aggregation==='Per Record Target'){
   required=planned.length||null;
   qualifying=measured.filter(r=>{const t=numeric(r.values['Record Target']);return t!==null&&(down?Number(r.values['Metric Value'])<=t:Number(r.values['Metric Value'])>=t);}).length;
   current=measured.length?qualifying:null;
  }else if(measured.length){current=measured.reduce((sum,r)=>sum+Number(r.values['Metric Value']),0);if(aggregation==='Numeric Average')current/=measured.length;}
 }
 if(aggregation!=='Per Record Target'&&target!==null&&baseline!==null&&(target===baseline||down&&baseline<target||!down&&baseline>target))issues.push('Record targets and baselines do not match the chosen direction.');
 const progress=current===null||target===null||issues.length?null:aggregation==='Per Record Target'?current/required!:down?(baseline!-current)/(baseline!-target):(current-baseline!)/(target-baseline!);

 const pendingLatest=[...pending].sort(byDate)[0];
 const last=eligible.map(timestamp).filter(Boolean).sort().at(-1)||null;
 return {...k,targetValue:target,baselineValue:baseline,recordTargetPolicy:aggregation==='Per Record Target'?'record-first':undefined,currentValueUnit:aggregation==='Per Record Target'?'Qualifying records':String(d['Metric Unit']||''),currentValue:current,progress,progressPercent:progress===null?null:progress*100,status:!activeKpi(k)?'Inactive':issues.length?'Invalid Configuration':progress===null?(pending.length?'Awaiting approval':'No Data'):progress>1?'Overachieved':progress>=1?'Achieved':progress===0?'Not Started':'In Progress',lastUpdated:last,mode:aggregation==='Per Record Target'?'Per Clip':String(d['Aggregation Mode']),reportedClips:reported,qualifyingClips:qualifying,requiredClips:required,pendingResult:pendingLatest?{value:numeric(pendingLatest.values['Metric Value']),date:measurementDate(pendingLatest.values['Record Date']),name:String(pendingLatest.values['Record Name']||'')}:undefined,recordCoverage:{pending:pending.length,total:linked.length,verified:linked.filter(r=>r.verified).length,eligible:eligible.length,reported,duplicatesIgnored:duplicates},configurationIssues:issues,recordRule:{...k.recordRule,method:'Record-derived',aggregation,completedOnly:k.recordRule?.completedOnly||publication},reportingMethod:'Record-derived'};
}
export function calculateWorkspace(kpis:Kpi[],records:KpiRecord[]){return kpis.map(k=>calculateKpi(k,records));}
export function measurementTrends(k:Kpi,records:KpiRecord[]){const dates=[...new Set(records.filter(r=>r.projectId===k.projectId&&r.relatedKpiIds.includes(k.id)).map(r=>measurementDate(r.values['Record Date'])).filter(Boolean))].sort();return dates.map(date=>({date,result:calculateKpi(k,records,date)}));}

export function recordTargets(record:KpiRecord,kpis:Kpi[]){return kpis.filter(k=>k.projectId===record.projectId&&record.relatedKpiIds.includes(k.id)&&k.recordRule?.aggregation!=='Completion Count').flatMap(k=>{const goal=k.recordRule?.aggregation==='Numeric Latest'?k.recordRule.goal:undefined,target=goal?.target??numeric(record.values['Record Target']);return target===null?[]:[{kpiId:k.id,name:String(k.definition['KPI Name']||k.id),target,inherited:!!goal}];});}
