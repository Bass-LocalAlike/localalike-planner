import 'server-only';
import {isAdmin,pageAccess} from '@/lib/access';
/**
 * Surveys & Insights reuses existing page keys, so no member gains access with this release:
 * - Marketing performance: surveys, templates, responses, analytics, every feedback case, review moderation.
 * - Operations bookings: departure survey status, QR, open/close; Operations feedback cases.
 * - Sales pipeline: Sales and product feedback cases.
 * Approving or publishing a public review is for Admins only, checked again in the store for every call.
 */
export type SurveyCaps={view:boolean;marketing:boolean;editMarketing:boolean;operations:boolean;editOperations:boolean;sales:boolean;editSales:boolean;owner:boolean;departments:string[]|null};
const OPERATIONS_SIDE=['operations','projects'],SALES_SIDE=['sales','local-aroi','local-alot'];
export async function surveyCaps(email:string):Promise<SurveyCaps>{
 const [m,o,s]=await Promise.all([pageAccess(email,'marketing.performance'),pageAccess(email,'operations.bookings'),pageAccess(email,'sales.pipeline')]);
 const owner=await isAdmin(email);
 const departments=m.view||owner?null:[...(o.view?OPERATIONS_SIDE:[]),...(s.view?SALES_SIDE:[])];
 return {view:m.view||o.view||s.view||owner,marketing:m.view||owner,editMarketing:m.edit||owner,operations:o.view||m.view||owner,editOperations:o.edit||m.edit||owner,sales:s.view,editSales:s.edit,owner,departments};
}
/** Changing a feedback case needs edit access for the case's side: Marketing editors any case, Operations and Sales editors only their own departments. */
export const canEditCase=(can:Pick<SurveyCaps,'editMarketing'|'editOperations'|'editSales'>,department:string)=>can.editMarketing||can.editOperations&&OPERATIONS_SIDE.includes(department)||can.editSales&&SALES_SIDE.includes(department);
