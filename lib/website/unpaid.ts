// Cancels website bookings that were not paid in time (unpaid-rule.ts). The scheduler asks for this every minute;
// My trips and paying again also check, so a late booking is refused even if the scheduler is behind.
import { releaseBooking } from "../promotions/store";
import type { Order } from "./orders";
import { payLinkTable } from "./pay-links";
import { keyForSession } from "./payment-keys";
import { requests } from "./requests";
import { closeCheckoutSession } from "./stripe";
import { travellerDatabase } from "./traveller";
import { deleteTravellers } from "./travellers";
import { UNPAID_BY, UNPAID_WHERE, unpaidSince } from "./unpaid-rule";

type Unpaid = Pick<Order, "id" | "payment" | "stripeSession" | "createdAt">;
const DAY = 86400_000;

/**
 * The payment page is closed at Stripe first, so nobody can pay for a booking that is already cancelled. "paid" when
 * the customer has finished paying (the webhook settles it), "later" when Stripe did not answer.
 */
export async function cancelLate(order: Unpaid): Promise<"cancelled" | "paid" | "later"> {
  await payLinkTable();
  const db = await travellerDatabase(), now = Date.now(), at = new Date(now).toISOString();
  // A failed or expired payment has no open page any more.
  if (order.payment === "pending" && order.stripeSession) {
    const state = await closeCheckoutSession(order.stripeSession, await keyForSession(order.stripeSession));
    // A page closes by itself within a day, so one Stripe still cannot tell us about (an old key) no longer takes money.
    if (state === "paid" || (state === "unknown" && now - Date.parse(order.createdAt) < DAY)) {
      // Checked again after the others, so one that never settles cannot hold up the rest.
      await db.prepare("UPDATE website_orders SET updated_at=? WHERE id=? AND payment='pending'").bind(at, order.id).run();
      return state === "paid" ? "paid" : "later";
    }
  }
  await requests();
  const [done] = await db.batch([
    // Nothing happens if a payment arrived, the team stepped in, or a new payment page opened meanwhile.
    db.prepare(`UPDATE website_orders SET payment='expired',handling='cancelled',handled_by=?,updated_at=?,revision=revision+1 WHERE id=? AND stripe_session=? AND ${UNPAID_WHERE}`).bind(UNPAID_BY, at, order.id, order.stripeSession, unpaidSince(now)),
    // A request the team approved is not lost with the payment: the customer can press Pay again, which makes a new booking.
    db.prepare("UPDATE website_requests SET order_id='',revision=revision+1 WHERE order_id=?1 AND kind NOT LIKE 'cancelled-%' AND EXISTS(SELECT 1 FROM website_orders WHERE id=?1 AND handling='cancelled' AND handled_by=?2)").bind(order.id, UNPAID_BY),
  ]);
  if (!done.meta.changes) return "later";
  // Points and a coupon go back; names, food and health notes are no longer needed. The booking is cancelled even if these fail.
  await releaseBooking(order.id).catch(() => undefined);
  await deleteTravellers(order.id).catch(() => undefined);
  return "cancelled";
}

/** Cancels what is late: everything (a few at a time), or only one visitor's bookings. */
export async function sweepUnpaid(profile?: string, limit = 10) {
  await payLinkTable();
  await requests();
  const db = await travellerDatabase();
  const mine = profile === undefined ? "" : " AND id IN (SELECT order_id FROM website_order_profiles WHERE profile=? UNION SELECT order_id FROM website_requests WHERE profile=?)";
  const late = (await db.prepare(`SELECT id,payment,stripe_session AS stripeSession,created_at AS createdAt FROM website_orders WHERE ${UNPAID_WHERE}${mine} ORDER BY updated_at LIMIT ?`).bind(unpaidSince(), ...(profile === undefined ? [] : [profile, profile]), limit).all<Unpaid>()).results || [];
  const results = await Promise.all(late.map((order) => cancelLate(order).catch(() => "later" as const)));
  return { checked: late.length, cancelled: results.filter((result) => result === "cancelled").length };
}
