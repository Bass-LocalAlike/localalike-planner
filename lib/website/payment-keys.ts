import { env } from "cloudflare:workers";
import { decryptValue, encryptValue } from "../secure-value";
import { ContentError } from "./model";
import { paymentMethods, paymentSetup, secretKeyAccepted, type PaymentSetup } from "./stripe";

// Stripe keys for website bookings. An administrator can enter them in Planner; they are stored
// encrypted and are never sent back to a browser. Deployment settings (STRIPE_SECRET_KEY and
// STRIPE_WEBHOOK_SECRET) are used for any key that has not been entered here.
const NAMES = { secretKey: "stripe_secret_key", webhookSecret: "stripe_webhook_secret" } as const;
type Field = keyof typeof NAMES;
const FIELDS: Field[] = ["secretKey", "webhookSecret"];
export type StripeKeys = { secretKey: string; webhookSecret: string; stored: Record<Field, boolean> };
export type PaymentStatus = PaymentSetup & { stored: Record<Field, boolean> };

let ready: Promise<void> | null = null;
async function database() {
  if (!env.DB) throw new ContentError("Payment settings storage is unavailable.", 503);
  const db = env.DB;
  ready ||= db.prepare("CREATE TABLE IF NOT EXISTS website_payment_keys (name TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL)").run().then(() => undefined).catch((error) => { ready = null; throw error; });
  await ready;
  return db;
}

// Public pages ask on every render, so the answer is kept briefly. Saving clears it here; other
// running copies of the app pick a change up within the same half minute.
let cache: { at: number; keys: StripeKeys } | null = null;
export async function stripeKeys(): Promise<StripeKeys> {
  if (cache && Date.now() - cache.at < 30_000) return cache.keys;
  const keys: StripeKeys = { secretKey: process.env.STRIPE_SECRET_KEY || "", webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "", stored: { secretKey: false, webhookSecret: false } };
  try {
    const rows = (await (await database()).prepare("SELECT name,value FROM website_payment_keys").all<{ name: string; value: string }>()).results;
    for (const field of FIELDS) {
      const row = rows.find((item) => item.name === NAMES[field]);
      if (!row) continue;
      keys[field] = await decryptValue(row.value);
      keys.stored[field] = true;
    }
  } catch { /* storage or decryption unavailable: keep the deployment settings */ }
  cache = { at: Date.now(), keys };
  return keys;
}
export const setupOf = (keys: StripeKeys): PaymentStatus => ({ ...paymentSetup({ STRIPE_SECRET_KEY: keys.secretKey, STRIPE_WEBHOOK_SECRET: keys.webhookSecret }), stored: keys.stored });
export const paymentsReady = async () => setupOf(await stripeKeys()).ready;

/** Payment methods switched on in the Stripe account. null when that could not be read. */
export const enabledPaymentMethods = async () => paymentMethods((await stripeKeys()).secretKey);

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
/** Saves whichever keys were sent. A secret key is checked with Stripe before it is stored. */
export async function savePaymentKeys(email: string, input: { secretKey?: unknown; webhookSecret?: unknown }): Promise<PaymentStatus> {
  const values: Record<Field, string> = { secretKey: text(input.secretKey), webhookSecret: text(input.webhookSecret) };
  if (!values.secretKey && !values.webhookSecret) throw new ContentError("Enter at least one key.");
  if (values.secretKey && !/^(sk|rk)_(test|live)_[A-Za-z0-9]{10,250}$/.test(values.secretKey)) throw new ContentError("The secret key should start with sk_test_ or sk_live_. A publishable key (pk_) will not work.");
  if (values.webhookSecret && !/^whsec_[A-Za-z0-9+/=_-]{10,250}$/.test(values.webhookSecret)) throw new ContentError("The webhook signing secret should start with whsec_.");
  if (values.secretKey && await secretKeyAccepted(values.secretKey) === false) throw new ContentError("Stripe did not accept this secret key. Copy it again from the Stripe dashboard.");
  const db = await database(), at = new Date().toISOString(), sent = FIELDS.filter((field) => values[field]);
  let sealed: string[];
  try { sealed = await Promise.all(sent.map((field) => encryptValue(values[field]))); }
  catch { throw new ContentError("Secure storage is not set up on this deployment, so keys cannot be saved here.", 503); }
  await db.batch(sent.map((field, index) => db.prepare("INSERT OR REPLACE INTO website_payment_keys (name,value,updated_at,updated_by) VALUES (?,?,?,?)").bind(NAMES[field], sealed[index], at, email)));
  cache = null;
  return setupOf(await stripeKeys());
}
/** Removes the keys entered in Planner. Deployment settings, if any, apply again. */
export async function clearPaymentKeys(): Promise<PaymentStatus> {
  await (await database()).prepare("DELETE FROM website_payment_keys").run();
  cache = null;
  return setupOf(await stripeKeys());
}
