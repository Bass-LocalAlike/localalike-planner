import { env } from "cloudflare:workers";
import { LIST_PAGE_SIZE, pageWindow } from "../list-pager";
import { ContentError } from "./model";
import { orderTable, validOrderId, validateCustomer, type Order } from "./orders";
import { key, requests, today, type Lead } from "./requests";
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

const CLAIM_TRIES = 8, CLAIM_WINDOW = 3600_000;
/** Adds a booking made elsewhere. The number and the email on the booking must both match; tries are limited per email. */
export async function claimOrder(profile: string, orderId: string, email: string) {
  const id = orderId.trim().toUpperCase(), mail = email.trim().toLowerCase().slice(0, 160), db = await database(), now = Date.now();
  await db.prepare("DELETE FROM website_claims WHERE at<?").bind(now - CLAIM_WINDOW).run();
  const tries = await db.prepare("SELECT count(*) AS total FROM website_claims WHERE email=?").bind(mail).first<number>("total");
  if ((tries || 0) >= CLAIM_TRIES) return "busy" as const;
  const found = validOrderId(id) && mail ? await db.prepare("SELECT id FROM website_orders WHERE id=? AND lower(customer_email)=?").bind(id, mail).first<string>("id") : null;
  if (!found) {
    await db.prepare("INSERT INTO website_claims(email,at) VALUES(?,?)").bind(mail, now).run();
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
  await db.batch(["website_requests", "website_order_profiles", "website_profiles"].map((table) => db.prepare(`UPDATE ${table} SET profile=? WHERE profile=?`).bind(to, from)));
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
/** Opens the account's trips and brings along what this device already had, unless that belongs to another account. */
export async function signInTraveller(person: GooglePerson, current: string) {
  const db = await database();
  // A new account gets a new name, so the one this device used before no longer opens anything.
  await db.prepare("INSERT INTO website_accounts(sub,profile,email,name,updated) VALUES(?,?,?,?,?) ON CONFLICT(sub) DO UPDATE SET email=excluded.email,name=excluded.name,updated=excluded.updated").bind(person.sub, key(), person.email, person.name, Date.now()).run();
  const own = (await db.prepare("SELECT profile FROM website_accounts WHERE sub=?").bind(person.sub).first<string>("profile"))!;
  if (current && current !== own && !(await travellerAccount(current))) {
    await db.batch([
      ...["website_requests", "website_order_profiles", "website_profiles"].map((table) => db.prepare(`UPDATE OR IGNORE ${table} SET profile=? WHERE profile=?`).bind(own, current)),
      // What could not move is already in the account: the same booking, or saved details it keeps.
      ...["website_order_profiles", "website_profiles", "website_transfer"].map((table) => db.prepare(`DELETE FROM ${table} WHERE profile=?`).bind(current)),
    ]);
    await moveChat(current, own);
  }
  return own;
}
export async function unlinkGoogle(profile: string) {
  await (await database()).prepare("DELETE FROM website_accounts WHERE profile=?").bind(profile).run();
}

export type TravellerTrip =
  | { source: "request"; lead: Lead; people: number; payment: string; sent: boolean }
  | { source: "order"; order: Pick<Order, "id" | "tripSlug" | "tripTitle" | "optionLabel" | "travelDate" | "quantity" | "amount" | "payment" | "handling"> & { sent?: number; own?: number } };
const MINE = `WITH mine AS (
  SELECT 'request' AS source,id,day,created,CASE WHEN day>=?2 AND kind NOT LIKE 'cancelled-%' THEN 1 ELSE 0 END AS ahead FROM website_requests WHERE profile=?1
  UNION ALL
  SELECT 'order',o.id,o.travel_date,p.created,CASE WHEN o.travel_date>=?2 AND o.payment IN ('paid','review','pending') AND o.handling<>'cancelled' THEN 1 ELSE 0 END
  FROM website_order_profiles p JOIN website_orders o ON o.id=p.order_id
  WHERE p.profile=?1 AND NOT EXISTS (SELECT 1 FROM website_requests r WHERE r.order_id=o.id AND r.profile=?1))`;
/** One page of a visitor's bookings: upcoming soonest first, or history latest first. */
export async function travellerTrips(profile: string, past: boolean, page: number) {
  const empty = { trips: [] as TravellerTrip[], upcoming: 0, history: 0, view: pageWindow(0, 0) };
  if (!profile) return empty;
  const db = await database(), day = today();
  const sums = await db.prepare(`${MINE} SELECT count(*) AS total,coalesce(sum(ahead),0) AS ahead FROM mine`).bind(profile, day).first<{ total: number; ahead: number }>();
  const upcoming = sums?.ahead || 0, history = (sums?.total || 0) - upcoming, view = pageWindow(past ? history : upcoming, page);
  const rows = (await db.prepare(`${MINE} SELECT source,id FROM mine WHERE ahead=?3 ORDER BY day ${past ? "DESC" : "ASC"},created DESC,id DESC LIMIT ?4 OFFSET ?5`).bind(profile, day, past ? 0 : 1, LIST_PAGE_SIZE, view.start).all<{ source: string; id: string }>()).results;
  const ids = (source: string) => rows.filter((r) => r.source === source).map((r) => r.id), marks = (list: string[]) => list.map(() => "?").join(",");
  const asked = ids("request"), paid = ids("order");
  // Group size and payment come with the rows, so twenty trips do not need twenty more queries.
  const leads = asked.length ? (await db.prepare(`SELECT r.id,r.kind,r.slug,r.day,r.guests,r.minimum,r.title,r.images,r.amount,r.share,r.confirmed,r.revision,r.order_id,
    CASE WHEN r.kind='interest' THEN (SELECT sum(o.guests) FROM website_requests o WHERE o.kind='interest' AND o.slug=r.slug AND o.day=r.day) ELSE r.guests END AS people,
    coalesce((SELECT payment FROM website_orders w WHERE w.id=r.order_id),'') AS payment,
    EXISTS(SELECT 1 FROM website_travellers s WHERE s.order_id=r.order_id) AS sent FROM website_requests r WHERE r.id IN (${marks(asked)})`).bind(...asked).all<Lead & { sent: number }>()).results : [];
  const orders = paid.length ? (await db.prepare(`SELECT id,trip_slug AS tripSlug,trip_title AS tripTitle,option_label AS optionLabel,travel_date AS travelDate,quantity,amount,payment,handling,EXISTS(SELECT 1 FROM website_travellers s WHERE s.order_id=website_orders.id) AS sent,EXISTS(SELECT 1 FROM website_order_profiles p WHERE p.order_id=website_orders.id AND p.profile=? AND p.claimed=0) AS own FROM website_orders WHERE id IN (${marks(paid)})`).bind(profile, ...paid).all<Extract<TravellerTrip, { source: "order" }>["order"]>()).results : [];
  const trips = rows.flatMap((row): TravellerTrip[] => {
    if (row.source === "order") { const order = orders.find((o) => o.id === row.id); return order ? [{ source: "order", order }] : []; }
    const lead = leads.find((l) => l.id === row.id);
    return lead ? [{ source: "request", lead, people: Number(lead.people), payment: lead.payment || "", sent: !!lead.sent }] : [];
  });
  return { trips, upcoming, history, view };
}
