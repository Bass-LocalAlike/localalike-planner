import 'server-only';
import {pageAccess,getProjectScope,OWNER_EMAIL} from '@/lib/access';
/**
 * Marketing Direction reuses existing page keys, so nobody gains access with this release:
 * - Marketing Overview (marketing.overview): read = view the direction; edit = prepare strategy, audiences, pillars, roadmap, reviews.
 * - Approving or activating a direction: the Owner, or someone with edit on both Marketing Overview and Approvals (workspace.approvals).
 * - KPI figures: Marketing Performance (marketing.performance). Budget: Finance budgets plus Advertising.
 * - Selected-project accounts (external project editors) never reach this workspace or its API.
 */
export type DirectionCaps={view:boolean;edit:boolean;approve:boolean;kpi:boolean;budget:boolean;owner:boolean};
export async function directionCaps(email:string):Promise<DirectionCaps>{
 const e=email.trim().toLowerCase(),owner=e===OWNER_EMAIL;
 if(owner)return {view:true,edit:true,approve:true,kpi:true,budget:true,owner};
 if((await getProjectScope(e))!==null)return {view:false,edit:false,approve:false,kpi:false,budget:false,owner};
 const [o,a,p,f,ad]=await Promise.all([pageAccess(e,'marketing.overview'),pageAccess(e,'workspace.approvals'),pageAccess(e,'marketing.performance'),pageAccess(e,'finance.budgets'),pageAccess(e,'marketing.advertisement')]);
 return {view:o.view,edit:o.edit,approve:o.edit&&a.edit,kpi:o.view&&p.view,budget:o.view&&f.view&&ad.view,owner};
}
