import { env } from "cloudflare:workers";
import { LIST_PAGE_SIZE, pageWindow } from "../list-pager";
import { ContentError } from "./model";
import { orderTable, validOrderId, validateCustomer, type Order } from "./orders";
import { key, requests, today, validDay, type Lead } from "./requests";
import { moveChat } from "./chat";
import type { GooglePerson } from "./google-login";

// A visitor's own bookings and saved contact details. An opaque device cookie names the profile. Only that
// cookie, a one-time code from it, or the Google account it was linked to opens it.
export const TRAVELLER_COOKIE = "__Host-la-traveller";
const LIFETIME = 90 * 86400;
export const travellerId = (value?: string) => value?.match(/^[a-f0-9]{32}$/)?.[0] || "";
export const travellerOf = (request: Request) => travellerId(new RegExp(`(?:^|;\\s*)${TRAVELLER_COOKIE}=([a-f0-9]{32})(?:;|$)`).exec(request.headers.get("cookie") || "")?.[1]);
export const travellerCookie = (profile: string) => `${TRAVELLER_COOKIE}=${profile}; Path=/; Max-Age=${LIFETIME}; Secure; HttpOnly; SameSite=Lax`;

let ready: Promise<unknown> | undefined;
async function database() {
  const db = env.DB;
  if (!db) throw new ContentError("Storage unavailable", 503);
  ready ??= (async () => {
    await requests();
    await orderTable();
    await db.batch([
      "CREATE TABLE IF NOT EXISTS website_order_profiles(order_id TEXT NOT NULL,profile TEXT NOT NULL,claimed INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,PRIMARY KEY(order_id,profile))",
      "CREATE INDEX IF NOT EXISTS web_order_profile ON website_order_profiles(profile)",
      "CREATE TABLE IF NOT EXISTS website_profiles(profile TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL,phone TEXT NOT NULL,updated INTEGER NOT NULL)",
      "CREATE TABLE IF NOT EXISTS website_claims(email TEXT NOT NULL,at INTEGER NOT NULL)",
      "CREATE INDEX IF NOT EXISTS web_claims ON website_claims(email,at)",
      "CREATE TABLE IF NOT EXISTS website_travellers(order_id TEXT PRIMARY KEY,data TEXT NOT NULL,updated INTEGER NOT NULL)",
      "CREATE TABLE IF NOT EXISTS website_accounts(sub TEXT PRIMARY KEY,profile TEXT NOT NULL,email TEXT NOT NULL,name TEXT NOT NULL,updated INTEGER NOT NULL)",
      "CREATE INDEX IF NOT EXISTS web_account_profile ON website_accounts(profile)",
    ].map((sql) => db.prepare(sql)));
  })().catch((error) => { ready = undefined; throw error; });
  await ready;
  return db;
}

export const travellerDatabase = database;

/** Remembers which device started a paid booking, so it appears in My trips. */
export async function linkOrder(profile: string, orderId: string, claimed = false) {
  const db = await database();
  await db.prepare("INSERT OR IGNORE INTO website_order_profiles(order_id,profile,claimed,created) VALUES(?,?,?,?)").bind(orderId, profile, claimed ? 1 : 0, Date.now()).run();
}

const UNPAID_LIMIT = 10, UNPAID_WINDOW = 24 * 3600_000; // bookings started and left unpaid in one day
const OPEN_LIMIT = 5, OPEN_WINDOW = 40 * 60_000; // unpaid bookings one customer may hold; a payment page closes sooner than this
/** Whether this customer already holds as many unpaid bookings as one person may. Each keeps its seats until its page closes. */
export async function tooManyOpen(profile: string, email: string) {
  const row = await (await database()).prepare("SELECT count(*) AS total FROM website_orders WHERE payment='pending' AND handling='new' AND handled_by='' AND created_at>?1 AND ((?2<>'' AND customer_email=?2) OR (?3<>'' AND id IN (SELECT order_id FROM website_order_profiles WHERE profile=?3 AND claimed=0)))").bind(new Date(Date.now() - OPEN_WINDOW).toISOString(), email.toLowerCase(), profile).first<{ total: number }>();
  if (Number(row?.total || 0) >= OPEN_LIMIT) return true;
  // Holding seats again and again without paying: bookings this customer started in the last day that were never paid.
  const unpaid = await (await database()).prepare("SELECT count(*) AS total FROM website_orders WHERE payment IN ('pending','expired','failed') AND handled_by='' AND created_at>?1 AND ((?2<>'' AND customer_email=?2) OR (?3<>'' AND id IN (SELECT order_id FROM website_order_profiles WHERE profile=?3 AND claimed=0)))").bind(new Date(Date.now() - UNPAID_WINDOW).toISOString(), email.toLowerCase(), profile).first<{ total: number }>();
  return Number(unpaid?.total || 0) >= UNPAID_LIMIT;
}

const CLAIM_TRIES = 8, CLAIM_WINDOW = 3600_000;
/** Adds a booking made elsewhere, except a partner's contract booking: its amount is the partner's own price. The number and the email on the booking must both match. Wrong tries are limited for the person trying, never for the email they typed: that would let a stranger lock the real customer out. */
export async function claimOrder(profile: string, orderId: string, email: string) {
  const id = orderId.trim().toUpperCase(), mail = email.trim().toLowerCase().slice(0, 160), db = await database(), now = Date.now();
  // The column is called email from when tries were counted by email; it holds the account or device that tried.
  const who = "by:" + ((await travellerSub(profile)) || profile);
  await db.prepare("DELETE FROM website_claims WHERE at<?").bind(now - CLAIM_WINDOW).run();
  const tries = await db.prepare("SELECT count(*) AS total FROM website_claims WHERE email=?").bind(who).first<number>("total");
  if ((tries || 0) >= CLAIM_TRIES) return "busy" as const;
  const found = validOrderId(id) && mail ? await db.prepare("SELECT id FROM website_orders WHERE id=? AND lower(customer_email)=? AND payment<>'contract'").bind(id, mail).first<string>("id") : null;
  if (!found) {
    await db.prepare("INSERT INTO website_claims(email,at) VALUES(?,?)").bind(who, now).run();
    return "missing" as const;
  }
  await linkOrder(profile, id, true);
  return "added" as const;
}

export type Details = { name: string; email: string; phone: string; saved: boolean; google?: boolean };
/** Saved details, or the ones used in this device's latest own booking. Claimed bookings never supply details. */
export async function travellerDetails(profile: string): Promise<Details | null> {
  if (!profile) return null;
  const db = await database();
  const saved = await db.prepare("SELECT name,email,phone FROM website_profiles WHERE profile=?").bind(profile).first<Omit<Details, "saved">>();
  if (saved) return { ...saved, saved: true };
  const used = await db.prepare(`SELECT name,email,phone FROM (
    SELECT name,email,phone,created FROM website_requests WHERE profile=?1
    UNION ALL SELECT o.customer_name,o.customer_email,o.customer_phone,p.created FROM website_order_profiles p JOIN website_orders o ON o.id=p.order_id WHERE p.profile=?1 AND p.claimed=0 AND o.customer_email<>''
  ) ORDER BY created DESC LIMIT 1`).bind(profile).first<Omit<Details, "saved">>();
  if (used) return { ...used, saved: false };
  const account = await travellerAccount(profile);
  return account ? { ...account, phone: "", saved: false, google: true } : null;
}
export async function saveDetails(profile: string, input: { name: string; email: string; phone: string }) {
  const { name, email, phone } = validateCustomer(input), db = await database();
  await db.prepare("INSERT OR REPLACE INTO website_profiles(profile,name,email,phone,updated) VALUES(?,?,?,?,?)").bind(profile, name, email, phone, Date.now()).run();
}
export async function forgetDetails(profile: string) {
  await (await database()).prepare("DELETE FROM website_profiles WHERE profile=?").bind(profile).run();
}

// Eight characters without look-alikes: 32^8 possibilities, each code good for ten minutes and one use.
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const codeOf = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 32);
export async function transferCode(profile: string) {
  const db = await database(), code = [...crypto.getRandomValues(new Uint8Array(8))].map((n) => CODE_LETTERS[n % 32]).join("");
  await db.prepare("INSERT OR REPLACE INTO website_transfer(code,profile,expires) VALUES(?,?,?)").bind(code, profile, Date.now() + 600_000).run();
  return code;
}
export async function hasNothing(profile: string) {
  if (!profile) return true;
  return !(await (await database()).prepare("SELECT 1 AS one FROM website_requests WHERE profile=?1 UNION ALL SELECT 1 FROM website_order_profiles WHERE profile=?1 UNION ALL SELECT 1 FROM website_profiles WHERE profile=?1 LIMIT 1").bind(profile).first());
}
/** My trips opens on one device at a time: using a code gives it a new name, which the old device does not know. */
export async function moveProfile(code: string, current: string) {
  const db = await database(), from = await db.prepare("DELETE FROM website_transfer WHERE code=? AND expires>? RETURNING profile").bind(codeOf(code), Date.now()).first<string>("profile");
  if (!from) return "";
  const to = key();
  await db.batch(["website_requests", "website_order_profiles", "website_profiles", "website_pay_devices"].map((table) => db.prepare(`UPDATE ${table} SET profile=? WHERE profile=?`).bind(to, from)));
  await moveChat(from, to);
  // A Google account linked on either side keeps opening the same trips.
  await db.prepare("UPDATE website_accounts SET profile=?1 WHERE profile=?2 OR profile=?3").bind(to, from, current || from).run();
  // A chat started here before the move is kept when the other device had none.
  if (current) await moveChat(current, to);
  return to;
}

/* ---------- Google account ---------- */
export async function travellerAccount(profile: string) {
  if (!profile) return null;
  return (await (await database()).prepare("SELECT name,email FROM website_accounts WHERE profile=? ORDER BY updated DESC LIMIT 1").bind(profile).first<{ name: string; email: string }>()) || null;
}
/** The Google account (`sub`) signed in on this device, or "". Points and promotions belong to it, not to the device. */
export async function travellerSub(profile: string) {
  if (!profile) return "";
  return (await (await database()).prepare("SELECT sub FROM website_accounts WHERE profile=? ORDER BY updated DESC LIMIT 1").bind(profile).first<string>("sub")) || "";
}
/** Opens the account's trips and brings along what this device already had, unless that belongs to another account. */
export async function signInTraveller(person: GooglePerson, current: string) {
  const db = await database();
  // A new account gets a new name, so the one this device used before no longer opens anything.
  await db.prepare("INSERT INTO website_accounts(sub,profile,email,name,updated) VALUES(?,?,?,?,?) ON CONFLICT(sub) DO UPDATE SET email=excluded.email,name=excluded.name,updated=excluded.updated").bind(person.sub, key(), person.email, person.name, Date.now()).run();
  const own = (await db.prepare("SELECT profile FROM website_accounts WHERE sub=?").bind(person.sub).first<string>("profile"))!;
  if (current && current !== own && !(await travellerAccount(current))) {
    await db.batch([
      ...["website_requests", "website_order_profiles", "website_profiles", "website_pay_devices"].map((table) => db.prepare(`UPDATE OR IGNORE ${table} SET profile=? WHERE profile=?`).bind(own, current)),
      // What could not move is already in the account: the same booking, or saved details it keeps.
      ...["website_order_profiles", "website_profiles", "website_transfer"].map((table) => db.prepare(`DELETE FROM ${table} WHERE profile=?`).bind(current)),
    ]);
    await moveChat(current, own);
  }
  return own;
}

/**
 * Signing out gives a signed-in account a new name and moves everything to it, so a copy of the old cookie
 * opens nothing afterwards. It also signs the account out on its other devices; signing in again restores all of it.
 */
export async function retireProfile(profile: string) {
  if (!profile || !(await travellerAccount(profile))) return;
  const db = await database(), fresh = key();
  await db.batch([
    ...["website_requests", "website_order_profiles", "website_profiles", "website_pay_devices", "website_accounts"].map((table) => db.prepare(`UPDATE ${table} SET profile=? WHERE profile=?`).bind(fresh, profile)),
    db.prepare("DELETE FROM website_transfer WHERE profile=?").bind(profile),
  ]);
  await moveChat(profile, fresh);
}

/** `past`: travelled, cancelled or not paid. These come after the trips still ahead. */
export type TravellerTrip =
  | { source: "request"; past: boolean; lead: Lead; people: number; payment: string; handling: string; sent: boolean }
  | { source: "order"; past: boolean; order: Pick<Order, "id" | "createdAt" | "tripSlug" | "tripTitle" | "optionLabel" | "travelDate" | "quantity" | "amount" | "payment" | "handling" | "customerName" | "customerEmail" | "customerPhone"> & { sent?: number; own?: number } };
const MINE = `WITH mine AS (
  SELECT 'request' AS source,id,day,created,CASE WHEN day>=?2 AND kind NOT LIKE 'cancelled-%' THEN 1 ELSE 0 END AS ahead FROM website_requests WHERE profile=?1
  UNION ALL
  SELECT 'order',o.id,o.travel_date,p.created,CASE WHEN o.travel_date>=?2 AND o.payment IN ('paid','review','pending') AND o.handling<>'cancelled' THEN 1 ELSE 0 END
  FROM website_order_profiles p JOIN website_orders o ON o.id=p.order_id
  WHERE p.profile=?1 AND NOT EXISTS (SELECT 1 FROM website_requests r WHERE r.order_id=o.id AND r.profile=?1))`;
type Mine = { source: string; id: string; ahead: number };
/** One page of a visitor's bookings in one list: trips ahead soonest first, then the rest, latest first. */
export async function travellerTrips(profile: string, page: number) {
  const empty = { trips: [] as TravellerTrip[], total: 0, view: pageWindow(0, 0) };
  if (!profile) return empty;
  const db = await database(), day = today();
  const total = (await db.prepare(`${MINE} SELECT count(*) AS total FROM mine`).bind(profile, day).first<number>("total")) || 0, view = pageWindow(total, page);
  const rows = (await db.prepare(`${MINE} SELECT source,id,ahead FROM mine ORDER BY ahead DESC,CASE WHEN ahead=1 THEN day END ASC,day DESC,created DESC,id DESC LIMIT ?3 OFFSET ?4`).bind(profile, day, LIST_PAGE_SIZE, view.start).all<Mine>()).results;
  return { trips: await fill(profile, rows), total, view };
}
/** One booking of the visitor's, by request id or booking number. Nothing when it is not theirs. */
export async function travellerTrip(profile: string, id: string) {
  if (!profile || !id) return null;
  const db = await database(), rows = (await db.prepare(`${MINE} SELECT source,id,ahead FROM mine WHERE id=?3 LIMIT 1`).bind(profile, today(), id).all<Mine>()).results;
  return (await fill(profile, rows))[0] || null;
}
/** Takes a booking that is over off the visitor's list. The booking itself stays in the team's records. */
export const canRemove = (payment: string, closed: boolean) => !["paid", "review", "pending"].includes(payment) && (closed || payment === "failed" || payment === "expired");
export async function removeTrip(profile: string, id: string) {
  if (!profile || !id) return "cancel-missing" as const;
  const db = await database();
  const lead = await db.prepare("SELECT r.kind,r.day,r.order_id,coalesce((SELECT payment FROM website_orders w WHERE w.id=r.order_id),'') AS payment FROM website_requests r WHERE r.id=? AND r.profile=?").bind(id, profile).first<{ kind: string; day: string; order_id: string; payment: string }>();
  if (lead) {
    // A request that is still open must be cancelled first, so the team is not left with one nobody is following.
    if (["paid", "review", "pending"].includes(lead.payment) || !(lead.kind.startsWith("cancelled-") || !validDay(lead.day))) return "remove-open" as const;
    await db.batch([db.prepare("UPDATE website_requests SET profile='' WHERE id=? AND profile=?").bind(id, profile), db.prepare("DELETE FROM website_order_profiles WHERE order_id=? AND profile=? AND order_id<>''").bind(lead.order_id, profile)]);
    return "removed" as const;
  }
  const payment = await db.prepare("SELECT o.payment FROM website_order_profiles p JOIN website_orders o ON o.id=p.order_id WHERE p.order_id=? AND p.profile=?").bind(id, profile).first<string>("payment");
  if (payment == null) return "cancel-missing" as const;
  if (!canRemove(payment, false)) return "remove-open" as const;
  await db.prepare("DELETE FROM website_order_profiles WHERE order_id=? AND profile=?").bind(id, profile).run();
  return "removed" as const;
}
async function fill(profile: string, rows: Mine[]) {
  const db = await database();
  const ids = (source: string) => rows.filter((r) => r.source === source).map((r) => r.id), marks = (list: string[]) => list.map(() => "?").join(",");
  const asked = ids("request"), paid = ids("order");
  // Group size and payment come with the rows, so twenty trips do not need twenty more queries.
  const leads = asked.length ? (await db.prepare(`SELECT r.id,r.kind,r.slug,r.day,r.guests,r.minimum,r.name,r.email,r.phone,r.created,r.title,r.images,r.amount,r.share,r.confirmed,r.revision,r.order_id,
    CASE WHEN r.kind='interest' THEN (SELECT sum(o.guests) FROM website_requests o WHERE o.kind='interest' AND o.slug=r.slug AND o.day=r.day) ELSE r.guests END AS people,
    coalesce((SELECT payment FROM website_orders w WHERE w.id=r.order_id),'') AS payment,
    coalesce((SELECT handling FROM website_orders w WHERE w.id=r.order_id),'') AS handling,
    EXISTS(SELECT 1 FROM website_travellers s WHERE s.order_id=r.order_id) AS sent FROM website_requests r WHERE r.id IN (${marks(asked)})`).bind(...asked).all<Lead & { sent: number; handling: string }>()).results : [];
  const orders = paid.length ? (await db.prepare(`SELECT id,created_at AS createdAt,customer_name AS customerName,customer_email AS customerEmail,customer_phone AS customerPhone,trip_slug AS tripSlug,trip_title AS tripTitle,option_label AS optionLabel,travel_date AS travelDate,quantity,CASE WHEN option_label LIKE 'Booked via %' THEN 0 ELSE amount END AS amount,payment,handling,EXISTS(SELECT 1 FROM website_travellers s WHERE s.order_id=website_orders.id) AS sent,EXISTS(SELECT 1 FROM website_order_profiles p WHERE p.order_id=website_orders.id AND p.profile=? AND p.claimed=0) AS own FROM website_orders WHERE id IN (${marks(paid)})`).bind(profile, ...paid).all<Extract<TravellerTrip, { source: "order" }>["order"]>()).results : [];
  return rows.flatMap((row): TravellerTrip[] => {
    const past = !row.ahead;
    if (row.source === "order") { const order = orders.find((o) => o.id === row.id); return order ? [{ source: "order", past, order }] : []; }
    const lead = leads.find((l) => l.id === row.id);
    return lead ? [{ source: "request", past, lead, people: Number(lead.people), payment: lead.payment || "", handling: lead.handling || "", sent: !!lead.sent }] : [];
  });
}
