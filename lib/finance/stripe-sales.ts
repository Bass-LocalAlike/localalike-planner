// The sales report of the Stripe account, kept in our own database. Every payment and refund on the account is copied
// here once, including those taken outside the website (a link made in Stripe, a card terminal, an invoice), and the
// report reads only this copy. Stripe is asked for what is new, never for everything again.
import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { ContentError } from "../website/model";
import { orderTable } from "../website/orders";
import type { KeySet } from "../website/payment-keys";
import { staffSaleTable } from "../website/staff-sales";
import { readLedger, type LedgerLine } from "../website/stripe-money";

export const SOURCES = ["website", "sales", "outside"] as const;
export type Source = (typeof SOURCES)[number];
/** Each read of Stripe is one page of 100 lines; the page asks again while there is more, so no request runs long. */
const PAGES_PER_CALL = 4;
/** Lines from the day before the last read are looked at again, in case Stripe listed one late. */
const OVERLAP = 86400;

async function database() {
  if (!env.DB) throw new ContentError("Report storage is unavailable.", 503);
  const db = env.DB;
  await Promise.all([orderTable(), staffSaleTable()]);
  await oncePerDatabase(db, "stripe_sales", () => db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS stripe_sales (txn TEXT PRIMARY KEY,mode TEXT NOT NULL,kind TEXT NOT NULL,amount INTEGER NOT NULL,fee INTEGER NOT NULL,net INTEGER NOT NULL,currency TEXT NOT NULL,created TEXT NOT NULL,available TEXT NOT NULL,description TEXT NOT NULL,intent TEXT NOT NULL,customer TEXT NOT NULL,email TEXT NOT NULL,phone TEXT NOT NULL,method TEXT NOT NULL)"),
    db.prepare("CREATE INDEX IF NOT EXISTS stripe_sales_day ON stripe_sales(mode,created)"),
    db.prepare("CREATE INDEX IF NOT EXISTS stripe_sales_intent ON stripe_sales(intent)"),
    db.prepare("CREATE TABLE IF NOT EXISTS stripe_sales_sync (mode TEXT PRIMARY KEY,since INTEGER NOT NULL,after TEXT NOT NULL,newest INTEGER NOT NULL,synced_at TEXT NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS stripe_sales_notes (mode TEXT NOT NULL,intent TEXT NOT NULL,trip TEXT NOT NULL,seller TEXT NOT NULL,customer TEXT NOT NULL,note TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(mode,intent))"),
    db.prepare("CREATE INDEX IF NOT EXISTS website_orders_intent ON website_orders(stripe_payment_intent)"),
  ]));
  return db;
}

/** What the report counts: money from customers, and money given back to them. Bank transfers and Stripe's own bills are not sales. */
const SALE = ["charge", "payment"], BACK = ["refund", "payment_refund", "payment_failure_refund", "adjustment"];
const isSale = (line: LedgerLine) => SALE.includes(line.kind) || BACK.includes(line.kind);

type State = { since: number; after: string; newest: number; synced_at: string };
export async function lastSync(mode: KeySet) {
  const row = await (await database()).prepare("SELECT since,after,newest,synced_at FROM stripe_sales_sync WHERE mode=?").bind(mode).first<State>();
  return { at: row?.synced_at || "", unfinished: !!row?.after };
}
/**
 * Copies what is new from Stripe. It remembers where it stopped, so a first copy of a long history, or one that was cut
 * off, goes on from there. `more`: call again.
 */
export async function syncSales(mode: KeySet, key: string): Promise<{ added: number; more: boolean }> {
  const db = await database();
  let state = (await db.prepare("SELECT since,after,newest,synced_at FROM stripe_sales_sync WHERE mode=?").bind(mode).first<State>()) || { since: 0, after: "", newest: 0, synced_at: "" }, added = 0;
  for (let page = 0; page < PAGES_PER_CALL; page++) {
    const { lines, more } = await readLedger(key, { since: state.since, after: state.after });
    // The list starts at the newest line, so the first page says how far this read reaches.
    const newest = Math.max(state.newest, ...lines.map((line) => line.at)), last = lines.at(-1)?.id || "";
    state = more && last ? { ...state, after: last, newest } : { since: Math.max(0, newest - OVERLAP), after: "", newest, synced_at: new Date().toISOString() };
    const results = await db.batch([
      ...lines.filter(isSale).map((line) => db.prepare("INSERT OR IGNORE INTO stripe_sales (txn,mode,kind,amount,fee,net,currency,created,available,description,intent,customer,email,phone,method) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .bind(line.id, mode, line.kind, line.amount, line.fee, line.net, line.currency, line.created, line.available, line.description, line.paymentIntent, line.customer, line.email, line.phone, line.method)),
      db.prepare("INSERT OR REPLACE INTO stripe_sales_sync (mode,since,after,newest,synced_at) VALUES (?,?,?,?,?)").bind(mode, state.since, state.after, state.newest, state.synced_at),
    ]);
    added += results.slice(0, -1).reduce((sum, result) => sum + (Number(result.meta.changes) || 0), 0);
    if (!state.after) return { added, more: false };
  }
  return { added, more: true };
}

export type Filter = { mode: KeySet; from: string; to: string; source: Source | "all"; q: string };
const day = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "");
export const readFilter = (query: URLSearchParams, mode: KeySet): Filter => ({ mode, from: day(query.get("from")), to: day(query.get("to")), source: SOURCES.find((item) => item === query.get("source")) || "all", q: (query.get("q") || "").trim().toLowerCase().slice(0, 80) });

// A refund follows its payment: both carry the payment's intent, so both land on the same booking, seller and source.
const FROM = `FROM stripe_sales s LEFT JOIN website_orders o ON s.intent<>'' AND o.stripe_payment_intent=s.intent LEFT JOIN staff_sales f ON f.order_id=o.id LEFT JOIN stripe_sales_notes n ON n.mode=s.mode AND n.intent=s.intent AND s.intent<>''`;
const SOURCE = "CASE WHEN f.order_id IS NOT NULL THEN 'sales' WHEN o.id IS NOT NULL THEN 'website' ELSE 'outside' END";
const SELLER = "CASE WHEN f.order_id IS NOT NULL THEN CASE f.seller_name WHEN '' THEN f.seller ELSE f.seller_name END WHEN o.id IS NOT NULL THEN '' ELSE coalesce(n.seller,'') END";
/** Dates are Bangkok days. */
function where(filter: Filter) {
  const parts = ["s.mode=?"], values: string[] = [filter.mode];
  if (filter.from) { parts.push("s.created>=?"); values.push(new Date(filter.from + "T00:00:00+07:00").toISOString()); }
  if (filter.to) { parts.push("s.created<?"); values.push(new Date(Date.parse(filter.to + "T00:00:00+07:00") + 86400_000).toISOString()); }
  if (filter.source !== "all") { parts.push(`${SOURCE}=?`); values.push(filter.source); }
  if (filter.q) { parts.push(`instr(lower(coalesce(o.id,'')||' '||coalesce(o.customer_name,'')||' '||coalesce(o.trip_title,'')||' '||coalesce(f.company,'')||' '||s.customer||' '||s.email||' '||s.description||' '||s.intent||' '||coalesce(n.trip,'')||' '||coalesce(n.customer,'')||' '||${SELLER}),?)>0`); values.push(filter.q); }
  return { sql: parts.join(" AND "), values };
}
const inList = (kinds: string[]) => kinds.map((kind) => `'${kind}'`).join(",");
const SUMS = `s.currency AS currency,sum(CASE WHEN s.kind IN (${inList(SALE)}) THEN 1 ELSE 0 END) AS sales,sum(CASE WHEN s.kind IN (${inList(SALE)}) THEN s.amount ELSE 0 END) AS paid,sum(CASE WHEN s.kind IN (${inList(BACK)}) THEN s.amount ELSE 0 END) AS refunded,sum(s.fee) AS fee,sum(s.net) AS net`;
export type Sums = { currency: string; sales: number; paid: number; refunded: number; fee: number; net: number };
export type SaleRow = { txn: string; kind: string; amount: number; fee: number; net: number; currency: string; created: string; description: string; intent: string; method: string; source: Source; order: string; trip: string; seller: string; customer: string; company: string; email: string; phone: string; note: string };
const ROW = `s.txn,s.kind,s.amount,s.fee,s.net,s.currency,s.created,s.description,s.intent,s.method,${SOURCE} AS source,coalesce(o.id,'') AS "order",coalesce(o.trip_title,n.trip,'') AS trip,${SELLER} AS seller,
  coalesce(nullif(o.customer_name,''),nullif(n.customer,''),s.customer) AS customer,coalesce(f.company,'') AS company,coalesce(nullif(o.customer_email,''),s.email) AS email,coalesce(nullif(o.customer_phone,''),s.phone) AS phone,coalesce(n.note,'') AS note`;

export const PAGE = 50;
export async function salesReport(filter: Filter, page: number) {
  const db = await database(), { sql, values } = where(filter), at = Math.max(0, Math.trunc(page) || 0);
  const ask = <T,>(query: string, ...more: unknown[]) => db.prepare(query).bind(...values, ...more).all<T>().then((reply) => reply.results || []);
  const [rows, totals, months, sellers, count] = await Promise.all([
    ask<SaleRow>(`SELECT ${ROW} ${FROM} WHERE ${sql} ORDER BY s.created DESC,s.txn DESC LIMIT ${PAGE} OFFSET ?`, at * PAGE),
    ask<Sums>(`SELECT ${SUMS} ${FROM} WHERE ${sql} GROUP BY s.currency ORDER BY paid DESC`),
    ask<Sums & { month: string }>(`SELECT strftime('%Y-%m',s.created,'+7 hours') AS month,${SUMS} ${FROM} WHERE ${sql} GROUP BY 1,s.currency ORDER BY month DESC LIMIT 60`),
    ask<Sums & { seller: string; source: Source }>(`SELECT ${SELLER} AS seller,${SOURCE} AS source,${SUMS} ${FROM} WHERE ${sql} GROUP BY 1,2,s.currency ORDER BY paid DESC LIMIT 100`),
    ask<{ n: number }>(`SELECT count(*) AS n ${FROM} WHERE ${sql}`),
  ]);
  return { rows, totals, months, sellers, total: count[0]?.n || 0, page: at };
}

/** A cell that starts like a formula would run in Excel, and a customer can type their own name, so it gets a mark in front. */
const cell = (value: unknown) => { const text = String(value ?? ""); return '"' + (typeof value === "string" && /^[\s]*[=+\-@]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"'; };
const CSV_LIMIT = 20_000;
export async function salesCsv(filter: Filter) {
  const db = await database(), { sql, values } = where(filter);
  const rows = (await db.prepare(`SELECT ${ROW} ${FROM} WHERE ${sql} ORDER BY s.created DESC,s.txn DESC LIMIT ${CSV_LIMIT}`).bind(...values).all<SaleRow>()).results || [];
  const head = ["Date (Bangkok)", "Kind", "Source", "Amount", "Fee", "Net", "Currency", "Customer", "Company", "Email", "Phone", "Trip", "Seller", "Booking", "Paid with", "Description", "Note", "Stripe payment"];
  const bangkok = (iso: string) => new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 16).replace("T", " ");
  const lines = rows.map((r) => [bangkok(r.created), SALE.includes(r.kind) ? "Payment" : r.kind === "adjustment" ? "Adjustment" : "Refund", r.source, r.amount / 100, r.fee / 100, r.net / 100, r.currency.toUpperCase(), r.customer, r.company, r.email, r.phone, r.trip, r.seller, r.order, r.method, r.description, r.note, r.intent]);
  return "\uFEFF" + [head, ...lines].map((line) => line.map(cell).join(",")).join("\r\n");
}

/** Which trip, seller and customer a payment outside the website was for: Stripe does not know, so Finance writes it once. */
export async function noteSale(actor: string, mode: KeySet, input: { intent?: unknown; trip?: unknown; seller?: unknown; customer?: unknown; note?: unknown }) {
  const db = await database(), intent = String(input.intent || ""), text = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
  if (!/^pi_[A-Za-z0-9_]{6,120}$/.test(intent) || !(await db.prepare("SELECT 1 AS one FROM stripe_sales WHERE mode=? AND intent=?").bind(mode, intent).first())) throw new ContentError("This payment was not found.", 404);
  if (await db.prepare("SELECT 1 AS one FROM website_orders WHERE stripe_payment_intent=?").bind(intent).first()) throw new ContentError("This payment belongs to a booking. Change the booking instead.", 409);
  await db.prepare("INSERT OR REPLACE INTO stripe_sales_notes (mode,intent,trip,seller,customer,note,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,?)").bind(mode, intent, text(input.trip, 160), text(input.seller, 80), text(input.customer, 160), text(input.note, 500), actor, new Date().toISOString()).run();
}
