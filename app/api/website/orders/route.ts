import {acceptOrder,orderLinks} from "@/lib/website/order-links";
import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole, pageAccess } from "@/lib/access";
import { ContentError } from "@/lib/website/model";
import { listOrders, pageOrders, updateHandling, type Order } from "@/lib/website/orders";
import { paymentStatus } from "@/lib/website/payment-keys";
import { readTravellers } from "@/lib/website/travellers";
import { callStudio } from "@/lib/studio/server";
import { bookableTrips, overSeats, photoTrips, currentPayLink, notPayable, payAddress, payLink, recordOrder } from "@/lib/website/pay-links";
import { staffSale } from "@/lib/website/staff-sales";
import { placeSale } from "@/lib/crm/store";
import { today } from "@/lib/website/requests";
import { partnerSources } from "@/lib/partner-api/holds";
import { mayCreateProjects, projectForOrder } from "@/lib/projects/trip-auto";

const headers = { "Cache-Control": "no-store" };
/** Bookings hold customer contact details and payments, so they have their own permission. */
async function access(edit: boolean) {
  const user = await getChatGPTUser();
  if (!user) throw new ContentError("Sign in required.", 401);
  const page = await pageAccess(user.email, "website.bookings");
  if (!page.view) throw new ContentError("Booking access required.", 403);
  if (edit && !page.edit) throw new ContentError("You can view bookings but not change them.", 403);
  return { user, canEdit: page.edit };
}
const payLinkView=(link:{token:string;createdAt:string;createdBy:string})=>({url:payAddress(link.token),createdAt:link.createdAt,createdBy:link.createdBy});
function failure(error: unknown) {
  const known = error instanceof ContentError;
  return NextResponse.json({ error: known ? error.message : error instanceof SyntaxError ? "Invalid booking request." : "Booking storage is unavailable. Try again." }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
}
export async function GET(req: Request) {
  try {
    const { user,canEdit } = await access(false);
    const pipeline=await pageAccess(user.email,"sales.pipeline");
    const query=new URL(req.url).searchParams, id=query.get("order");
    // Names, food and health notes are read one booking at a time, never with the list.
    if(query.has("travellers")) return NextResponse.json({travellers:await readTravellers(query.get("travellers")||"")},{headers});
    // Which days a sale being written would take over their seats. Only a warning: Sales may sell more.
    if(query.has("seats")){
      const asked=JSON.parse(query.get("seats")||"[]") as {slug?:unknown;date?:unknown;guests?:unknown}[];
      const days=(Array.isArray(asked)?asked:[]).slice(0,10).map(d=>({slug:String(d?.slug||""),title:"",travelDate:String(d?.date||""),guests:Math.max(0,Math.trunc(Number(d?.guests))||0),holds:true})).filter(d=>/^[\w-]{1,120}$/.test(d.slug)&&/^\d{4}-\d{2}-\d{2}$/.test(d.travelDate));
      return NextResponse.json({over:await overSeats(days)},{headers});
    }
    // The trips a booking can be recorded for, with today's options and prices.
    if(query.has("trips")) { const [trips,photos]=await Promise.all([bookableTrips(),photoTrips()]); return NextResponse.json({trips,photos},{headers}); }
    const linked=async(orders:Order[])=>{const ids=orders.map(o=>o.id),[links,partners]=await Promise.all([pipeline.view?orderLinks(ids):{} as Record<string,string>,partnerSources(ids)]);return orders.map(o=>({...o,booking:links[o.id],partner:partners[o.id]}))};
    if(id){
      const [order]=await linked(await listOrders(1,id));
      if(!order) throw new ContentError("This booking was not found.",404);
      // An unpaid booking shows its open payment link, so the same QR code can be shown again.
      const sale=await staffSale(order.id), link=notPayable(order,today(),sale?.kind==="custom")||order.partner?.kind==="contract"?null:await currentPayLink(order.id);
      return NextResponse.json({order,sale,payLink:link&&payLinkView(link)},{headers});
    }
    const list=await pageOrders({filter:query.get("filter")||"all",q:query.get("q")||"",page:Number(query.get("page"))||0});
    const [orders,setup,role]=await Promise.all([linked(list.orders),paymentStatus(),getRole(user.email)]);
    const canSetKeys=canEdit&&canManageRoles(role);
    return NextResponse.json({ orders, total:list.total, page:list.page, canLink:canEdit&&pipeline.edit, canEdit, paymentsReady: setup.ready, payments: setup, canSetKeys }, { headers });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try {
    const { user } = await access(true);
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new ContentError("Open bookings from Planner.", 403);
    if (!request.headers.get("content-type")?.includes("application/json")) throw new ContentError("JSON required.", 415);
    const text = await request.text();
    if (text.length > 80000) throw new ContentError("Request is too large.", 413);
    const body=JSON.parse(text)
    // A booking taken by the team: it waits for payment, then follows the same flow as a website booking.
    if(body.action==="record"){
      const order=await recordOrder(user.email,body,user.fullName||""), sale=await staffSale(order.id);
      // The customer and their company go into Customers, and the payment link is made in the same step. The booking is
      // already saved, so neither may undo it: Customers picks it up later, and the link can be made in the booking.
      const [, link]=await Promise.all([
        placeSale(order.id,user.email,{party:body.party,name:order.customerName,email:order.customerEmail,phone:order.customerPhone,company:sale?.company||""}).catch(error=>{console.error("crm sale",error instanceof Error?error.message:error)}),
        payLink(user.email,order.id).catch(()=>null),
      ]);
      return NextResponse.json({order,sale,payLink:link&&payLinkView(link)},{headers});
    }
    // The customer's payment link. fresh: replace it, so a QR code shown before stops working.
    if(body.action==="pay-link") return NextResponse.json({payLink:payLinkView(await payLink(user.email,body.id,body.fresh===true))},{headers});
    if(body.action==="accept"){
      if(!(await pageAccess(user.email,"sales.pipeline")).edit)throw new ContentError("Pipeline edit access required.",403)
      const booking=await acceptOrder(user.email,body.id)
      // The order's Project (Standard trip, switch on) or its join-tour departure. Never blocks the Sales booking.
      const order=(await listOrders(1,body.id))[0]
      const project=!order?{skipped:"Order not found."}:!(await mayCreateProjects(user.email))?{skipped:"Your account cannot create Projects, so none was created."}
        :await projectForOrder({id:order.id,tripSlug:order.tripSlug,tripTitle:order.tripTitle,travelDate:order.travelDate,quantity:order.quantity,customerName:order.customerName},user.email,(b)=>callStudio(b,1))
      return NextResponse.json({booking,project},{headers})
    }
    return NextResponse.json({ order: await updateHandling(user.email, body) }, { headers });
  } catch (error) { return failure(error); }
}
