import "server-only";
import { requests, today } from "./requests";
import { orderTable } from "./orders";
import { tripTypes } from "@/lib/projects/trip-links-store";
import { buildJourney, type JourneyOrder, type JourneyRequest } from "./journey-model";

/** Sales' one list of every trip in its flow, read from the website's own records. Read-only. */
export async function readJourney() {
  const db = await requests();
  await orderTable();
  const [asked, booked, types] = await Promise.all([
    db.prepare("SELECT id,kind,slug,day,guests,minimum,name,title,amount,share,confirmed,booking,order_id,created,revision FROM website_requests ORDER BY created DESC LIMIT 500").all<JourneyRequest & { revision: number }>(),
    // An unpaid checkout older than a day was abandoned and leaves this list, unless it came from a request the customer
    // confirmed. A cancelled booking that was paid stays until it is refunded.
    db.prepare("SELECT o.id,o.payment,o.handling,o.trip_slug,o.trip_title,o.travel_date,o.quantity,o.amount,o.currency,o.customer_name,o.customer_note,o.created_at,o.paid_at,coalesce(l.booking,r.booking,'') AS owner FROM website_orders o LEFT JOIN website_order_links l ON l.order_id=o.id LEFT JOIN website_requests r ON r.order_id=o.id WHERE (o.handling='cancelled' AND o.payment IN ('paid','review')) OR (o.handling<>'cancelled' AND (o.payment IN ('paid','review','contract') OR (o.payment='pending' AND o.created_at>?) OR (o.payment IN ('failed','expired') AND r.id IS NOT NULL))) ORDER BY o.created_at DESC LIMIT 500")
      .bind(new Date(Date.now() - 86_400_000).toISOString()).all<JourneyOrder>(),
    tripTypes(db).catch(() => ({} as Record<string, string>)),
  ]);
  const journey = buildJourney({ requests: asked.results || [], orders: booked.results || [], types, today: today() });
  return { journey, asked: asked.results || [], orders: booked.results || [] };
}
