import 'server-only';
import {pageAccess} from '@/lib/access';
/**
 * Commerce reuses existing page keys instead of adding new ones, so no member gains access by this
 * release. Mapping (see docs/COMMERCE.md):
 * - Sales pipeline: products, prices, stock and orders (edit = manage).
 * - Marketing website: website wording, media and publishing status of products.
 * - Operations bookings: stock counts and fulfilment.
 * - Finance invoices: purchase costs, margins and producer settlements.
 * - Website bookings: payment details of orders.
 * Money of orders (amounts, prices paid, notes and the revenue summary) is `viewMoney`: people who may view website
 * bookings, Finance, and the Sales product managers who record and cancel the orders. Viewing the Marketing website
 * pages or Operations bookings alone shows the products and what to hand over, without the money.
 */
export type Capabilities={view:boolean;manageProducts:boolean;editWebsite:boolean;manageStock:boolean;fulfil:boolean;viewCosts:boolean;editCosts:boolean;viewPayments:boolean;viewMoney:boolean;viewCustomers:boolean};
export async function capabilities(email:string):Promise<Capabilities>{
 const [sales,web,ops,finance,pay]=await Promise.all([pageAccess(email,'sales.pipeline'),pageAccess(email,'marketing.website'),pageAccess(email,'operations.bookings'),pageAccess(email,'finance.invoices'),pageAccess(email,'website.bookings')]);
 return {view:sales.view||web.view||ops.view||finance.view,manageProducts:sales.edit,editWebsite:web.edit||sales.edit,manageStock:sales.edit||ops.edit,fulfil:sales.edit||ops.edit,viewCosts:finance.view,editCosts:finance.edit,viewPayments:pay.view||finance.view,viewMoney:pay.view||finance.view||sales.edit,viewCustomers:sales.view||ops.view};
}
