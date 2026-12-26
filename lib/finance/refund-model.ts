// Customer refunds recorded against the original website booking (approved rule, 26 Dec 2026).
//
// A refund is recorded only as Stripe reports it: each Stripe refund id is one row, so reading the same refund twice,
// or its events arriving out of order, never counts it twice. Stripe's current state of each refund is taken as
// truth on every read, so a refund first seen as pending and later succeeded (or failed) ends in its real state.
// Only succeeded refunds reduce a booking's net payment. Nothing here sends money; refunds are made in Stripe.
// Money is in minor units (satang for THB), never converted between currencies.

export type StripeRefund = { id: string; amount: number; currency: string; status: string; created: string; paymentIntent: string };
export type RefundRow = { refundId: string; orderId: string; amount: number; currency: string; status: string; created: string };
export type OrderMoney = { id: string; amount: number; currency: string; paymentIntent: string };

const COUNTED = "succeeded";
const validRefund = (r: StripeRefund) => /^re_[A-Za-z0-9_]{6,120}$/.test(r.id) && Number.isSafeInteger(r.amount) && r.amount > 0 && /^[a-z]{3}$/.test(r.currency);

/**
 * The rows to store for one booking from Stripe's current list of its refunds, and any problem to show Finance.
 * Duplicates in the list collapse to one row per refund id. Refunds of another payment are ignored.
 */
export function reconcile(order: OrderMoney, refunds: StripeRefund[]): { rows: RefundRow[]; problems: string[] } {
  const byId = new Map<string, StripeRefund>();
  for (const r of refunds) if (validRefund(r) && r.paymentIntent === order.paymentIntent) byId.set(r.id, r);
  const rows = [...byId.values()].sort((a, b) => a.created.localeCompare(b.created) || a.id.localeCompare(b.id))
    .map((r) => ({ refundId: r.id, orderId: order.id, amount: r.amount, currency: r.currency, status: r.status, created: r.created }));
  const problems: string[] = [];
  const counted = rows.filter((r) => r.status === COUNTED);
  if (counted.some((r) => r.currency !== order.currency.toLowerCase())) problems.push("A refund is in another currency than the booking.");
  const total = counted.filter((r) => r.currency === order.currency.toLowerCase()).reduce((n, r) => n + r.amount, 0);
  if (total > order.amount) problems.push("Refunds recorded in Stripe are more than the booking's payment.");
  return { rows, problems };
}

export type RefundState = "none" | "partial" | "full";
/** Net payment of one booking: the verified payment less succeeded refunds in the same currency. */
export function netOfRefunds(order: { amount: number; currency: string }, rows: Pick<RefundRow, "amount" | "currency" | "status">[]) {
  const refunded = rows.filter((r) => r.status === COUNTED && r.currency === order.currency.toLowerCase()).reduce((n, r) => n + r.amount, 0);
  const capped = Math.min(refunded, order.amount);
  const state: RefundState = capped === 0 ? "none" : capped >= order.amount ? "full" : "partial";
  return { paid: order.amount, refunded: capped, net: order.amount - capped, state };
}

/** Stripe's refund object, as the API returns it, to the fields kept. */
export function toStripeRefund(item: Record<string, unknown>): StripeRefund {
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const whole = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0);
  const intent = item.payment_intent;
  return {
    id: text(item.id), amount: whole(item.amount), currency: text(item.currency).toLowerCase(), status: text(item.status),
    created: whole(item.created) ? new Date(whole(item.created) * 1000).toISOString() : "",
    paymentIntent: typeof intent === "string" ? intent : text((intent as Record<string, unknown> | null)?.id),
  };
}
