import "server-only";
import { env } from "cloudflare:workers";
import { reconcile, toStripeRefund, type RefundRow } from "./refund-model";

type Db = D1Database;
const SCHEMA = "CREATE TABLE IF NOT EXISTS booking_refunds (refund_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, status TEXT NOT NULL, created TEXT NOT NULL, checked_at TEXT NOT NULL, checked_by TEXT NOT NULL)";

/** Creates the refunds table on first use (migration M-2026-12-26-05). */
export async function refundTable(db: Db = env.DB!) {
  await db.prepare(SCHEMA).run();
  await db.prepare("CREATE INDEX IF NOT EXISTS booking_refunds_order ON booking_refunds(order_id)").run();
  return db;
}

type OrderRow = { id: string; amount: number; currency: string; stripe_session: string; stripe_payment_intent: string };
export type ReadRefunds = (key: string, intent: string) => Promise<Record<string, unknown>[]>;
export type KeyFor = (session: string) => Promise<string>;

/**
 * Records Stripe's current refunds of one booking. Idempotent: upserts by Stripe refund id, so a repeat, a duplicate
 * event or events out of order leave the same rows. Reads Stripe only; never creates a refund or moves money.
 */
export async function syncOrderRefunds(orderId: string, actor: string, deps: { readRefunds: ReadRefunds; keyFor: KeyFor }, db: Db = env.DB!) {
  await refundTable(db);
  const order = await db.prepare("SELECT id, amount, currency, stripe_session, stripe_payment_intent FROM website_orders WHERE id=? AND payment IN ('paid','review')").bind(orderId).first<OrderRow>();
  if (!order) return { orderId, rows: [] as RefundRow[], problems: ["Only a paid booking can have refunds."], skipped: true };
  if (!order.stripe_payment_intent) return { orderId, rows: [] as RefundRow[], problems: ["This booking has no Stripe payment to check."], skipped: true };
  const raw = await deps.readRefunds(await deps.keyFor(order.stripe_session), order.stripe_payment_intent);
  const { rows, problems } = reconcile({ id: order.id, amount: order.amount, currency: order.currency, paymentIntent: order.stripe_payment_intent }, raw.map(toStripeRefund));
  const at = new Date().toISOString();
  if (rows.length) await db.batch(rows.map((r) => db.prepare(
    "INSERT INTO booking_refunds (refund_id, order_id, amount, currency, status, created, checked_at, checked_by) VALUES (?,?,?,?,?,?,?,?) " +
    // A refund id belongs to one booking for ever; its amount, currency and status follow Stripe's current record.
    "ON CONFLICT(refund_id) DO UPDATE SET amount=excluded.amount, currency=excluded.currency, status=excluded.status, created=excluded.created, checked_at=excluded.checked_at, checked_by=excluded.checked_by WHERE booking_refunds.order_id=excluded.order_id",
  ).bind(r.refundId, r.orderId, r.amount, r.currency, r.status, r.created, at, actor)));
  return { orderId, rows, problems, skipped: false };
}

/** Paid Stripe bookings to check, oldest check first, so repeated runs work through every booking. */
export async function ordersToCheck(limit: number, db: Db = env.DB!) {
  await refundTable(db);
  const rows = await db.prepare("SELECT o.id FROM website_orders o WHERE o.payment IN ('paid','review') AND o.stripe_payment_intent<>'' ORDER BY (SELECT max(checked_at) FROM booking_refunds b WHERE b.order_id=o.id) IS NOT NULL, o.paid_at LIMIT ?").bind(limit).all<{ id: string }>();
  return (rows.results || []).map((r) => r.id);
}

/** Recorded refunds of the given bookings, by booking. Missing table: none recorded. */
export async function refundsFor(orderIds: string[], db: Db = env.DB!): Promise<Map<string, RefundRow[]>> {
  const out = new Map<string, RefundRow[]>();
  if (!orderIds.length) return out;
  await refundTable(db);
  for (let i = 0; i < orderIds.length; i += 90) {
    const part = orderIds.slice(i, i + 90);
    const rows = await db.prepare(`SELECT refund_id, order_id, amount, currency, status, created FROM booking_refunds WHERE order_id IN (${part.map(() => "?").join(",")})`).bind(...part).all<{ refund_id: string; order_id: string; amount: number; currency: string; status: string; created: string }>();
    for (const r of rows.results || []) {
      if (!out.has(r.order_id)) out.set(r.order_id, []);
      out.get(r.order_id)!.push({ refundId: r.refund_id, orderId: r.order_id, amount: r.amount, currency: r.currency, status: r.status, created: r.created });
    }
  }
  return out;
}
