// A customer pays again for a booking whose payment did not go through. Never for one that is paid,
// under review, cancelled or already travelled.
import { listOrders, replaceSession } from "./orders";
import { keyForSession, paymentOffTrips, setupOf, stripeKeys } from "./payment-keys";
import { requests, today } from "./requests";
import { seatsGone, seatsToPay } from "./pay-seats";
import { closeCheckoutSession, createCheckoutSession } from "./stripe";
import { travellerDatabase } from "./traveller";
import { cancelLate } from "./unpaid";
import { overdue, payBy, UNPAID_BY } from "./unpaid-rule";


export type RepayResult = { url: string } | "pay-paid" | "pay-later" | "pay-missing" | "pay-closed" | "pay-late";

/** Only the profile that made the booking may pay for it, as with cancelling. */
async function ownOrder(profile: string, id: string) {
  if (!profile || !/^[\w-]{1,80}$/.test(id)) return "";
  const lead = await (await requests()).prepare("SELECT order_id FROM website_requests WHERE id=? AND profile=? AND kind NOT LIKE 'cancelled-%' AND order_id<>''").bind(id, profile).first<{ order_id: string }>();
  if (lead) return lead.order_id;
  const own = await (await travellerDatabase()).prepare("SELECT p.order_id FROM website_order_profiles p WHERE p.order_id=? AND p.profile=? AND p.claimed=0").bind(id, profile).first<{ order_id: string }>();
  return own?.order_id || "";
}

/**
 * The old payment page is closed at Stripe before a new one opens, and the new one replaces it only if
 * nothing changed in between. So one booking can never have two pages that both take money.
 */
export async function repayOrder(profile: string, id: string, origin: string, successBase: string, cancelUrl: string): Promise<RepayResult> {
  const orderId = await ownOrder(profile, id);
  if (!orderId) return "pay-missing";
  const order = (await listOrders(1, orderId))[0];
  if (!order) return "pay-missing";
  if (order.payment === "paid" || order.payment === "review") return "pay-paid";
  // Not paid in time: this booking is over, and the customer books again.
  if (order.handling === "cancelled" && order.handledBy === UNPAID_BY) return "pay-late";
  if (overdue(order)) return (await cancelLate(order)) === "paid" ? "pay-paid" : "pay-late";
  if (order.handling === "cancelled" || order.travelDate < today() || !(order.amount > 0) || !["pending", "failed", "expired"].includes(order.payment)) return "pay-closed";
  const keys = await stripeKeys();
  if (!setupOf(keys).ready || (await paymentOffTrips()).includes(order.tripSlug)) return "pay-closed";
  if (order.stripeSession) {
    const state = await closeCheckoutSession(order.stripeSession, await keyForSession(order.stripeSession));
    if (state === "paid") return "pay-paid";
    if (state !== "closed") return "pay-later";
  } else if (order.payment === "pending") return "pay-later"; // its first payment page is still being opened
  const seats = await seatsToPay(order, true);
  if (seats === "closed") return "pay-closed";
  const session = await createCheckoutSession({ orderId: order.id, attempt: crypto.randomUUID(), name: order.tripTitle, description: [order.optionLabel, order.travelDate, `Booking ${order.id}`].filter(Boolean).join(" · "), unitAmount: order.amount, quantity: 1, currency: order.currency, email: order.customerEmail || undefined, askPhone: !order.customerPhone, successUrl: origin + successBase + encodeURIComponent(order.id), cancelUrl: origin + cancelUrl, payBy: order.handledBy ? undefined : payBy(order.createdAt) }, keys.secretKey);
  if (!(await replaceSession(order.id, order.stripeSession, session.id, seats.limit))) {
    // Something changed meanwhile (a payment arrived, another tab got here first, or the last seat went): the new page must not stay open.
    await closeCheckoutSession(session.id, keys.secretKey);
    return (await seatsGone(order, seats.limit)) ? "pay-closed" : "pay-later";
  }
  return { url: session.url };
}
