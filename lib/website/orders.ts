import { env } from "cloudflare:workers";
import { LIST_PAGE_SIZE, pageWindow } from "../list-pager";
import { ContentError, type ChildDetail, type Quote } from "./model";
import { confirmBooking, releaseBooking } from "../promotions/store";
import { ensureAttributionColumn, readAttribution, storeAttribution, type Attribution } from "../performance/attribution";
import { staffSaleTable } from "./staff-sales";

// Website bookings. Payment state is written only by the checkout route and the Stripe webhook;
// staff can change the handling state and their note, never the amount or payment state.
// "contract": a partner with an approved contract confirmed it and pays later (lib/partner-api). It holds its seats like
// a paid booking, but no money has been received: every total of money received must leave it out.
export const PAYMENT_STATES = ["pending", "paid", "failed", "expired", "review", "contract"] as const;
export const HANDLING_STATES = ["new", "contacted", "confirmed", "cancelled"] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];
export type HandlingState = (typeof HANDLING_STATES)[number];
export type Order = { id: string; createdAt: string; updatedAt: string; payment: PaymentState; handling: HandlingState; tripSlug: string; tripTitle: string; optionLabel: string; travelDate: string; quantity: number; unitAmount: number; amount: number; currency: string; customerName: string; customerEmail: string; customerPhone: string; customerNote: string; stripeSession: string; stripePaymentIntent: string; paidAt: string; staffNote: string; handledBy: string; revision: number; attribution: Attribution | null; children: ChildDetail[] };
type Row = { id: string; created_at: string; updated_at: string; payment: string; handling: string; trip_slug: string; trip_title: string; option_label: string; travel_date: string; quantity: number; unit_amount: number; amount: number; currency: string; customer_name: string; customer_email: string; customer_phone: string; customer_note: string; stripe_session: string; stripe_payment_intent: string; paid_at: string; staff_note: string; handled_by: string; revision: number; attribution: string; children: string };
const COLUMNS = "id,created_at,updated_at,payment,handling,trip_slug,trip_title,option_label,travel_date,quantity,unit_amount,amount,currency,customer_name,customer_email,customer_phone,customer_note,stripe_session,stripe_payment_intent,paid_at,staff_note,handled_by,revision,attribution,children";
function readChildren(stored: string | null | undefined): ChildDetail[] {
  if (!stored) return [];
  try { const list = JSON.parse(stored) as unknown; return Array.isArray(list) ? list.filter((c): c is ChildDetail => !!c && typeof c.type === "string" && typeof c.born === "string" && typeof c.age === "number") : []; } catch { return []; }
}
const toOrder = (row: Row): Order => ({ id: row.id, createdAt: row.created_at, updatedAt: row.updated_at, payment: row.payment as PaymentState, handling: row.handling as HandlingState, tripSlug: row.trip_slug, tripTitle: row.trip_title, optionLabel: row.option_label, travelDate: row.travel_date, quantity: row.quantity, unitAmount: row.unit_amount, amount: row.amount, currency: row.currency, customerName: row.customer_name, customerEmail: row.customer_email, customerPhone: row.customer_phone, customerNote: row.customer_note, stripeSession: row.stripe_session, stripePaymentIntent: row.stripe_payment_intent, paidAt: row.paid_at, staffNote: row.staff_note, handledBy: row.handled_by, revision: row.revision, attribution: readAttribution(row.attribution), children: readChildren(row.children) });

let ready: Promise<void> | null = null;
export async function database() {
  if (!env.DB) throw new ContentError("Booking storage is unavailable.", 503);
  const db = env.DB;
  ready ||= (async () => {
    await db.prepare("CREATE TABLE IF NOT EXISTS website_orders (id TEXT PRIMARY KEY,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,payment TEXT NOT NULL,handling TEXT NOT NULL,trip_slug TEXT NOT NULL,trip_title TEXT NOT NULL,option_label TEXT NOT NULL,travel_date TEXT NOT NULL,quantity INTEGER NOT NULL,unit_amount INTEGER NOT NULL,amount INTEGER NOT NULL,currency TEXT NOT NULL,customer_name TEXT NOT NULL,customer_email TEXT NOT NULL,customer_phone TEXT NOT NULL,customer_note TEXT NOT NULL,stripe_session TEXT NOT NULL DEFAULT '',stripe_payment_intent TEXT NOT NULL DEFAULT '',paid_at TEXT NOT NULL DEFAULT '',staff_note TEXT NOT NULL DEFAULT '',handled_by TEXT NOT NULL DEFAULT '',revision INTEGER NOT NULL DEFAULT 0)").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS website_orders_created ON website_orders (created_at)").run();
    // Who opened a payment page from the team's link, kept until that page is paid (lib/website/pay-links.ts).
    await db.prepare("CREATE TABLE IF NOT EXISTS website_pay_devices (session TEXT PRIMARY KEY,order_id TEXT NOT NULL,profile TEXT NOT NULL,created INTEGER NOT NULL)").run();
    // The trips of a booking of several trips: counting seats reads them (held, below).
    await staffSaleTable();
    // The campaign the booking was made from (lib/performance/attribution.ts). Added to tables made before it existed.
    await ensureAttributionColumn(db, "website_orders");
    // The children on a booking by traveller type: date of birth and age on the travel day. Added to tables made before it existed.
    if (!(await db.prepare("PRAGMA table_info(website_orders)").all<{ name: string }>()).results.some((column) => column.name === "children")) {
      try { await db.prepare("ALTER TABLE website_orders ADD COLUMN children TEXT NOT NULL DEFAULT ''").run(); }
      catch (error) { if (!/duplicate column/i.test(error instanceof Error ? error.message : String(error))) throw error; }
    }
  })().catch((error) => { ready = null; throw error; });
  await ready;
  return db;
}

export const orderTable = async () => void (await database());
export type Customer = { name: string; email: string; phone: string; note: string };
const field = (value: unknown, label: string, max: number, required: boolean) => {
  const text = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim() : "";
  if (required && !text) throw new ContentError(`${label} is required.`);
  if (text.length > max) throw new ContentError(`${label} is too long.`);
  return text;
};
export function validateCustomer(input: { name?: unknown; email?: unknown; phone?: unknown; note?: unknown }): Customer {
  const email = field(input.email, "Email", 160, true).toLowerCase(), phone = field(input.phone, "Phone", 30, true);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ContentError("Enter a valid email address.");
  if (!/^\+?[0-9][0-9 ()-]{6,24}$/.test(phone)) throw new ContentError("Enter a valid phone number.");
  return { name: field(input.name, "Name", 120, true), email, phone, note: field(input.note, "Note", 1000, false) };
}
export const newOrderId = (today: string) => `LA-${today.replace(/-/g, "").slice(2)}-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
export const validOrderId = (value: unknown): value is string => typeof value === "string" && /^LA-\d{6}-[0-9A-F]{8}$/.test(value);

const RECENT_LIMIT = 400; // unpaid checkouts started in the last ten minutes, across all visitors: only a flood reaches it
/** Stores a pending order before the visitor is sent to pay. */
/** The departure has no seat left for this many travellers. Nothing was stored. */
export class SeatsFull extends ContentError {
  constructor() { super("This departure is full. Please choose another date or contact us.", 409); }
}
/**
 * With `seatsMax`, the booking is stored only if it still fits: seats are counted as lib/projects/trip-links-model.ts
 * seatsFor counts them (paid, in review, on a partner contract, or checkout open; never cancelled), inside the same statement as the insert.
 */
const HOLDS = "handling<>'cancelled' AND payment IN ('paid','review','pending','contract')";
/** Seats taken on a day: bookings of the trip itself, and the trip inside bookings of several trips made by Sales (stored under "private"). A sale that Sales chose to keep off the website's count (holds=0) is left out. Takes heldArgs. */
export const held = `SELECT coalesce((SELECT sum(max(0,quantity)) FROM website_orders WHERE trip_slug=? AND travel_date=? AND ${HOLDS} AND NOT EXISTS(SELECT 1 FROM staff_sale_trips k WHERE k.order_id=website_orders.id AND k.trip_slug=website_orders.trip_slug AND k.holds=0)),0)+coalesce((SELECT sum(max(0,i.guests)) FROM staff_sale_trips i JOIN website_orders w ON w.id=i.order_id WHERE i.trip_slug=? AND i.travel_date=? AND w.trip_slug='private' AND i.trip_slug<>'private' AND i.holds=1 AND w.${HOLDS.replace("payment", "w.payment")}),0)`;
export const heldArgs = (slug: string, date: string) => [slug, date, slug, date];
/** Seats taken on a day, counted as above. */
export const seatsTaken = async (slug: string, date: string) => Number((await (await database()).prepare(held).bind(...heldArgs(slug, date)).first<Record<string, number>>().then((row) => Object.values(row || {})[0])) || 0);
export async function fitsDay(slug:string,date:string,quantity:number,cap?:number){
  if(!cap)return true;
  const used=await (await database()).prepare("SELECT ("+held+") AS used").bind(...heldArgs(slug,date)).first<{used:number}>();
  return Number(used?.used)+quantity<=cap;
}
/** What a partner booking adds: a condition checked inside the insert, and rows stored with it or not at all. */
export type OrderExtra = { guard: { sql: string; args: unknown[] }; also: (db: Awaited<ReturnType<typeof database>>) => D1PreparedStatement[] };
export async function createOrder(id: string, trip: { slug: string; title: string }, quote: Quote, customer: Customer, attribution: Attribution | null = null, seatsMax: number | null = null, staff = false, extra: OrderExtra | null = null) {
  const db = await database(), at = new Date().toISOString();
  // Partners have their own cap on open holds, so theirs neither meet this limit nor use it up for the website's visitors.
  const recent = staff || extra ? null : await db.prepare("SELECT COUNT(*) AS total FROM website_orders WHERE payment='pending' AND created_at>? AND coalesce(attribution,'') NOT LIKE '{\"source\":\"partner-api\"%'").bind(new Date(Date.now() - 600_000).toISOString()).first<{ total: number }>();
  if ((recent?.total || 0) >= RECENT_LIMIT) throw new ContentError("Too many bookings are being started right now. Please try again in a few minutes.", 429);
  const values = [id, at, at, trip.slug, trip.title, quote.optionLabel, quote.travelDate, quote.quantity, quote.unitAmount, quote.amount, quote.currency, customer.name, customer.email, customer.phone, customer.note, storeAttribution(attribution)];
  const insert = "INSERT INTO website_orders (id,created_at,updated_at,payment,handling,trip_slug,trip_title,option_label,travel_date,quantity,unit_amount,amount,currency,customer_name,customer_email,customer_phone,customer_note,attribution) ";
  if (extra) {
    const seats = seatsMax === null ? "" : ` AND (${held}) + ? <= ?`;
    const [stored] = await db.batch([
      db.prepare(insert + `SELECT ?,?,?,'pending','new',?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (${extra.guard.sql})${seats}`).bind(...values, ...extra.guard.args, ...(seatsMax === null ? [] : [...heldArgs(trip.slug, quote.travelDate), Math.max(0, quote.quantity), seatsMax])),
      ...extra.also(db),
    ]);
    if (!stored.meta.changes) throw new SeatsFull();
    return;
  }
  if (seatsMax === null) {
    await db.prepare(insert + "VALUES (?,?,?,'pending','new',?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(...values).run();
    return;
  }

  const stored = await db.prepare(insert + `SELECT ?,?,?,'pending','new',?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (${held}) + ? <= ?`).bind(...values, ...heldArgs(trip.slug, quote.travelDate), Math.max(0, quote.quantity), seatsMax).run();
  if (!stored.meta.changes) throw new SeatsFull();
}
/** Keeps the children's dates of birth and ages with the booking, for the guide and the insurer. */
export async function setChildren(id: string, children: ChildDetail[]) {
  if (children.length) await (await database()).prepare("UPDATE website_orders SET children=? WHERE id=?").bind(JSON.stringify(children), id).run();
}
export async function attachSession(id: string, session: string) {
  const db = await database();
  await db.prepare("UPDATE website_orders SET stripe_session=?,updated_at=? WHERE id=? AND payment='pending' AND stripe_session=''").bind(session, new Date().toISOString(), id).run();
}
/**
 * A new payment page replaces the stored one, only if the booking is still unpaid and nothing changed since it was read.
 * A failed or expired booking gave its seats back, so with `seats` it must still fit; one waiting for payment holds its own.
 */
export async function replaceSession(id: string, previous: string, session: string, seats: { slug: string; date: string; max: number } | null = null) {
  const db = await database(), at = new Date().toISOString();
  const update = "UPDATE website_orders SET stripe_session=?,payment='pending',updated_at=? WHERE id=? AND stripe_session=? AND payment IN ('pending','failed','expired') AND handling<>'cancelled'";
  const done = seats
    ? await db.prepare(`${update} AND (payment='pending' OR (${held}) + max(0,quantity) <= ?)`).bind(session, at, id, previous, ...heldArgs(seats.slug, seats.date), seats.max).run()
    : await db.prepare(update).bind(session, at, id, previous).run();
  return done.meta.changes > 0;
}
export async function markCheckoutFailed(id: string) {
  const db = await database();
  await db.prepare("UPDATE website_orders SET payment='failed',updated_at=? WHERE id=? AND payment='pending' AND stripe_session=''").bind(new Date().toISOString(), id).run();
}
/** The customer, or the partner who made it, cancelled before paying. Changes nothing once a payment has arrived. */
export async function cancelUnpaid(id: string, by = "Customer") {
  const db = await database();
  const result = await db.prepare("UPDATE website_orders SET payment='expired',handling='cancelled',handled_by=?,updated_at=?,revision=revision+1 WHERE id=? AND payment IN ('pending','failed','expired')").bind(by, new Date().toISOString(), id).run();
  // Points and a coupon it held go back to the customer.
  if (result.meta.changes) await releaseBooking(id).catch(() => undefined);
  return !!result.meta.changes;
}

export type PaymentEvent = { orderId: string; session: string; outcome: "paid" | "failed" | "expired"; amount: number; currency: string; paymentIntent: string; customer?: { name: string; email: string; phone: string }; mode?: "test" | "live"; siteMode?: string };
/** Remembers which device a payment page was opened for. It gives that device nothing until Stripe reports the payment. */
export async function rememberPayer(session: string, orderId: string, profile: string) {
  const db = await database(), now = Date.now();
  await db.batch([
    db.prepare("DELETE FROM website_pay_devices WHERE created<?").bind(now - 30 * 86400_000),
    db.prepare("INSERT OR REPLACE INTO website_pay_devices(session,order_id,profile,created) VALUES(?,?,?,?)").bind(session, orderId, profile, now),
  ]);
}
/** The device that opened this exact payment page paid, so the booking is now its own. Safe to run again. */
async function openForPayer(orderId: string, session: string) {
  const db = await database();
  if (!(await db.prepare("SELECT 1 AS one FROM website_pay_devices WHERE session=? AND order_id=?").bind(session, orderId).first())) return;
  await db.batch([
    db.prepare("INSERT INTO website_order_profiles(order_id,profile,claimed,created) SELECT order_id,profile,0,? FROM website_pay_devices WHERE session=? AND order_id=? ON CONFLICT(order_id,profile) DO UPDATE SET claimed=0").bind(Date.now(), session, orderId),
    db.prepare("DELETE FROM website_pay_devices WHERE order_id=?").bind(orderId),
  ]);
}
/**
 * Applies a verified Stripe event. Safe to receive more than once. A payment whose amount or
 * session does not match the stored order, or whose booking was cancelled, is parked as "review" instead of being marked paid.
 */
export async function applyPaymentEvent(event: PaymentEvent): Promise<PaymentState | "unknown"> {
  const db = await database(), row = await db.prepare(`SELECT ${COLUMNS} FROM website_orders WHERE id=?`).bind(event.orderId).first<Row>();
  if (!row) return "unknown";
  // Test and live never mix. A booking belongs to the mode of the payment page opened for it (cs_test_ or cs_live_);
  // one that has no page yet belongs to the mode the website is switched to. A notice from the other mode changes nothing.
  if (event.mode) {
    const made = /^cs_(test|live)_/.exec(row.stripe_session)?.[1] || (event.siteMode === "test" || event.siteMode === "live" ? event.siteMode : "");
    if (made !== event.mode) return "unknown";
  }
  if (row.payment === "paid" || row.payment === "review") { // never downgrade a settled order
    // Stripe sends the event again when the first try stopped halfway: finish opening the booking for its payer.
    if (event.outcome === "paid" && row.stripe_session === event.session) await openForPayer(row.id, event.session);
    return row.payment as PaymentState;
  }
  if (row.payment === "contract") return "contract"; // it never had a payment page
  const at = new Date().toISOString();
  if (event.outcome !== "paid") {
    if (row.stripe_session && row.stripe_session !== event.session) return row.payment as PaymentState;
    await db.prepare("UPDATE website_orders SET payment=?,updated_at=? WHERE id=? AND payment IN ('pending','failed','expired')").bind(event.outcome, at, row.id).run();
    return event.outcome;
  }
  const matches = row.handling !== "cancelled" && event.amount === row.amount && event.currency.toLowerCase() === row.currency.toLowerCase() && (!row.stripe_session || row.stripe_session === event.session);
  const next: PaymentState = matches ? "paid" : "review";
  await db.prepare("UPDATE website_orders SET payment=?,paid_at=?,stripe_session=?,stripe_payment_intent=?,updated_at=? WHERE id=? AND payment IN ('pending','failed','expired')").bind(next, at, event.session, event.paymentIntent, at, row.id).run();
  if (event.customer) await fillCustomer(row.id, event.customer);
  // The coupon and points it held become used. A failure here never undoes the payment; the hold simply stays.
  if (next === "paid") await confirmBooking(row.id).catch(() => undefined);
  await openForPayer(row.id, event.session);
  return next;
}
/** Adds contact details to a booking that was paid before they were known. Never replaces any that are there. */
export async function fillCustomer(id: string, customer: { name: string; email: string; phone: string }) {
  const tidy = (value: string, max: number) => value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
  await (await database()).prepare("UPDATE website_orders SET customer_name=CASE customer_name WHEN '' THEN ? ELSE customer_name END,customer_email=CASE customer_email WHEN '' THEN ? ELSE customer_email END,customer_phone=CASE customer_phone WHEN '' THEN ? ELSE customer_phone END WHERE id=?").bind(tidy(customer.name, 120), tidy(customer.email, 160).toLowerCase(), tidy(customer.phone, 30), id).run();
}
/** Extra services asked for after payment, kept in the note so Sales receives them. A note written by anyone else stays. */
export async function setExtrasNote(id: string, note: string) {
  await (await database()).prepare("UPDATE website_orders SET customer_note=? WHERE id=? AND (customer_note='' OR customer_note LIKE 'Extra services: %')").bind(note, id).run();
}

const SETTLED = "payment IN ('paid','review')", ORDER_FILTERS: Record<string, string> = { open: `payment IN ('paid','review','contract') AND handling IN ('new','contacted')`, paid: SETTLED, partner: `attribution LIKE '{"source":"partner-api"%'`, all: "1=1" };
/** One page of bookings, newest first, filtered and counted in the database. */
export async function pageOrders(query: { filter?: string; q?: string; page?: number }): Promise<{ orders: Order[]; total: number; page: number }> {
  const db = await database(), search = (query.q || "").trim().toLowerCase().slice(0, 120), filter = Object.hasOwn(ORDER_FILTERS, query.filter || "") ? query.filter! : "all";
  const where = `${ORDER_FILTERS[filter]} AND (?1='' OR instr(lower(id||' '||trip_title||' '||customer_name||' '||travel_date||' '||customer_email),?1)>0)`;
  const total = (await db.prepare(`SELECT COUNT(*) AS total FROM website_orders WHERE ${where}`).bind(search).first<{ total: number }>())?.total || 0, view = pageWindow(total, query.page || 0);
  const rows = await db.prepare(`SELECT ${COLUMNS} FROM website_orders WHERE ${where} ORDER BY created_at DESC,id DESC LIMIT ?2 OFFSET ?3`).bind(search, LIST_PAGE_SIZE, view.start).all<Row>();
  return { orders: rows.results.map(toOrder), total, page: view.page };
}
export async function listOrders(limit = 300,id?:string): Promise<Order[]> {
  const db = await database(), result = id ? await db.prepare(`SELECT ${COLUMNS} FROM website_orders WHERE id=?`).bind(id).all<Row>() : await db.prepare(`SELECT ${COLUMNS} FROM website_orders ORDER BY created_at DESC LIMIT ?`).bind(Math.min(500, Math.max(1, limit))).all<Row>();
  return (result.results || []).map(toOrder);
}
/** Staff follow-up only: handling state and note. */
export async function updateHandling(actor: string, body: { id?: unknown; revision?: unknown; handling?: unknown; staffNote?: unknown }) {
  if (!body || !validOrderId(body.id)) throw new ContentError("Unknown booking.");
  if (!Number.isSafeInteger(body.revision)) throw new ContentError("Reload the bookings before saving.");
  if (typeof body.handling !== "string" || !(HANDLING_STATES as readonly string[]).includes(body.handling)) throw new ContentError("Unknown follow-up status.");
  const note = field(body.staffNote, "Note", 2000, false), db = await database(), at = new Date().toISOString(), revision = Number(body.revision);
  await db.prepare("UPDATE website_orders SET handling=?,staff_note=?,handled_by=?,updated_at=?,revision=? WHERE id=? AND revision=?").bind(body.handling, note, actor, at, revision + 1, body.id, revision).run();
  const saved = await db.prepare(`SELECT ${COLUMNS} FROM website_orders WHERE id=?`).bind(body.id).first<Row>();
  if (!saved) throw new ContentError("Unknown booking.", 404);
  if (saved.revision !== revision + 1 || saved.handled_by !== actor || saved.handling !== body.handling || saved.staff_note !== note) throw new ContentError("Someone else updated this booking. Reload before saving.", 409);
  return toOrder(saved);
}

/** Payment states for a page of orders in one query. */
export async function orderStates(ids:string[]):Promise<Record<string,string>>{
 if(!ids.length) return {}
 const rows=await (await database()).prepare(`SELECT id,payment FROM website_orders WHERE id IN (${ids.map(()=>'?').join(',')})`).bind(...ids).all<{id:string,payment:string}>()
 return Object.fromEntries(rows.results.map(row=>[row.id,row.payment]))
}

/** The bookings paid by these Stripe payments, for the money page. */
export async function ordersByIntent(intents: string[]): Promise<Record<string, { id: string; customer: string; trip: string }>> {
  const wanted = [...new Set(intents.filter((item) => /^pi_[A-Za-z0-9_]{6,120}$/.test(item)))].slice(0, 100), found: Record<string, { id: string; customer: string; trip: string }> = {};
  if (!wanted.length) return found;
  const rows = await (await database()).prepare(`SELECT id,customer_name,trip_title,stripe_payment_intent FROM website_orders WHERE stripe_payment_intent IN (${wanted.map(() => "?").join(",")})`).bind(...wanted).all<{ id: string; customer_name: string; trip_title: string; stripe_payment_intent: string }>();
  for (const row of rows.results || []) found[row.stripe_payment_intent] = { id: row.id, customer: row.customer_name, trip: row.trip_title };
  return found;
}
