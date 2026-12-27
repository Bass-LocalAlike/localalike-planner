import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { OfferUsedUp, PromotionError, cleanPromotion, couponCode, isLive, type Promotion, type Usage } from "./model";

// Promotions, the points ledger and referrals, in the website's D1 database. A customer is their Google account (`sub`),
// so points follow them across devices and survive signing out. Points are never edited: every change is a new ledger
// row, and a row's (sub, reason, ref) is unique, so crediting the same trip or review twice does nothing.
type Db = NonNullable<typeof env.DB>;
function database(): Db {
  if (!env.DB) throw new PromotionError("Storage unavailable", 503);
  return env.DB;
}
async function ready() {
  const db = database();
  await oncePerDatabase(db, "promotions_v1", () => db.batch([
    "CREATE TABLE IF NOT EXISTS promo_promotions(id TEXT PRIMARY KEY,kind TEXT NOT NULL,status TEXT NOT NULL,code TEXT,data TEXT NOT NULL,updated INTEGER NOT NULL)",
    "CREATE UNIQUE INDEX IF NOT EXISTS promo_code ON promo_promotions(code) WHERE code IS NOT NULL",
    "CREATE TABLE IF NOT EXISTS promo_ledger(id INTEGER PRIMARY KEY AUTOINCREMENT,sub TEXT NOT NULL,points INTEGER NOT NULL,reason TEXT NOT NULL,ref TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(sub,reason,ref))",
    "CREATE INDEX IF NOT EXISTS promo_ledger_sub ON promo_ledger(sub,created)",
    "CREATE TABLE IF NOT EXISTS promo_uses(promotion TEXT NOT NULL,order_id TEXT NOT NULL,sub TEXT NOT NULL,discount INTEGER NOT NULL,points INTEGER NOT NULL,state TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(promotion,order_id))",
    "CREATE INDEX IF NOT EXISTS promo_uses_sub ON promo_uses(promotion,sub)",
    "CREATE TABLE IF NOT EXISTS promo_referral_codes(sub TEXT PRIMARY KEY,code TEXT NOT NULL UNIQUE,created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS promo_referrals(friend TEXT PRIMARY KEY,inviter TEXT NOT NULL,code TEXT NOT NULL,created INTEGER NOT NULL,rewarded TEXT NOT NULL DEFAULT '')",
    "CREATE INDEX IF NOT EXISTS promo_referrals_inviter ON promo_referrals(inviter)",
    "CREATE TABLE IF NOT EXISTS promo_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)",
  ].map((sql) => db.prepare(sql))));
  return db;
}

/* ---------- Promotions (back office) ---------- */
const parse = (row: { data: string } | null) => (row ? (JSON.parse(row.data) as Promotion) : null);
export async function listPromotions() {
  const rows = (await (await ready()).prepare("SELECT data FROM promo_promotions ORDER BY updated DESC").all<{ data: string }>()).results;
  return rows.map((r) => parse(r)!);
}
export async function getPromotion(id: string) {
  return parse(await (await ready()).prepare("SELECT data FROM promo_promotions WHERE id=?").bind(id).first<{ data: string }>());
}
/** Creates or replaces a promotion. Coupon codes are unique across all promotions. */
export async function savePromotion(input: Record<string, unknown>, actor: string) {
  const db = await ready(), promotion = cleanPromotion(input, actor);
  if (promotion.code) {
    const taken = await db.prepare("SELECT id FROM promo_promotions WHERE code=? AND id<>?").bind(promotion.code, promotion.id).first<string>("id");
    if (taken) throw new PromotionError(`The code ${promotion.code} is already used by another promotion.`);
  }
  await db.prepare("INSERT OR REPLACE INTO promo_promotions(id,kind,status,code,data,updated) VALUES(?,?,?,?,?,?)")
    .bind(promotion.id, promotion.kind, promotion.status, promotion.code ?? null, JSON.stringify(promotion), Date.now()).run();
  // Trips earn points automatically from the day the first points program goes live; earlier trips earn after a review.
  if (promotion.kind === "points" && promotion.status === "active") await db.prepare("INSERT OR IGNORE INTO promo_settings(key,value) VALUES('earn_from',?)").bind(promotion.starts || new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)).run();
  return promotion;
}
/** The day trips started earning points by themselves, or "" before any points program has gone live. */
export async function earnFrom() {
  return (await (await ready()).prepare("SELECT value FROM promo_settings WHERE key='earn_from'").first<string>("value")) || "";
}
/** The live coupon with this code, or null. */
export async function findCoupon(code: string, day: string) {
  const clean = couponCode(code);
  if (!clean) return null;
  const promotion = parse(await (await ready()).prepare("SELECT data FROM promo_promotions WHERE code=? AND kind='coupon'").bind(clean).first<{ data: string }>());
  return promotion && isLive(promotion, day) ? promotion : null;
}
/** Live promotions of one kind, newest first: the points program, the referral program or missions. */
export async function livePromotions(kind: Promotion["kind"], day: string) {
  const rows = (await (await ready()).prepare("SELECT data FROM promo_promotions WHERE kind=? AND status='active' ORDER BY updated DESC").bind(kind).all<{ data: string }>()).results;
  return rows.map((r) => parse(r)!).filter((p) => isLive(p, day));
}
export async function usageOf(promotion: string, sub: string): Promise<Usage> {
  const row = await (await ready()).prepare("SELECT count(*) AS total,coalesce(sum(discount),0) AS spent,coalesce(sum(CASE WHEN sub=?2 THEN 1 ELSE 0 END),0) AS mine FROM promo_uses WHERE promotion=?1 AND state<>'released'")
    .bind(promotion, sub).first<{ total: number; spent: number; mine: number }>();
  return { mine: Number(row?.mine || 0), total: Number(row?.total || 0), spent: Number(row?.spent || 0) };
}

/* ---------- Points ledger ---------- */
export type LedgerRow = { points: number; reason: string; ref: string; note: string; created: number };
export async function pointsBalance(sub: string) {
  if (!sub) return 0;
  return Number((await (await ready()).prepare("SELECT coalesce(sum(points),0) AS total FROM promo_ledger WHERE sub=?").bind(sub).first<number>("total")) || 0);
}
export async function pointsHistory(sub: string, limit = 50, offset = 0) {
  if (!sub) return [];
  return (await (await ready()).prepare("SELECT points,reason,ref,note,created FROM promo_ledger WHERE sub=? ORDER BY created DESC,id DESC LIMIT ? OFFSET ?").bind(sub, limit, offset).all<LedgerRow>()).results;
}
/** Adds points once per (reason, ref). Returns false when they were already given. */
export async function creditPoints(sub: string, points: number, reason: string, ref: string, note: string) {
  if (!sub || !Number.isInteger(points) || points <= 0) throw new PromotionError("Invalid points credit.");
  const result = await (await ready()).prepare("INSERT OR IGNORE INTO promo_ledger(sub,points,reason,ref,note,created) VALUES(?,?,?,?,?,?)").bind(sub, points, reason, ref, note.slice(0, 200), Date.now()).run();
  return Number(result.meta?.changes || 0) > 0;
}

/**
 * Holds what a booking uses before payment: the points come off the balance and the coupon counts as used. Fails when the
 * balance is too low, so two bookings can't spend the same points, or when the offer's own limits (uses per customer,
 * total uses, budget) were reached since it was priced. `releaseBooking` gives everything back if payment fails.
 */
export async function holdBooking(sub: string, orderId: string, uses: { promotion: string; discount: number; points: number }[]) {
  const db = await ready(), spend = uses.reduce((sum, u) => sum + u.points, 0), now = Date.now();
  if (spend > 0) {
    // The balance check and the debit are one statement, so a second booking racing this one sees the debit.
    const debit = await db.prepare("INSERT OR IGNORE INTO promo_ledger(sub,points,reason,ref,note,created) SELECT ?1,?2,'redeem',?3,'Used on booking',?4 WHERE (SELECT coalesce(sum(points),0) FROM promo_ledger WHERE sub=?1)>=?5")
      .bind(sub, -spend, orderId, now, spend).run();
    if (!Number(debit.meta?.changes || 0)) throw new PromotionError("You don't have enough points for this booking any more.", 409);
  }
  if (!uses.length) return;
  // The limits are read and the use is written in one statement, so bookings racing for the last use see each other.
  const limit = (name: string) => `coalesce(json_extract(p.data,'$.limits.${name}'),0)`, spent = "FROM promo_uses u WHERE u.promotion=?1 AND u.state<>'released'";
  await db.batch(uses.map((u) => db.prepare(`INSERT OR IGNORE INTO promo_uses(promotion,order_id,sub,discount,points,state,created) SELECT ?1,?2,?3,?4,?5,'held',?6
    WHERE NOT EXISTS (SELECT 1 FROM promo_promotions p WHERE p.id=?1 AND (
      (${limit("perCustomer")}>0 AND (SELECT count(*) ${spent} AND u.sub=?3)>=${limit("perCustomer")})
      OR (${limit("totalUses")}>0 AND (SELECT count(*) ${spent})>=${limit("totalUses")})
      OR (${limit("budget")}>0 AND (SELECT coalesce(sum(u.discount),0) ${spent})+?4>${limit("budget")})))`).bind(u.promotion, orderId, sub, u.discount, u.points, now)));
  const written = new Set((await db.prepare("SELECT promotion FROM promo_uses WHERE order_id=? AND state<>'released'").bind(orderId).all<{ promotion: string }>()).results.map((row) => row.promotion));
  const refused = uses.find((u) => !written.has(u.promotion));
  if (!refused) return;
  // Nothing of this booking stays held, not even when only one of its two offers ran out.
  await db.batch([
    db.prepare("UPDATE promo_uses SET state='released' WHERE order_id=? AND state='held'").bind(orderId),
    ...(spend > 0 ? [db.prepare("INSERT OR IGNORE INTO promo_ledger(sub,points,reason,ref,note,created) VALUES(?,?,'redeem-return',?,'Booking not paid; points returned',?)").bind(sub, spend, orderId, now)] : []),
  ]);
  throw new OfferUsedUp(refused.points > 0);
}
/** Payment went through: the hold becomes a use. */
export async function confirmBooking(orderId: string) {
  await (await ready()).prepare("UPDATE promo_uses SET state='used' WHERE order_id=? AND state='held'").bind(orderId).run();
}
/** Payment failed or expired: points come back and the coupon is free again. Safe to call more than once. */
export async function releaseBooking(orderId: string) {
  const db = await ready();
  // Only a booking still on hold gives back; a paid one keeps what it used.
  if (!(await db.prepare("SELECT 1 AS one FROM promo_uses WHERE order_id=? AND state='held' LIMIT 1").bind(orderId).first())) return;
  const spent = await db.prepare("SELECT sub,points FROM promo_ledger WHERE reason='redeem' AND ref=?").bind(orderId).first<{ sub: string; points: number }>();
  await db.batch([
    db.prepare("UPDATE promo_uses SET state='released' WHERE order_id=? AND state='held'").bind(orderId),
    ...(spent ? [db.prepare("INSERT OR IGNORE INTO promo_ledger(sub,points,reason,ref,note,created) VALUES(?,?,'redeem-return',?,'Booking not paid; points returned',?)").bind(spent.sub, -spent.points, orderId, Date.now())] : []),
  ]);
}

/**
 * An unpaid booking can be paid again later, so its points stay held while that is possible. Once it is cancelled or its
 * travel date has passed unpaid, the points come back. Runs before a customer's balance is used.
 */
export async function releaseStale(sub: string, day: string) {
  const db = await ready();
  const stale = (await db.prepare("SELECT DISTINCT u.order_id AS id FROM promo_uses u JOIN website_orders o ON o.id=u.order_id WHERE u.sub=? AND u.state='held' AND o.payment IN ('pending','failed','expired') AND (o.handling='cancelled' OR o.travel_date<?)").bind(sub, day).all<{ id: string }>()).results;
  for (const row of stale) await releaseBooking(row.id);
  return stale.length;
}

/* ---------- Referrals ---------- */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** The customer's own invite code, made the first time it is asked for. */
export async function referralCode(sub: string) {
  const db = await ready();
  for (let attempt = 0; attempt < 5; attempt++) {
    const found = await db.prepare("SELECT code FROM promo_referral_codes WHERE sub=?").bind(sub).first<string>("code");
    if (found) return found;
    const code = [...crypto.getRandomValues(new Uint8Array(7))].map((n) => LETTERS[n % 32]).join("");
    await db.prepare("INSERT OR IGNORE INTO promo_referral_codes(sub,code,created) VALUES(?,?,?)").bind(sub, code, Date.now()).run();
  }
  throw new PromotionError("Couldn't make an invite code. Try again.", 503);
}
/**
 * A new customer accepts an invite. The friend gets their points now, to use on the booking they are making; the
 * inviter is rewarded later, once the friend has travelled (`rewardInviter`). `hasBooked` is whether the friend has
 * booked before, which makes them not new.
 */
export async function acceptInvite(friend: string, code: string, hasBooked: boolean, day: string) {
  const db = await ready(), clean = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  const inviter = clean ? await db.prepare("SELECT sub FROM promo_referral_codes WHERE code=?").bind(clean).first<string>("sub") : null;
  if (!inviter) return { ok: false as const, why: "That invite code doesn't exist." };
  if (inviter === friend) return { ok: false as const, why: "You can't use your own invite code." };
  if (hasBooked) return { ok: false as const, why: "Invites are for people booking with us for the first time." };
  const program = (await livePromotions("referral", day))[0];
  if (!program) return { ok: false as const, why: "Invites aren't running right now." };
  const added = await db.prepare("INSERT OR IGNORE INTO promo_referrals(friend,inviter,code,created) VALUES(?,?,?,?)").bind(friend, inviter, clean, Date.now()).run();
  if (!Number(added.meta?.changes || 0)) return { ok: false as const, why: "You've already used an invite." };
  if (program.friendPoints) await creditPoints(friend, program.friendPoints, "referral-welcome", inviter, "Welcome points from an invite");
  return { ok: true as const, points: program.friendPoints || 0 };
}
/** The friend's first trip has happened: the inviter gets their points, once. */
export async function rewardInviter(friend: string, orderId: string, day: string) {
  const db = await ready(), row = await db.prepare("SELECT inviter,rewarded FROM promo_referrals WHERE friend=?").bind(friend).first<{ inviter: string; rewarded: string }>();
  if (!row || row.rewarded) return false;
  const program = (await livePromotions("referral", day))[0];
  await db.prepare("UPDATE promo_referrals SET rewarded=? WHERE friend=? AND rewarded=''").bind(orderId, friend).run();
  if (!program?.inviterPoints) return false;
  return creditPoints(row.inviter, program.inviterPoints, "referral-inviter", friend, "Your friend travelled with us");
}
export async function invitesOf(inviter: string) {
  const rows = (await (await ready()).prepare("SELECT created,rewarded FROM promo_referrals WHERE inviter=? ORDER BY created DESC LIMIT 100").bind(inviter).all<{ created: number; rewarded: string }>()).results;
  return { joined: rows.length, travelled: rows.filter((r) => r.rewarded).length };
}

/** Coupons listed in a customer's My rewards: live, marked to show, and not used up by them. */
export async function rewardsFor(sub: string, day: string) {
  const coupons = (await livePromotions("coupon", day)).filter((p) => p.showInRewards);
  const out: Promotion[] = [];
  for (const p of coupons) {
    const usage = await usageOf(p.id, sub);
    if ((p.limits.perCustomer && usage.mine >= p.limits.perCustomer) || (p.limits.totalUses && usage.total >= p.limits.totalUses) || (p.limits.budget && usage.spent >= p.limits.budget)) continue;
    out.push(p);
  }
  return out;
}
/** Points held by unpaid bookings, which come back if they are never paid. */
export async function heldPoints(sub: string) {
  return Number((await (await ready()).prepare("SELECT coalesce(sum(points),0) AS n FROM promo_uses WHERE sub=? AND state='held'").bind(sub).first<number>("n")) || 0);
}
/** How many times the customer has completed each mission. */
export async function missionProgress(sub: string) {
  const list = (await (await ready()).prepare("SELECT ref FROM promo_ledger WHERE sub=? AND reason='mission'").bind(sub).all<{ ref: string }>()).results, done: Record<string, number> = {};
  for (const { ref } of list) { const id = ref.split(":")[0]; done[id] = (done[id] || 0) + 1; }
  return done;
}