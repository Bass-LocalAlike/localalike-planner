// Minimal Stripe client for website bookings: create a Checkout Session and verify webhooks.
// Uses fetch and Web Crypto only, so it runs on both the Vercel and Cloudflare builds.
// Keys are passed in by the caller; lib/website/payment-keys.ts reads them from Planner or the deployment.

export class StripeError extends Error { constructor(message: string, public status = 502) { super(message); } }
const validKey = (key: string) => /^(sk|rk)_(test|live)_/.test(key);
/** Asks Stripe whether a secret key is real. false only when Stripe rejects it; null when that could not be determined. */
export async function secretKeyAccepted(key: string): Promise<boolean | null> {
  try {
    const response = await fetch("https://api.stripe.com/v1/balance", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10000) });
    return response.status === 401 ? false : response.ok ? true : null; // a restricted key may not read the balance
  } catch { return null; }
}

export type PaymentSetup = { secretKey: "missing" | "invalid" | "test" | "live"; webhookSecret: "missing" | "invalid" | "set"; ready: boolean };
/** What staff see about the two settings. Reports only whether each is present and well formed, never its value. */
export function paymentSetup(env: Record<string, string | undefined> = process.env): PaymentSetup {
  const key = env.STRIPE_SECRET_KEY || "", hook = env.STRIPE_WEBHOOK_SECRET || "", mode = /^(?:sk|rk)_(test|live)_/.exec(key)?.[1] as "test" | "live" | undefined;
  return { secretKey: !key ? "missing" : mode || "invalid", webhookSecret: !hook ? "missing" : hook.startsWith("whsec_") ? "set" : "invalid", ready: !!mode && !!hook };
}

/** Names of the payment methods switched on in Stripe's default configuration. null when the reply is not usable. */
export function enabledMethods(body: unknown): string[] | null {
  const list = (body as { data?: unknown } | null)?.data;
  if (!Array.isArray(list)) return null;
  const config = (list as Record<string, unknown>[]).find((item) => item?.is_default === true && item.active === true && !item.application);
  if (!config) return null;
  return Object.entries(config).filter(([, value]) => {
    const method = value as { available?: unknown; display_preference?: { value?: unknown } } | null;
    return !!method && typeof method === "object" && method.available === true && method.display_preference?.value === "on";
  }).map(([name]) => name);
}
/** Reads the account's payment method settings. null when Stripe cannot be reached or the key may not read them. */
export async function paymentMethods(key: string): Promise<string[] | null> {
  if (!validKey(key)) return null;
  try {
    const response = await fetch("https://api.stripe.com/v1/payment_method_configurations?limit=100", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10000) });
    return response.ok ? enabledMethods(await response.json()) : null;
  } catch { return null; }
}

export type CheckoutInput = { orderId: string; attempt?: string; name: string; description: string; unitAmount: number; quantity: number; currency: string; email?: string; askPhone?: boolean; successUrl: string; cancelUrl: string; /** The booking is cancelled at this time (milliseconds) if it is not paid. */ payBy?: number };
/**
 * When Stripe closes a payment page by itself. It allows no less than 30 minutes, so the 10-minute limit of a website
 * booking (unpaid-rule.ts) is ours: the page is closed early when the booking is cancelled.
 */
export const PAGE_MINUTES = 35;
/**
 * Form body for POST /v1/checkout/sessions. Separate from the request so it can be tested.
 * payment_method_types is left out on purpose: Stripe then offers the methods that are switched on
 * in its dashboard and fit the payment (cards, PromptPay, wallets). Manual capture or
 * setup_future_usage would remove PromptPay, so neither is set.
 */
export function checkoutParams(input: CheckoutInput) {
  const params = new URLSearchParams();
  params.set("mode", "payment");
  params.set("expires_at", String(Math.floor(Date.now() / 1000) + PAGE_MINUTES * 60));
  if (input.payBy) {
    const time = new Date(input.payBy + 7 * 3600_000).toISOString().slice(11, 16);
    params.set("custom_text[submit][message]", `Please pay by ${time} (Thailand time). After that, this booking is cancelled. · กรุณาชำระเงินก่อนเวลา ${time} น. หลังจากนั้นการจองนี้จะถูกยกเลิก`);
  }
  params.set("success_url", input.successUrl);
  params.set("cancel_url", input.cancelUrl);
  params.set("client_reference_id", input.orderId);
  // Without a known customer, Stripe asks for the email itself; the phone number lets the team follow up.
  if (input.email) params.set("customer_email", input.email);
  if (input.askPhone) params.set("phone_number_collection[enabled]", "true");
  params.set("metadata[order_id]", input.orderId);
  params.set("payment_intent_data[metadata][order_id]", input.orderId);
  params.set("payment_intent_data[description]", `${input.orderId} ${input.name}`.slice(0, 500));
  params.set("line_items[0][quantity]", String(input.quantity));
  params.set("line_items[0][price_data][currency]", input.currency);
  params.set("line_items[0][price_data][unit_amount]", String(input.unitAmount));
  params.set("line_items[0][price_data][product_data][name]", input.name.slice(0, 250));
  if (input.description) params.set("line_items[0][price_data][product_data][description]", input.description.slice(0, 500));
  return params;
}
export async function createCheckoutSession(input: CheckoutInput, key: string): Promise<{ id: string; url: string }> {
  if (!validKey(key)) throw new StripeError("Online payment is not set up yet.", 503);
  let response: Response;
  try {
    // The order id doubles as the idempotency key: a retried request cannot create a second session.
    response = await fetch("https://api.stripe.com/v1/checkout/sessions", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": `checkout-${input.orderId}${input.attempt ? "-" + input.attempt : ""}` }, body: checkoutParams(input), signal: AbortSignal.timeout(15000) });
  } catch { throw new StripeError("The payment service could not be reached."); }
  const body = await response.json().catch(() => null) as { id?: unknown; url?: unknown } | null;
  if (!response.ok || typeof body?.id !== "string" || typeof body.url !== "string" || !body.url.startsWith("https://")) throw new StripeError("The payment page could not be opened.");
  return { id: body.id, url: body.url };
}

/**
 * Closes an unpaid payment page so it can no longer take money. "closed" only when Stripe says so;
 * "paid" when the customer has finished paying, even if the bank has not settled it yet.
 */
export async function closeCheckoutSession(session: string, key: string): Promise<"closed" | "paid" | "unknown"> {
  if (!validKey(key) || !/^cs_\w+$/.test(session)) return "unknown";
  const url = "https://api.stripe.com/v1/checkout/sessions/" + session, headers = { Authorization: `Bearer ${key}` };
  try {
    const closing = await fetch(url + "/expire", { method: "POST", headers, signal: AbortSignal.timeout(10000) });
    // Stripe refuses when the page is already closed or finished, so ask which one it is.
    const answer = closing.ok ? closing : await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    const status = answer.ok ? ((await answer.json()) as { status?: unknown }).status : "";
    return status === "expired" ? "closed" : status === "complete" ? "paid" : "unknown";
  } catch { return "unknown"; }
}

const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
function sameText(a: string, b: string) { if (a.length !== b.length) return false; let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i); return diff === 0; }
export async function signPayload(secret: string, timestamp: number, rawBody: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${rawBody}`)));
}
/** Checks the Stripe-Signature header against the exact request body. Five-minute tolerance. */
export async function verifyWebhook(rawBody: string, header: string | null, secret: string, nowSeconds: number, toleranceSeconds = 300) {
  if (!header || !secret) return false;
  const parts = header.split(",").map((part) => part.trim().split("=")), timestamp = Number(parts.find(([name]) => name === "t")?.[1]);
  const signatures = parts.filter(([name]) => name === "v1").map(([, value]) => value || "");
  if (!Number.isSafeInteger(timestamp) || !signatures.length || Math.abs(nowSeconds - timestamp) > toleranceSeconds) return false;
  const expected = await signPayload(secret, timestamp, rawBody);
  return signatures.some((signature) => sameText(signature, expected));
}
