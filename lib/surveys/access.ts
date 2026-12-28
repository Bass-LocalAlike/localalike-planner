import 'server-only';
import {isAdmin,pageAccess} from '@/lib/access';
/**
 * Surveys & Insights reuses existing page keys, so no member gains access with this release:
 * - Marketing performance: surveys, templates, responses, analytics, every feedback case, review moderation.
 * - Operations bookings: departure survey status, QR, open/close; Operations feedback cases.
 * - Sales pipeline: Sales and product feedback cases.
 * Approving or publishing a public review is for Admins only, checked again in the store for every call.
 */
export type SurveyCaps={view:boolean;marketing:boolean;editMarketing:boolean;operations:boolean;editOperations:boolean;sales:boolean;owner:boolean;departments:string[]|null};
export async function surveyCaps(email:string):Promise<SurveyCaps>{
 const [m,o,s]=await Promise.all([pageAccess(email,'marketing.performance'),pageAccess(email,'operations.bookings'),pageAccess(email,'sales.pipeline')]);
 const owner=await isAdmin(email);
 const departments=m.view||owner?null:[...(o.view?['operations','projects']:[]),...(s.view?['sales','local-aroi','local-alot']:[])];
 return {view:m.view||o.view||s.view||owner,marketing:m.view||owner,editMarketing:m.edit||owner,operations:o.view||m.view||owner,editOperations:o.edit||m.edit||owner,sales:s.view,owner,departments};
}
