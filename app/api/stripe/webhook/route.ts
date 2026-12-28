import { applyPaymentEvent, validOrderId, type PaymentEvent } from "@/lib/website/orders";
import { verifyWebhook } from "@/lib/website/stripe";
import { keyForSession, stripeKeys } from "@/lib/website/payment-keys";
import { ordersByIntent } from "@/lib/website/orders";
import { syncOrderRefunds } from "@/lib/finance/refunds";
import { readRefunds } from "@/lib/website/stripe-money";

const REFUND_EVENTS = new Set(["charge.refunded", "charge.refund.updated", "refund.created", "refund.updated", "refund.failed"]);

export const dynamic = "force-dynamic";
const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const OUTCOMES: Record<string, PaymentEvent["outcome"]> = { "checkout.session.async_payment_succeeded": "paid", "checkout.session.async_payment_failed": "failed", "checkout.session.expired": "expired" };

/**
 * Stripe calls this when a website booking is paid, fails or expires. Only requests carrying a
 * valid signature for the webhook signing secret are acted on. Stripe sends every endpoint all of the
 * account's events, so payments taken elsewhere (the earlier website, payment links) arrive here too: they
 * were not made by this website's payment page and are answered 200 without touching any booking. A storage failure answers 503 so that
 * Stripe retries; everything else that is signed answers 200.
 */
export async function POST(request: Request) {
  // A payment started in one mode may finish after the switch moved, so the secret of either mode is accepted,
  // but each only for its own mode: a notice signed with the test secret must say it is a test notice.
  const keys = await stripeKeys(), sets = keys.webhookSets;
  if (!sets.length) return reply(503, { error: "Webhook is not configured." });
  const raw = await request.text();
  const signature = request.headers.get("stripe-signature"), now = Math.floor(Date.now() / 1000);
  const signedFor = new Set<string>();
  if (raw.length <= 500_000) for (const { set, secret } of sets) if (await verifyWebhook(raw, signature, secret, now)) signedFor.add(set);
  if (!signedFor.size) return reply(400, { error: "Invalid signature." });
  let event: { type?: unknown; livemode?: unknown; data?: { object?: Record<string, unknown> } };
  try { event = JSON.parse(raw); } catch { return reply(400, { error: "Invalid payload." }); }
  const mode = event.livemode === true ? "live" : event.livemode === false ? "test" : "";
  if (!mode || !signedFor.has(mode)) return reply(400, { error: "This notice does not belong to the mode of its signing secret." });
  const type = typeof event.type === "string" ? event.type : "", session = event.data?.object;
  // A refund made in Stripe: record Stripe's current refunds of that booking (the event itself is not trusted for
  // amounts, so late or out-of-order events cannot leave a wrong state). Nothing is refunded or paid here.
  if (session && REFUND_EVENTS.has(type)) {
    const intent = typeof session.payment_intent === "string" ? session.payment_intent : "";
    if (!/^pi_[A-Za-z0-9_]{6,120}$/.test(intent)) return reply(200, { received: true, ignored: true });
    try {
      const order = (await ordersByIntent([intent]))[intent];
      if (!order) return reply(200, { received: true, ignored: true });
      const result = await syncOrderRefunds(order.id, "stripe-webhook", { readRefunds, keyFor: keyForSession });
      return reply(200, { received: true, refunds: result.rows.length });
    } catch { return reply(503, { error: "Refunds could not be recorded." }); }
  }
  if (!session || !type.startsWith("checkout.session.")) return reply(200, { received: true, ignored: true });
  // "completed" only means paid when the payment has actually settled; delayed methods settle later.
  const outcome = type === "checkout.session.completed" ? (session.payment_status === "paid" ? "paid" : null) : OUTCOMES[type] || null;
  // Only a payment page this website made counts: createCheckoutSession writes the booking number in both places.
  // A payment link, or anything else on the account, cannot carry both, and its id names the mode it was made in.
  const metadata = session.metadata as Record<string, unknown> | null | undefined, orderId = session.client_reference_id;
  if (!outcome || !validOrderId(orderId) || metadata?.order_id !== orderId || typeof session.id !== "string" || !session.id.startsWith(`cs_${mode}_`)) return reply(200, { received: true, ignored: true });
  const details = (session.customer_details || {}) as Record<string, unknown>, known = (name: string) => (typeof details[name] === "string" ? (details[name] as string) : "");
  try {
    const state = await applyPaymentEvent({ customer: { name: known("name"), email: known("email") || (typeof session.customer_email === "string" ? session.customer_email : ""), phone: known("phone") }, orderId, session: session.id, outcome, amount: Number(session.amount_total), currency: String(session.currency || ""), paymentIntent: typeof session.payment_intent === "string" ? session.payment_intent : "", mode, siteMode: keys.mode });
    return reply(200, { received: true, state });
  } catch { return reply(503, { error: "Booking storage is unavailable." }); }
}
