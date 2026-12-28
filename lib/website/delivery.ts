import "server-only";
import { requests, today } from "./requests";
import { orderTable } from "./orders";
import { ensureTripLinks, tripTypes } from "@/lib/projects/trip-links-store";
import { buildPayments, buildTrips, receiptSources, type DeliveryDeparture, type DeliveryLink, type DeliveryOrder, type PaymentRequest } from "./delivery-model";

// The one read behind Operations, Project reports, Invoices & Payments and project receipts.
const ORDERS = `SELECT o.id,o.payment,o.handling,o.trip_slug,o.trip_title,o.travel_date,o.quantity,o.amount,o.currency,o.customer_name,o.paid_at,o.created_at,o.stripe_payment_intent,
  coalesce(nullif(l.booking,''),r.booking,'') AS owner,coalesce(r.kind,'') AS source_kind,coalesce(r.id,'') AS request_id
  FROM website_orders o LEFT JOIN website_order_links l ON l.order_id=o.id LEFT JOIN website_requests r ON r.order_id=o.id`;

async function read(withPending: boolean) {
  const db = await requests();
  await Promise.all([orderTable(), ensureTripLinks(db)]);
  const where = withPending ? "o.payment IN ('paid','review','pending','failed','expired')" : "o.payment IN ('paid','review','contract')";
  const [orders, links, departures, types] = await Promise.all([
    db.prepare(`${ORDERS} WHERE ${where} ORDER BY o.created_at DESC LIMIT 3000`).all<DeliveryOrder>(),
    db.prepare("SELECT project_id,type,trip_slug,travel_date,request_id FROM project_trip_links").all<DeliveryLink>(),
    db.prepare("SELECT project_id,seats_max,go_status FROM project_departures").all<DeliveryDeparture>(),
    tripTypes(db).catch(() => ({} as Record<string, string>)),
  ]);
  return { db, orders: orders.results || [], links: links.results || [], departures: departures.results || [], types: types as Record<string, string> };
}

export async function deliveryTrips() {
  const { orders, links, departures, types } = await read(false), day = today();
  return { trips: buildTrips({ orders, links, departures, types, today: day }), today: day };
}

export async function deliveryPayments() {
  const { db, orders, links, types } = await read(true), day = today();
  const asked = await db.prepare("SELECT id,kind,title,name,day,guests,amount,share,confirmed,order_id,created FROM website_requests WHERE order_id='' AND share<>'' AND amount>0 ORDER BY created DESC LIMIT 500").all<PaymentRequest>();
  return { ...buildPayments({ orders, requests: asked.results || [], links, types, today: day, now: Date.now() }), today: day };
}

/** Paid website bookings, offered to project finance as receipts it can count. */
export async function paidReceipts() {
  return receiptSources((await read(false)).orders);
}
