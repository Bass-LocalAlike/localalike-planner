import {completed,taskLate,terminal,todayInBangkok} from './actions';
import {contentReadiness,taskWorkflow} from './workflow';
import {value,type Dataset,type Entry} from './model';
export function recordPresentation(data: Dataset, entry: Entry) {

 if(entry.record.presentation)return entry.record.presentation;
 if (/^cancell?ed$/i.test(entry.status.trim())) return {label:'Cancelled',tone:'cancelled',quiet:true};
 const projected=!!value(data.tables[entry.source]!,entry.record,'Work key');
 const readiness = !projected&&entry.source === 'Planner' ? contentReadiness(data, entry) : null;

 if (readiness?.posted || (readiness && /^published$/i.test(entry.status.trim())) || completed(data, entry.status, entry.source)) {
  return {label: readiness ? 'Published' : 'Done', tone: 'done', quiet: true};
 }
 if (terminal(data, entry.status, entry.source)) return {label: entry.status, tone: 'done', quiet: true};
 const workflow = !data.sharedView&&!projected&&entry.source === 'Tracker' ? taskWorkflow(data, entry) : null;
 if (entry.source === 'Tracker' && taskLate(data, entry.record)) return {label: 'Overdue', tone: 'urgent', quiet: false};
 if (workflow?.previous.length) return {label: 'Blocked', tone: 'blocked', quiet: false};
 if(readiness){
  const pending=(entry.record.plan?.posts??entry.record.unscheduledPosts??[]).filter(p=>p.auto&&!p.posted);
  if(readiness.available&&readiness.ready){
   if(pending.some(p=>!p.approved))return pending.some(p=>p.reason.startsWith('Missing'))?
    {label:'In production',tone:'normal',quiet:false}:{label:'Needs Approval',tone:'urgent',quiet:false};
   return {label:'Ready to Post',tone:'publish',quiet:false};
  }
  if(/^ready to post$/i.test(entry.status.trim()))return {label:'In production',tone:'normal',quiet:false};
 }
 if (/^urgent$/i.test(entry.status.trim())) return {label:'Urgent',tone:'priority',quiet:false};
 if (workflow?.label === 'Linked record unavailable'||workflow?.label==='Linked record duplicated') return {label: 'Link Issue', tone: 'urgent', quiet: false};
 if (/^(submitted for review|awaiting approval|pending approval|needs approval|approval required|review required)$/i.test(entry.status.trim())) return {label: 'Needs Approval', tone: 'urgent', quiet: false};

 if (workflow?.label === 'Ready to proceed') return {label: 'Ready', tone: 'ready', quiet: false};
 const active = /^active$/i.test(entry.status.trim());
 const today = todayInBangkok();
 const past = ['Exhibitions','Join-Tour'].includes(entry.category) && !!entry.end && entry.end < today && !entry.milestones?.some(milestone=>milestone.date>=today);
 return {label: entry.status || 'No status', tone: active && !past ? 'active' : 'normal', quiet: past};
}

export function isArchivedPresentation(status:ReturnType<typeof recordPresentation>){return status.tone==='done'||status.tone==='cancelled';}

