// A customer cancels a trip they have not paid for. A paid trip is never cancelled here.
import { cancelUnpaid, listOrders } from "./orders";
import { keyForSession } from "./payment-keys";
import { requests } from "./requests";
import { closeCheckoutSession } from "./stripe";
import { travellerDatabase } from "./traveller";
import { deleteTravellers } from "./travellers";

export type CancelResult = "cancelled" | "cancel-paid" | "cancel-later" | "cancel-missing";

/** The payment page is closed at Stripe first, so nobody can pay for a booking that is already cancelled. */
async function cancelOrder(id: string): Promise<CancelResult> {
  const order = (await listOrders(1, id))[0];
  if (!order) return "cancel-later"; // the payment is being started right now
  if (order.payment === "paid" || order.payment === "review") return "cancel-paid";
  if (order.payment === "pending") {
    if (order.stripeSession) {
      const state = await closeCheckoutSession(order.stripeSession, await keyForSession(order.stripeSession));
      if (state !== "closed") return state === "paid" ? "cancel-paid" : "cancel-later";
    } else if (Date.now() - Date.parse(order.createdAt) < 86400_000) return "cancel-later"; // its payment page may still open; Stripe closes one after a day
  }
  if (!(await cancelUnpaid(id))) return "cancel-paid";
  // Names, food and health notes are no longer needed. The booking is cancelled even if this fails.
  await deleteTravellers(id).catch(() => undefined);
  return "cancelled";
}

/** `id` is a request or an order. Only the profile that made it may cancel, not one that added it by number and email. */
export async function cancelTrip(profile: string, id: string): Promise<CancelResult> {
  if (!profile) return "cancel-missing";
  const db = await requests();
  const lead = await db.prepare("SELECT order_id FROM website_requests WHERE id=? AND profile=? AND kind NOT LIKE 'cancelled-%'").bind(id, profile).first<{ order_id: string }>();
  if (lead) {
    const result = lead.order_id ? await cancelOrder(lead.order_id) : "cancelled";
    if (result !== "cancelled") return result;
    // The new kind frees the place in a group departure, and lets the same person ask again.
    const done = await db.prepare("UPDATE website_requests SET kind='cancelled-'||kind,revision=revision+1 WHERE id=? AND order_id=?").bind(id, lead.order_id).run();
    return done.meta.changes ? "cancelled" : "cancel-later";
  }
  const own = await (await travellerDatabase()).prepare("SELECT p.order_id FROM website_order_profiles p JOIN website_orders o ON o.id=p.order_id WHERE p.order_id=? AND p.profile=? AND p.claimed=0 AND o.handling<>'cancelled'").bind(id, profile).first();
  return own ? cancelOrder(id) : "cancel-missing";
}
