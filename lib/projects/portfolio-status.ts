import 'server-only';
import {pageAccess} from '@/lib/access';
import {GET as kpi} from '@/app/api/kpi/route';
import {companyDb} from '@/lib/company/store';
import {financeState,financeClaims} from '@/lib/company/project-finance-store';
import {financeSummary} from './finance-model';
import type {Kpi} from '@/lib/kpi/model';
export async function portfolioStatus(request:Request,email:string,ids:string[]){const budgetStates:Record<string,string>={},kpiStates:Record<string,string>={};
 await Promise.allSettled([(async()=>{const [expense,budget]=await Promise.all([pageAccess(email,'finance.expenses'),pageAccess(email,'finance.budgets')]);if(!expense.view||!budget.view)return;const db=await companyDb(),[state,records]=await Promise.all([financeState(db),financeClaims(db)]);for(const id of ids){const summary=financeSummary(state,records.filter(r=>r.module==='expenses'),records.filter(r=>r.module==='budgets'),id);budgetStates[id]=summary.approvedBudgetSatang===null?'No approved budget':summary.remainingBudgetSatang!<0?'Over budget':(summary.budgetUtilisationPercent||0)>=90?'Near limit':'Within budget';}})(),
 (async()=>{if(!(await pageAccess(email,'marketing.performance')).view)return;const response=await kpi(new Request(new URL('/api/kpi',request.url),{headers:request.headers}));if(!response.ok)return;const result=await response.json() as {kpis:Kpi[]};for(const id of ids){const rows=(result.kpis||[]).filter(row=>row.projectId===id&&String(row.definition.Active).toLowerCase()!=='no');kpiStates[id]=!rows.length?'No KPIs':rows.some(row=>(row.recordCoverage?.pending||0)>0)?'Awaiting approval':rows.every(row=>['Achieved','Overachieved'].includes(row.status))?'Achieved':rows.some(row=>/behind|risk|overdue/i.test(row.status))?'Needs attention':rows.some(row=>row.progress!==null)?'In progress':'No approved results';}})()]);return {budgetStates,kpiStates};}
