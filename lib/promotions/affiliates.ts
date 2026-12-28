import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { PromotionError } from "./model";

// Affiliates: people who send customers to the website for real money. They apply with their Google account, Marketing
// approves them and sets their commission, and bookings made through their link earn commission once the trip has
// happened. The site only keeps the records and prepares the payout list: people make the transfers and mark them paid.
// No bank details are collected here; Marketing arranges payment details with each affiliate directly.
type Db = NonNullable<typeof env.DB>;
export type AffiliateStatus = "applied" | "approved" | "declined" | "suspended";
export type Affiliate = {
  sub: string; code: string; status: AffiliateStatus; name: string; email: string; phone: string; channel: string; audience: string;
  /** Commission in basis points of what the customer paid (1000 = 10%). */
  rate: number; applied: number; decided: number; decidedBy: string; note: string;
};
export type CommissionState = "pending" | "earned" | "cancelled" | "paid";
export type Commission = { orderId: string; code: string; sub: string; amount: number; rate: number; commission: number; state: CommissionState; travelDate: string; title: string; created: number; payout: string };
export type Payout = { id: string; created: number; by: string; total: number; lines: number; state: "prepared" | "paid"; paidAt: number; paidBy: string; reference: string };
export type AffiliateSettings = { rate: number; days: number; minimum: number };
export const DEFAULT_SETTINGS: AffiliateSettings = { rate: 500, days: 30, minimum: 50000 };
export const AFFILIATE_COOKIE = "__Host-la-aff";

function database(): Db {
  if (!env.DB) throw new PromotionError("Storage unavailable", 503);
  return env.DB;
}
async function ready() {
  const db = database();
  await oncePerDatabase(db, "affiliates_v1", () => db.batch([
    "CREATE TABLE IF NOT EXISTS promo_affiliates(sub TEXT PRIMARY KEY,code TEXT NOT NULL UNIQUE,status TEXT NOT NULL,data TEXT NOT NULL,updated INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS promo_affiliate_clicks(code TEXT NOT NULL,day TEXT NOT NULL,clicks INTEGER NOT NULL,PRIMARY KEY(code,day))",
    "CREATE TABLE IF NOT EXISTS promo_affiliate_orders(order_id TEXT PRIMARY KEY,code TEXT NOT NULL,sub TEXT NOT NULL,amount INTEGER NOT NULL,rate INTEGER NOT NULL,commission INTEGER NOT NULL,state TEXT NOT NULL,created INTEGER NOT NULL,payout TEXT NOT NULL DEFAULT '')",
    "CREATE INDEX IF NOT EXISTS promo_affiliate_orders_sub ON promo_affiliate_orders(sub,created)",
    "CREATE TABLE IF NOT EXISTS promo_affiliate_payouts(id TEXT PRIMARY KEY,data TEXT NOT NULL,created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS promo_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)",
  ].map((sql) => db.prepare(sql))));
  return db;
}
const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
export const affiliateCode = (v: unknown) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
type Row = { sub: string; code: string; status: AffiliateStatus; data: string };
const parse = (row: Row | null): Affiliate | null => (row ? { ...(JSON.parse(row.data) as Affiliate), sub: row.sub, code: row.code, status: row.status } : null);

/* ---------- Settings ---------- */
export async function affiliateSettings(): Promise<AffiliateSettings> {
  const raw = await (await ready()).prepare("SELECT value FROM promo_settings WHERE key='affiliate'").first<string>("value");
  try { return { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) }; } catch { return DEFAULT_SETTINGS; }
}
export async function saveAffiliateSettings(input: Partial<AffiliateSettings>) {
  const settings: AffiliateSettings = {
    rate: Math.round(Number(input.rate)),
    days: Math.round(Number(input.days)),
    minimum: Math.round(Number(input.minimum)),
  };
  if (!(settings.rate >= 0 && settings.rate <= 5000)) throw new PromotionError("The commission must be between 0% and 50%.");
  if (!(settings.days >= 1 && settings.days <= 90)) throw new PromotionError("A link must count for 1 to 90 days.");
  if (!(settings.minimum >= 0 && settings.minimum <= 10_000_000)) throw new PromotionError("Choose a smaller minimum payout.");
  await (await ready()).prepare("INSERT OR REPLACE INTO promo_settings(key,value) VALUES('affiliate',?)").bind(JSON.stringify(settings)).run();
  return settings;
}

/* ---------- Applications ---------- */
export async function affiliateOf(sub: string) {
  if (!sub) return null;
  return parse(await (await ready()).prepare("SELECT sub,code,status,data FROM promo_affiliates WHERE sub=?").bind(sub).first<Row>());
}
export async function affiliateByCode(code: string) {
  const clean = affiliateCode(code);
  if (!clean) return null;
  return parse(await (await ready()).prepare("SELECT sub,code,status,data FROM promo_affiliates WHERE code=?").bind(clean).first<Row>());
}
export async function listAffiliates() {
  return (await (await ready()).prepare("SELECT sub,code,status,data FROM promo_affiliates ORDER BY updated DESC").all<Row>()).results.map((r) => parse(r)!);
}
async function store(db: Db, a: Affiliate) {
  const { sub, code, status, ...rest } = a;
  await db.prepare("UPDATE promo_affiliates SET status=?,data=?,updated=? WHERE sub=?").bind(status, JSON.stringify(rest), Date.now(), sub).run();
}
/** A signed-in customer applies, or re-applies after being declined. An approved or waiting application is left as it is. */
export async function applyAffiliate(sub: string, input: Record<string, unknown>, email: string) {
  if (!sub) throw new PromotionError("Sign in with Google to apply.", 401);
  const name = text(input.name, 120), phone = text(input.phone, 40), channel = text(input.channel, 300), audience = text(input.audience, 1000);
  if (!name) throw new PromotionError("Add your name.");
  if (!channel) throw new PromotionError("Add where you'll share Local Alike: a website, page or channel.");
  if (input.terms !== true && input.terms !== "yes") throw new PromotionError("Agree to the affiliate terms to apply.");
  const db = await ready(), before = await affiliateOf(sub);
  if (before && before.status !== "declined") return before;
  const fields = { name, email: text(email, 200), phone, channel, audience, applied: Date.now(), decided: 0, decidedBy: "", note: "" };
  if (before) {
    const next: Affiliate = { ...before, ...fields, status: "applied" };
    await store(db, next);
    return next;
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = [...crypto.getRandomValues(new Uint8Array(6))].map((n) => LETTERS[n % 32]).join("");
    const a: Affiliate = { sub, code, status: "applied", rate: 0, ...fields };
    const { sub: _s, code: _c, status: _st, ...rest } = a;
    const done = await db.prepare("INSERT OR IGNORE INTO promo_affiliates(sub,code,status,data,updated) VALUES(?,?,'applied',?,?)").bind(sub, code, JSON.stringify(rest), Date.now()).run();
    if (done.meta?.changes) return a;
    const now = await affiliateOf(sub);
    if (now) return now;
  }
  throw new PromotionError("Couldn't save your application. Try again.", 503);
}
/** Marketing decides an application, or suspends or restores an approved affiliate. */
export async function decideAffiliate(sub: string, decision: "approve" | "decline" | "suspend", actor: string, rate: number | undefined, note: string) {
  const db = await ready(), a = await affiliateOf(sub);
  if (!a) throw new PromotionError("That affiliate no longer exists.", 404);
  const allowed = decision === "approve" ? ["applied", "declined", "suspended", "approved"] : decision === "decline" ? ["applied"] : ["approved"];
  if (!allowed.includes(a.status)) throw new PromotionError("That affiliate has changed. Refresh and try again.", 409);
  const value = rate === undefined || rate === null || Number.isNaN(Number(rate)) ? (a.rate || (await affiliateSettings()).rate) : Math.round(Number(rate));
  if (!(value >= 0 && value <= 5000)) throw new PromotionError("The commission must be between 0% and 50%.");
  const next: Affiliate = { ...a, status: decision === "approve" ? "approved" : decision === "decline" ? "declined" : "suspended", rate: decision === "approve" ? value : a.rate, decided: Date.now(), decidedBy: actor, note: text(note, 500) };
  await store(db, next);
  return next;
}

/* ---------- Links and bookings ---------- */
export const affiliateCookie = (code: string, days: number) => `${AFFILIATE_COOKIE}=${code}; Path=/; Max-Age=${days * 86400}; Secure; HttpOnly; SameSite=Lax`;
export const affiliateFromCookie = (request: Request) => affiliateCode(new RegExp(`(?:^|;\\s*)${AFFILIATE_COOKIE}=([A-Z0-9]{4,16})`).exec(request.headers.get("cookie") || "")?.[1]);
/** A visitor arrived through an affiliate link: counts the click and returns the cookie to set, or "" for an unknown or inactive code. */
export async function trackVisit(code: string, day: string) {
  const a = await affiliateByCode(code);
  if (!a || a.status !== "approved") return "";
  await (await ready()).prepare("INSERT INTO promo_affiliate_clicks(code,day,clicks) VALUES(?,?,1) ON CONFLICT(code,day) DO UPDATE SET clicks=clicks+1").bind(a.code, day).run();
  return affiliateCookie(a.code, (await affiliateSettings()).days);
}
/**
 * A booking was made by a visitor who came through an affiliate link. Commission is fixed now, on what the customer pays,
 * and earned only after the trip. An affiliate's own bookings never earn: not with their account, not with their email
 * (lowercase, trimmed) on the booking or on the buyer's account, and not from an account on their device profile.
 */
export async function attributeOrder(code: string, orderId: string, amount: number, buyerSub: string, buyerEmail = "") {
  const a = await affiliateByCode(code), own = text(a?.email, 200).toLowerCase();
  if (!a || a.status !== "approved" || (buyerSub && buyerSub === a.sub) || (own && own === buyerEmail.trim().toLowerCase()) || !(amount > 0)) return false;
  // Before the website's tables exist nobody has an account or a booking to compare.
  const self = await (await ready()).prepare(`SELECT 1 AS one WHERE EXISTS(SELECT 1 FROM website_orders o WHERE o.id=?3 AND trim(o.customer_email)<>'' AND lower(trim(o.customer_email)) IN (?4,(SELECT lower(trim(email)) FROM website_accounts WHERE sub=?1)))
    OR EXISTS(SELECT 1 FROM website_accounts me JOIN website_accounts x ON x.sub=?2 WHERE me.sub=?1 AND (x.profile=me.profile OR (trim(x.email)<>'' AND lower(trim(x.email)) IN (?4,lower(trim(me.email))))))`).bind(a.sub, buyerSub, orderId, own).first().catch(() => null);
  if (self) return false;
  const commission = Math.floor((amount * a.rate) / 10000);
  const done = await (await ready()).prepare("INSERT OR IGNORE INTO promo_affiliate_orders(order_id,code,sub,amount,rate,commission,state,created) VALUES(?,?,?,?,?,?,'pending',?)").bind(orderId, a.code, a.sub, amount, a.rate, commission, Date.now()).run();
  return !!done.meta?.changes;
}
/**
 * Moves commissions along from what happened to the booking: earned once paid and travelled, cancelled when the booking
 * was cancelled. Commission already in a payout list never changes.
 */
export async function settleCommissions(day: string) {
  const db = await ready();
  const refunds=await db.prepare("SELECT name FROM sqlite_master WHERE name='booking_refunds'").first();
  await db.batch([
    ...(refunds?[db.prepare(`UPDATE promo_affiliate_orders AS a SET commission=CAST(max(0,a.amount-coalesce((SELECT sum(r.amount) FROM booking_refunds r WHERE r.order_id=a.order_id AND r.status='succeeded'),0))*a.rate/10000 AS INTEGER)
      WHERE payout='' AND state IN ('pending','earned') AND EXISTS(SELECT 1 FROM booking_refunds r WHERE r.order_id=a.order_id)`)]:[]),
    db.prepare(`UPDATE promo_affiliate_orders SET state='cancelled' WHERE state IN ('pending','earned') AND payout='' AND order_id IN (SELECT id FROM website_orders WHERE handling='cancelled' OR payment IN ('expired','failed'))`),
    db.prepare(`UPDATE promo_affiliate_orders SET state='earned' WHERE state='pending' AND order_id IN (SELECT id FROM website_orders WHERE payment='paid' AND handling<>'cancelled' AND travel_date<?)`).bind(day),
  ]);
}
type CommissionRow = { order_id: string; code: string; sub: string; amount: number; rate: number; commission: number; state: CommissionState; created: number; payout: string; travel_date: string | null; trip_title: string | null };
const commissionOf = (r: CommissionRow): Commission => ({ orderId: r.order_id, code: r.code, sub: r.sub, amount: Number(r.amount), rate: Number(r.rate), commission: Number(r.commission), state: r.state, created: Number(r.created), payout: r.payout, travelDate: r.travel_date || "", title: r.trip_title || "" });
const COMMISSION_SELECT = "SELECT a.*,o.travel_date,o.trip_title FROM promo_affiliate_orders a LEFT JOIN website_orders o ON o.id=a.order_id";
export async function commissionsOf(sub: string, limit = 50) {
  return (await (await ready()).prepare(`${COMMISSION_SELECT} WHERE a.sub=? ORDER BY a.created DESC LIMIT ?`).bind(sub, limit).all<CommissionRow>()).results.map(commissionOf);
}
/** One affiliate's figures: clicks in the last 30 days, bookings, and commission by state, in satang. */
export async function affiliateTotals(sub: string, code: string, day: string) {
  const db = await ready(), since = new Date(Date.parse(day + "T00:00:00Z") - 29 * 86400_000).toISOString().slice(0, 10);
  const clicks = Number(await db.prepare("SELECT COALESCE(SUM(clicks),0) AS n FROM promo_affiliate_clicks WHERE code=? AND day>=?").bind(code, since).first<number>("n")) || 0;
  const rows = (await db.prepare("SELECT state,COUNT(*) AS n,COALESCE(SUM(commission),0) AS total FROM promo_affiliate_orders WHERE sub=? GROUP BY state").bind(sub).all<{ state: CommissionState; n: number; total: number }>()).results;
  const by = (s: CommissionState) => rows.find((r) => r.state === s);
  return { clicks, bookings: rows.filter((r) => r.state !== "cancelled").reduce((n, r) => n + Number(r.n), 0), pending: Number(by("pending")?.total || 0), earned: Number(by("earned")?.total || 0), paid: Number(by("paid")?.total || 0) };
}

/* ---------- Payouts ---------- */
const payoutOf = (row: { id: string; data: string }) => ({ ...(JSON.parse(row.data) as Payout), id: row.id });
export async function listPayouts() {
  return (await (await ready()).prepare("SELECT id,data FROM promo_affiliate_payouts ORDER BY created DESC").all<{ id: string; data: string }>()).results.map(payoutOf);
}
/** Earned commission not yet in a payout list, per affiliate, and whether each has reached the minimum payout. */
export async function payable() {
  const db = await ready(), { minimum } = await affiliateSettings();
  const rows = (await db.prepare("SELECT sub,COUNT(*) AS n,SUM(commission) AS total FROM promo_affiliate_orders WHERE state='earned' AND payout='' GROUP BY sub").all<{ sub: string; n: number; total: number }>()).results;
  const people = new Map((await listAffiliates()).map((a) => [a.sub, a]));
  return rows.map((r) => ({ affiliate: people.get(r.sub), sub: r.sub, bookings: Number(r.n), total: Number(r.total), ready: Number(r.total) >= minimum }));
}
/** Puts all earned commission of affiliates over the minimum into a new payout list. Returns null when nothing is due. */
export async function preparePayout(actor: string, day: string) {
  await settleCommissions(day);
  const db = await ready(), due = (await payable()).filter((p) => p.ready && p.total > 0 && p.affiliate?.status === "approved");
  if (!due.length) return null;
  const id = `PO-${day.replaceAll("-", "")}-${[...crypto.getRandomValues(new Uint8Array(4))].map((n) => LETTERS[n % 32]).join("")}`;
  const subs = due.map((p) => p.sub), marks = subs.map(() => "?").join(",");
  await db.prepare(`UPDATE promo_affiliate_orders SET payout=? WHERE state='earned' AND payout='' AND sub IN (${marks})`).bind(id, ...subs).run();
  const totals = await db.prepare("SELECT COUNT(*) AS n,COALESCE(SUM(commission),0) AS total FROM promo_affiliate_orders WHERE payout=?").bind(id).first<{ n: number; total: number }>();
  const payout: Payout = { id, created: Date.now(), by: actor, total: Number(totals?.total || 0), lines: Number(totals?.n || 0), state: "prepared", paidAt: 0, paidBy: "", reference: "" };
  const { id: _id, ...data } = payout;
  await db.prepare("INSERT INTO promo_affiliate_payouts(id,data,created) VALUES(?,?,?)").bind(id, JSON.stringify(data), payout.created).run();
  return payout;
}
/** One payout list, per affiliate: who to pay and how much. Bank details are not kept here. */
export async function payoutLines(id: string) {
  const db = await ready();
  const rows = (await db.prepare("SELECT sub,code,COUNT(*) AS n,SUM(commission) AS total FROM promo_affiliate_orders WHERE payout=? GROUP BY sub,code ORDER BY total DESC").bind(id).all<{ sub: string; code: string; n: number; total: number }>()).results;
  const people = new Map((await listAffiliates()).map((a) => [a.sub, a]));
  return rows.map((r) => ({ code: r.code, name: people.get(r.sub)?.name || "", email: people.get(r.sub)?.email || "", phone: people.get(r.sub)?.phone || "", bookings: Number(r.n), total: Number(r.total) }));
}
/** A person has made the transfers for a payout list and records it. */
export async function markPayoutPaid(id: string, actor: string, reference: string) {
  const db = await ready(), row = await db.prepare("SELECT id,data FROM promo_affiliate_payouts WHERE id=?").bind(id).first<{ id: string; data: string }>();
  if (!row) throw new PromotionError("That payout list doesn't exist.", 404);
  const payout = payoutOf(row);
  if (payout.state === "paid") throw new PromotionError("That payout list is already marked paid.", 409);
  if(!reference.trim())throw new PromotionError("Enter the transfer reference.");
  const refunds=await db.prepare("SELECT name FROM sqlite_master WHERE name='booking_refunds'").first();
  const net=refunds?"max(0,a.amount-coalesce((SELECT sum(r.amount) FROM booking_refunds r WHERE r.order_id=a.order_id AND r.status='succeeded'),0))":"a.amount";
  const issue=await db.prepare(`SELECT 1 FROM promo_affiliate_orders a LEFT JOIN website_orders o ON o.id=a.order_id WHERE a.payout=? AND (o.id IS NULL OR o.payment<>'paid' OR o.handling='cancelled' OR a.commission<>CAST(${net}*a.rate/10000 AS INTEGER)) LIMIT 1`).bind(id).first();
  if(issue)throw new PromotionError("Payment, cancellation or refund changed. Review this list with Finance.",409);
  const next: Payout = { ...payout, state: "paid", paidAt: Date.now(), paidBy: actor, reference: text(reference, 200) };
  const { id: _id, ...data } = next;
  const saved=await db.batch([
    db.prepare("UPDATE promo_affiliate_payouts SET data=? WHERE id=? AND data=?").bind(JSON.stringify(data), id,row.data),
    db.prepare("UPDATE promo_affiliate_orders SET state='paid' WHERE payout=? AND changes()=1").bind(id),
  ]);
  if(!saved[0].meta.changes)throw new PromotionError("Payout changed. Refresh.",409);
  return next;
}
export function payoutCsv(lines: Awaited<ReturnType<typeof payoutLines>>) {
  const cell = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s; };
  return ["Code,Name,Email,Phone,Bookings,Amount (THB)", ...lines.map((l) => [l.code, l.name, l.email, l.phone, l.bookings, (l.total / 100).toFixed(2)].map(cell).join(","))].join("\n") + "\n";
}
