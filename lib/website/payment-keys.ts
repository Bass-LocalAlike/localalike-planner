import { env } from "cloudflare:workers";
import { decryptValue, encryptValue } from "../secure-value";
import { ContentError } from "./model";
import { paymentMethods, paymentSetup, secretKeyAccepted, type PaymentSetup } from "./stripe";

// Stripe settings for website bookings. There is a set of keys for test mode and one for live mode, and a
// switch that says which is in use: off, test or live. An administrator enters them in the back office; they
// are stored encrypted and never sent back to a browser. A key from the deployment settings
// (STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET), or one saved before the two sets existed, fills the set its
// own prefix names (sk_test_ or sk_live_) when nothing was entered for that set.
export type PaymentMode = "off" | "test" | "live";
export type KeySet = "test" | "live";
type Field = "secretKey" | "webhookSecret" | "publishableKey";
const FIELDS: Field[] = ["secretKey", "webhookSecret", "publishableKey"];
const COLUMN: Record<Field, string> = { secretKey: "secret_key", webhookSecret: "webhook_secret", publishableKey: "publishable_key" };
const rowName = (set: KeySet, field: Field) => `stripe_${set}_${COLUMN[field]}`;
const EARLIER = { secretKey: "stripe_secret_key", webhookSecret: "stripe_webhook_secret" } as const;
const MODE = "stripe_mode";
type Slot = Record<Field, string> & { stored: Record<Field, boolean> };
const emptySlot = (): Slot => ({ secretKey: "", webhookSecret: "", publishableKey: "", stored: { secretKey: false, webhookSecret: false, publishableKey: false } });
const setOf = (key: string): KeySet | null => (/^(?:sk|rk|pk)_(test|live)_/.exec(key)?.[1] as KeySet | undefined) || null;

/** `webhookSecrets` holds the signing secrets of both sets: a payment started in one mode may finish after the switch moved. */
export type StripeKeys = { secretKey: string; webhookSecret: string; stored: { secretKey: boolean; webhookSecret: boolean }; mode: PaymentMode; webhookSecrets: string[]; webhookSets: { set: KeySet; secret: string }[] };
export type SetStatus = PaymentSetup & { publishableKey: "missing" | "invalid" | "set"; stored: Record<Field, boolean> };
/** The first four fields describe the set in use, as before; `mode` is the switch and `sets` describes both. */
export type PaymentStatus = PaymentSetup & { stored: { secretKey: boolean; webhookSecret: boolean }; mode: PaymentMode; sets: Record<KeySet, SetStatus> };
type Config = { mode: PaymentMode; chosen: boolean; test: Slot; live: Slot; off: string[] };

let ready: Promise<void> | null = null;
async function database() {
  if (!env.DB) throw new ContentError("Payment settings storage is unavailable.", 503);
  const db = env.DB;
  ready ||= db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS website_payment_keys (name TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS website_payment_off (trip TEXT PRIMARY KEY,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS website_bank_transfers (payout TEXT PRIMARY KEY,ordered_at TEXT NOT NULL,ordered_by TEXT NOT NULL,amount INTEGER NOT NULL,currency TEXT NOT NULL,mode TEXT NOT NULL)"),
  ]).then(() => undefined).catch((error) => { ready = null; throw error; });
  await ready;
  return db;
}

const slotReady = (slot: Slot) => !!setOf(slot.secretKey) && !!slot.webhookSecret;
// Public pages ask on every render, so the answer is kept briefly. Saving clears it here; other
// running copies of the app pick a change up within the same half minute.
let cache: { at: number; config: Config } | null = null;
async function config(): Promise<Config> {
  if (cache && Date.now() - cache.at < 30_000) return cache.config;
  const found: Config = { mode: "off", chosen: false, test: emptySlot(), live: emptySlot(), off: [] };
  let chosen: PaymentMode | "" = "";
  const earlier = { secretKey: "", webhookSecret: "" };
  try {
    const db = await database();
    const [keys, off] = await Promise.all([db.prepare("SELECT name,value FROM website_payment_keys").all<{ name: string; value: string }>(), db.prepare("SELECT trip FROM website_payment_off").all<{ trip: string }>()]);
    found.off = off.results.map((row) => row.trip);
    const values = new Map<string, string>();
    for (const row of keys.results) { try { values.set(row.name, await decryptValue(row.value)); } catch { /* an unreadable value counts as not entered */ } }
    for (const set of ["test", "live"] as const) for (const field of FIELDS) { const value = values.get(rowName(set, field)); if (value) { found[set][field] = value; found[set].stored[field] = true; } }
    earlier.secretKey = values.get(EARLIER.secretKey) || ""; earlier.webhookSecret = values.get(EARLIER.webhookSecret) || "";
    const mode = values.get(MODE); if (mode === "off" || mode === "test" || mode === "live") chosen = mode;
  } catch { /* storage or decryption unavailable: keep the deployment settings */ }
  // A pair saved before there were two sets, then the deployment's pair, each into the set its secret key names.
  for (const [pair, stored] of [[earlier, true], [{ secretKey: process.env.STRIPE_SECRET_KEY || "", webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "" }, false]] as const) {
    const set = setOf(pair.secretKey);
    if (!set || found[set].secretKey) continue;
    found[set].secretKey = pair.secretKey; found[set].stored.secretKey = stored;
    if (!found[set].webhookSecret && pair.webhookSecret) { found[set].webhookSecret = pair.webhookSecret; found[set].stored.webhookSecret = stored; }
  }
  // Until someone uses the switch, payment works as it did before the switch existed: with whichever set is complete.
  found.mode = chosen || (slotReady(found.live) ? "live" : slotReady(found.test) ? "test" : found.live.secretKey ? "live" : found.test.secretKey ? "test" : "off");
  found.chosen = !!chosen;
  cache = { at: Date.now(), config: found };
  return found;
}
const forget = () => { cache = null; };

export async function stripeKeys(): Promise<StripeKeys> {
  const found = await config(), slot = found.mode === "off" ? emptySlot() : found[found.mode];
  const webhookSecrets = [slot.webhookSecret, found.test.webhookSecret, found.live.webhookSecret].filter((secret, index, all) => secret && all.indexOf(secret) === index);
  // Each signing secret with the mode it belongs to: a notice signed for test mode is never taken as a live one.
  const webhookSets = (["test", "live"] as const).filter((set) => found[set].webhookSecret).map((set) => ({ set, secret: found[set].webhookSecret }));
  return { secretKey: slot.secretKey, webhookSecret: slot.webhookSecret, stored: { secretKey: slot.stored.secretKey, webhookSecret: slot.stored.webhookSecret }, mode: found.mode, webhookSecrets, webhookSets };
}
/** The key that made a Checkout Session (cs_test_ or cs_live_), so it can still be closed or read after the switch moved. */
export async function keyForSession(session: string) { const found = await config(), set = /^cs_(test|live)_/.exec(session)?.[1] as KeySet | undefined; return set ? found[set].secretKey : found.mode === "off" ? "" : found[found.mode].secretKey; }
/** The secret key of one set, whatever the switch says. For reading that mode's money in the back office. */
export const secretKeyOf = async (set: KeySet) => (await config())[set].secretKey;
const setStatus = (slot: Slot): SetStatus => ({ ...paymentSetup({ STRIPE_SECRET_KEY: slot.secretKey, STRIPE_WEBHOOK_SECRET: slot.webhookSecret }), publishableKey: !slot.publishableKey ? "missing" : /^pk_(test|live)_/.test(slot.publishableKey) ? "set" : "invalid", stored: slot.stored });
export const setupOf = (keys: StripeKeys): PaymentSetup & { stored: StripeKeys["stored"] } => ({ ...paymentSetup({ STRIPE_SECRET_KEY: keys.secretKey, STRIPE_WEBHOOK_SECRET: keys.webhookSecret }), stored: keys.stored });
export async function paymentStatus(): Promise<PaymentStatus> {
  const found = await config();
  return { ...setupOf(await stripeKeys()), mode: found.mode, sets: { test: setStatus(found.test), live: setStatus(found.live) } };
}
export const paymentsReady = async () => setupOf(await stripeKeys()).ready;
/** Trips whose online payment was switched off one by one. They show their booking link instead. */
export const paymentOffTrips = async () => (await config()).off;

/** Payment methods switched on in the Stripe account. null when that could not be read. */
export const enabledPaymentMethods = async () => paymentMethods((await stripeKeys()).secretKey);

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const keySet = (value: unknown): KeySet | null => value === "test" || value === "live" ? value : null;
/** Saves whichever keys of one set were sent. A secret key is checked with Stripe before it is stored. */
export async function savePaymentKeys(email: string, input: { set?: unknown; secretKey?: unknown; webhookSecret?: unknown; publishableKey?: unknown }): Promise<PaymentStatus> {
  const values: Record<Field, string> = { secretKey: text(input.secretKey), webhookSecret: text(input.webhookSecret), publishableKey: text(input.publishableKey) };
  const set = keySet(input.set) || setOf(values.secretKey) || setOf(values.publishableKey);
  if (!set) throw new ContentError("Choose test or live keys.");
  if (!FIELDS.some((field) => values[field])) throw new ContentError("Enter at least one key.");
  if (values.secretKey && !new RegExp(`^(sk|rk)_${set}_[A-Za-z0-9]{10,250}$`).test(values.secretKey)) throw new ContentError(`The ${set} secret key should start with sk_${set}_. A publishable key (pk_) will not work here.`);
  if (values.publishableKey && !new RegExp(`^pk_${set}_[A-Za-z0-9]{10,250}$`).test(values.publishableKey)) throw new ContentError(`The ${set} publishable key should start with pk_${set}_.`);
  if (values.webhookSecret && !/^whsec_[A-Za-z0-9+/=_-]{10,250}$/.test(values.webhookSecret)) throw new ContentError("The webhook signing secret should start with whsec_.");
  if (values.secretKey && await secretKeyAccepted(values.secretKey) === false) throw new ContentError("Stripe did not accept this secret key. Copy it again from the Stripe dashboard.");
  const before = await config(), db = await database(), at = new Date().toISOString(), sent = FIELDS.filter((field) => values[field]);
  let sealed: string[], keep = "";
  // Adding keys never moves the switch: the mode in use now is written down first if nobody has chosen one yet.
  try { sealed = await Promise.all(sent.map((field) => encryptValue(values[field]))); if (!before.chosen) keep = await encryptValue(before.mode); }
  catch { throw new ContentError("Secure storage is not set up on this deployment, so keys cannot be saved here.", 503); }
  await db.batch([...sent.map((field, index) => db.prepare("INSERT OR REPLACE INTO website_payment_keys (name,value,updated_at,updated_by) VALUES (?,?,?,?)").bind(rowName(set, field), sealed[index], at, email)), ...(keep ? [db.prepare("INSERT OR IGNORE INTO website_payment_keys (name,value,updated_at,updated_by) VALUES (?,?,?,?)").bind(MODE, keep, at, email)] : [])]);
  forget();
  return paymentStatus();
}
/** Removes the keys of one set that were entered in the back office. Deployment settings, if any, apply again. */
export async function clearPaymentKeys(input: unknown): Promise<PaymentStatus> {
  const set = keySet(input);
  if (!set) throw new ContentError("Choose test or live keys.");
  const found = await config(), db = await database(), names = FIELDS.map((field) => rowName(set, field));
  // A pair saved before there were two sets goes with the set it was filling.
  const values = await db.prepare("SELECT value FROM website_payment_keys WHERE name=?").bind(EARLIER.secretKey).first<{ value: string }>();
  let earlierSet: KeySet | null = null;
  try { earlierSet = values ? setOf(await decryptValue(values.value)) : null; } catch { earlierSet = set; }
  if (earlierSet === set) names.push(EARLIER.secretKey, EARLIER.webhookSecret);
  await db.batch(names.map((name) => db.prepare("DELETE FROM website_payment_keys WHERE name=?").bind(name)));
  forget();
  const status = await paymentStatus();
  // The switch cannot stay on a set that no longer works.
  if (found.mode === set && !status.sets[set].ready) return setPaymentMode("", "off");
  return status;
}
/** Off, test or live. Test and live need that set's secret key and signing secret first. */
export async function setPaymentMode(email: string, input: unknown): Promise<PaymentStatus> {
  const mode = input === "off" ? "off" : keySet(input);
  if (!mode) throw new ContentError("Choose off, test or live.");
  if (mode !== "off" && !slotReady((await config())[mode])) throw new ContentError(`Add the ${mode} secret key and webhook signing secret before switching to ${mode} mode.`);
  let sealed: string;
  try { sealed = await encryptValue(mode); } catch { throw new ContentError("Secure storage is not set up on this deployment, so the switch cannot be saved here.", 503); }
  await (await database()).prepare("INSERT OR REPLACE INTO website_payment_keys (name,value,updated_at,updated_by) VALUES (?,?,?,?)").bind(MODE, sealed, new Date().toISOString(), email).run();
  forget();
  return paymentStatus();
}
/** Online payment for one trip, on or off. */
export async function setTripPayment(email: string, trip: unknown, on: unknown): Promise<string[]> {
  if (typeof trip !== "string" || !/^[a-z0-9][a-z0-9-]{0,119}$/.test(trip) || typeof on !== "boolean") throw new ContentError("Choose a trip.");
  const db = await database();
  if (on) await db.prepare("DELETE FROM website_payment_off WHERE trip=?").bind(trip).run();
  else await db.prepare("INSERT OR REPLACE INTO website_payment_off (trip,updated_at,updated_by) VALUES (?,?,?)").bind(trip, new Date().toISOString(), email).run();
  forget();
  return paymentOffTrips();
}
/** Keeps who ordered a bank transfer from the back office. Stripe holds the transfer itself. */
export async function recordBankTransfer(email: string, mode: KeySet, payout: { id: string; amount: number; currency: string }) {
  await (await database()).prepare("INSERT OR IGNORE INTO website_bank_transfers (payout,ordered_at,ordered_by,amount,currency,mode) VALUES (?,?,?,?,?,?)").bind(payout.id, new Date().toISOString(), email, payout.amount, payout.currency, mode).run();
}
export async function bankTransfersOrdered(mode: KeySet): Promise<Record<string, { by: string; at: string }>> {
  const rows = await (await database()).prepare("SELECT payout,ordered_at,ordered_by FROM website_bank_transfers WHERE mode=? ORDER BY ordered_at DESC LIMIT 100").bind(mode).all<{ payout: string; ordered_at: string; ordered_by: string }>();
  return Object.fromEntries((rows.results || []).map((row) => [row.payout, { by: row.ordered_by, at: row.ordered_at }]));
}
