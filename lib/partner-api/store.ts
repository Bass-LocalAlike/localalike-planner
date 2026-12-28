import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { partner } from "../website/programs";
import { allowText, permitted } from "./allow";
import { PartnerError, type Kind, type Mode, type Scope } from "./model";

// Partners, their tokens, the trips on sale to them and the record of what they asked. Bookings are in bookings.ts.

export async function partnerDb() {
  const db = env.DB;
  if (!db) throw new PartnerError("INTERNAL_SERVER_ERROR", "Storage is unavailable. Try again.", 503);
  await oncePerDatabase(db, "partner_api_v1", () => db.batch([
    "CREATE TABLE IF NOT EXISTS partner_api_accounts(id TEXT PRIMARY KEY,sub TEXT UNIQUE,email TEXT NOT NULL UNIQUE,business TEXT NOT NULL,contact TEXT NOT NULL,phone TEXT NOT NULL DEFAULT '',kind TEXT NOT NULL DEFAULT 'direct',status TEXT NOT NULL DEFAULT 'active',contract TEXT NOT NULL DEFAULT '',org TEXT NOT NULL DEFAULT '',credit INTEGER,terms TEXT NOT NULL DEFAULT '',terms_at TEXT NOT NULL DEFAULT '',created TEXT NOT NULL,created_by TEXT NOT NULL,updated TEXT NOT NULL,updated_by TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS partner_api_tokens(id TEXT PRIMARY KEY,account TEXT NOT NULL,hash TEXT NOT NULL UNIQUE,last TEXT NOT NULL,name TEXT NOT NULL,mode TEXT NOT NULL,scopes TEXT NOT NULL,created TEXT NOT NULL,created_by TEXT NOT NULL,expires INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0,revoked TEXT NOT NULL DEFAULT '',revoked_by TEXT NOT NULL DEFAULT '',replaced_by TEXT NOT NULL DEFAULT '',form TEXT NOT NULL UNIQUE)",
    "CREATE INDEX IF NOT EXISTS partner_api_tokens_account ON partner_api_tokens(account)",
    "CREATE TABLE IF NOT EXISTS partner_api_trips(slug TEXT PRIMARY KEY,added TEXT NOT NULL,added_by TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS partner_api_settings(name TEXT PRIMARY KEY,value TEXT NOT NULL,updated TEXT NOT NULL,updated_by TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS partner_api_bookings(account TEXT NOT NULL,mode TEXT NOT NULL,uuid TEXT NOT NULL,order_id TEXT NOT NULL UNIQUE,kind TEXT NOT NULL,slug TEXT NOT NULL,option_id TEXT NOT NULL,option_label TEXT NOT NULL,title TEXT NOT NULL,day TEXT NOT NULL,units TEXT NOT NULL,quantity INTEGER NOT NULL,pricing TEXT NOT NULL,amount INTEGER NOT NULL,reference TEXT NOT NULL DEFAULT '',contact TEXT NOT NULL DEFAULT '{}',notes TEXT NOT NULL DEFAULT '',expires INTEGER NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL,confirmed TEXT NOT NULL DEFAULT '',cancelled TEXT NOT NULL DEFAULT '',cancel_requested TEXT NOT NULL DEFAULT '',cancel_reason TEXT NOT NULL DEFAULT '',PRIMARY KEY(account,mode,uuid))",
    "CREATE INDEX IF NOT EXISTS partner_api_bookings_day ON partner_api_bookings(account,mode,day)",
    "CREATE TABLE IF NOT EXISTS partner_api_log(at INTEGER NOT NULL,account TEXT NOT NULL,token TEXT NOT NULL,mode TEXT NOT NULL,action TEXT NOT NULL,status INTEGER NOT NULL,error TEXT NOT NULL DEFAULT '',ms INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS partner_api_log_at ON partner_api_log(at)",
    "CREATE INDEX IF NOT EXISTS partner_api_log_account ON partner_api_log(account,at)",
    "CREATE TABLE IF NOT EXISTS partner_api_rate(token TEXT NOT NULL,kind TEXT NOT NULL,minute INTEGER NOT NULL,used INTEGER NOT NULL,PRIMARY KEY(token,kind,minute))",
    "CREATE TABLE IF NOT EXISTS partner_api_sessions(hash TEXT PRIMARY KEY,sub TEXT NOT NULL,email TEXT NOT NULL,name TEXT NOT NULL,expires INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS partner_api_changes(at TEXT NOT NULL,account TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '')",
  ].map((sql) => db.prepare(sql))));
  // Added after the first release: where a token may be used from. A database that already has the column says so, and that is fine.
  await oncePerDatabase(db, "partner_api_v2", () => db.prepare("ALTER TABLE partner_api_tokens ADD COLUMN allow TEXT NOT NULL DEFAULT ''").run().catch((error) => { if (!/duplicate column/i.test(String((error as Error)?.message))) throw error; }));
  return db;
}

const now = () => new Date().toISOString();
const random = (bytes: number) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** Tokens and sessions are long random values, so a plain SHA-256 cannot be guessed back. Only this is stored. */
export async function hashOf(secret: string) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const text = (value: unknown, label: string, max: number, required = true) => {
  const clean = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim() : "";
  if (required && !clean) throw new PartnerError("BAD_REQUEST", `${label} is required.`);
  if (clean.length > max) throw new PartnerError("BAD_REQUEST", `${label} is too long.`);
  return clean;
};
const changed = (db: Awaited<ReturnType<typeof partnerDb>>, account: string, actor: string, action: string, detail = "") => db.prepare("INSERT INTO partner_api_changes(at,account,actor,action,detail) VALUES(?,?,?,?,?)").bind(now(), account, actor, action, detail);

/* ---------- partners ---------- */
export type Account = { id: string; sub: string | null; email: string; business: string; contact: string; phone: string; kind: Kind; status: "active" | "suspended"; contract: "" | "requested" | "approved" | "declined"; org: string; credit: number | null; terms: string; terms_at: string; created: string };
const ACCOUNT = "id,sub,email,business,contact,phone,kind,status,contract,org,credit,terms,terms_at,created";
export type Person = { sub: string; email: string; name: string };
/** Raise this when the API terms on the partner site change in a way partners must accept again. */
export const TERMS_VERSION = "2026-12-28";

export async function accountById(id: string) {
  return (await (await partnerDb()).prepare(`SELECT ${ACCOUNT} FROM partner_api_accounts WHERE id=?`).bind(id).first<Account>()) || null;
}
/** The signed-in person's partner account. One the team made waits for its owner under the same verified address. */
export async function accountFor(person: Person) {
  const db = await partnerDb(), mine = `SELECT ${ACCOUNT} FROM partner_api_accounts WHERE sub=?`;
  const found = await db.prepare(mine).bind(person.sub).first<Account>();
  if (found) return found;
  const taken = await db.prepare("UPDATE partner_api_accounts SET sub=? WHERE email=? AND sub IS NULL").bind(person.sub, person.email.toLowerCase()).run();
  return taken.meta.changes ? (await db.prepare(mine).bind(person.sub).first<Account>()) || null : null;
}
type Profile = { business?: unknown; contact?: unknown; phone?: unknown };
const profile = (input: Profile) => ({ business: text(input.business, "Business name", 120), contact: text(input.contact, "Contact name", 120), phone: text(input.phone, "Phone", 30, false) });

/** A new partner that pays through Local Alike. It works at once: nobody has to approve it. */
export async function join(person: Person, input: Profile & { terms?: unknown; contract?: unknown }) {
  if (input.terms !== TERMS_VERSION) throw new PartnerError("BAD_REQUEST", "Accept the API terms first.");
  const db = await partnerDb(), id = "PA-" + random(9), at = now(), p = profile(input), wants = input.contract === "yes" ? "requested" : "";
  const made = await db.prepare("INSERT OR IGNORE INTO partner_api_accounts(id,sub,email,business,contact,phone,contract,terms,terms_at,created,created_by,updated,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id, person.sub, person.email.toLowerCase(), p.business, p.contact, p.phone, wants, TERMS_VERSION, at, at, person.email, at, person.email).run();
  const account = await accountFor(person);
  if (!account) throw new PartnerError("BAD_REQUEST", "This email address already belongs to another partner. Contact Local Alike.");
  if (made.meta.changes) await changed(db, id, person.email, "joined", wants ? "asked for a contract" : "").run();
  return account;
}
export async function acceptTerms(account: Account, person: Person) {
  const db = await partnerDb();
  await db.batch([db.prepare("UPDATE partner_api_accounts SET terms=?,terms_at=? WHERE id=?").bind(TERMS_VERSION, now(), account.id), changed(db, account.id, person.email, "accepted terms", TERMS_VERSION)]);
}
export async function askContract(account: Account, person: Person) {
  const db = await partnerDb();
  const done = await db.prepare("UPDATE partner_api_accounts SET contract='requested',updated=?,updated_by=? WHERE id=? AND kind='direct' AND contract IN ('','declined')").bind(now(), person.email, account.id).run();
  if (done.meta.changes) await changed(db, account.id, person.email, "asked for a contract").run();
}

/** Added by the team in the back office. The person opens it by signing in with the same Google address. */
export async function addPartner(actor: string, input: Profile & { email?: unknown }) {
  const email = text(input.email, "Email", 160).toLowerCase(), p = profile(input), db = await partnerDb(), id = "PA-" + random(9), at = now();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new PartnerError("BAD_REQUEST", "Enter a valid email address.");
  const made = await db.prepare("INSERT OR IGNORE INTO partner_api_accounts(id,email,business,contact,phone,created,created_by,updated,updated_by) VALUES(?,?,?,?,?,?,?,?,?)").bind(id, email, p.business, p.contact, p.phone, at, actor, at, actor).run();
  if (!made.meta.changes) throw new PartnerError("BAD_REQUEST", "This email address already has a partner account.");
  await changed(db, id, actor, "added").run();
  return id;
}
/**
 * An Admin approves a contract: from now on this partner books without paying first. It needs a reseller agreement
 * that is in force, because its prices come from there; approving never creates one.
 */
export async function approveContract(actor: string, id: string, input: { org?: unknown; credit?: unknown }) {
  const org = text(input.org, "Reseller account", 160).toLowerCase(), db = await partnerDb();
  if (!(await partner(org))) throw new PartnerError("BAD_REQUEST", "Choose a reseller whose access is active. Add it under Resellers first.");
  const baht = input.credit === "" || input.credit == null ? null : Number(input.credit);
  if (baht !== null && !(Number.isFinite(baht) && baht > 0 && baht <= 100_000_000)) throw new PartnerError("BAD_REQUEST", "Enter the ceiling in baht, or leave it empty.");
  const done = await db.prepare("UPDATE partner_api_accounts SET kind='contract',contract='approved',org=?,credit=?,updated=?,updated_by=? WHERE id=?").bind(org, baht === null ? null : Math.round(baht * 100), now(), actor, id).run();
  if (!done.meta.changes) throw new PartnerError("BAD_REQUEST", "This partner was not found.");
  await changed(db, id, actor, "contract approved", `${org}${baht === null ? ", no ceiling" : `, ceiling ฿${baht}`}`).run();
}
/** Back to paying first. Bookings already made on the contract keep it. */
export async function endContract(actor: string, id: string) {
  const db = await partnerDb(), before = await accountById(id);
  if (!before) throw new PartnerError("BAD_REQUEST", "This partner was not found.");
  await db.batch([db.prepare("UPDATE partner_api_accounts SET kind='direct',contract='declined',updated=?,updated_by=? WHERE id=?").bind(now(), actor, id), changed(db, id, actor, before.kind === "contract" ? "contract ended" : "contract declined")]);
}
/** A suspended partner's tokens stop working at once. Its bookings stay. */
export async function setStatus(actor: string, id: string, status: "active" | "suspended") {
  const db = await partnerDb();
  await db.batch([db.prepare("UPDATE partner_api_accounts SET status=?,updated=?,updated_by=? WHERE id=?").bind(status, now(), actor, id), changed(db, id, actor, status === "active" ? "opened again" : "suspended")]);
}
export async function listPartners() {
  const db = await partnerDb();
  return (await db.prepare(`SELECT ${ACCOUNT.split(",").map((c) => "a." + c).join(",")},
    (SELECT count(*) FROM partner_api_tokens t WHERE t.account=a.id AND t.revoked='' AND t.expires>?) AS tokens,
    (SELECT max(used) FROM partner_api_tokens t WHERE t.account=a.id) AS used,
    (SELECT count(*) FROM partner_api_bookings b WHERE b.account=a.id AND b.mode='live' AND b.confirmed<>'') AS bookings,
    (SELECT coalesce(sum(o.amount),0) FROM partner_api_bookings b JOIN website_orders o ON o.id=b.order_id WHERE b.account=a.id AND b.mode='live' AND o.payment='contract' AND o.handling<>'cancelled') AS owed
    FROM partner_api_accounts a ORDER BY a.contract='requested' DESC,a.business COLLATE NOCASE LIMIT 500`).bind(Date.now()).all<Account & { tokens: number; used: number | null; bookings: number; owed: number }>()).results;
}

/* ---------- tokens ---------- */
export type Token = { id: string; account: string; last: string; name: string; mode: Mode; scopes: string; created: string; created_by: string; expires: number; used: number; revoked: string; replaced_by: string; allow: string };
const TOKEN = "id,account,last,name,mode,scopes,created,created_by,expires,used,revoked,replaced_by,allow";
const DAY = 86_400_000, MOST_TOKENS = 10;
/** How long the old token still works after it is replaced, so the partner can change it without a gap. */
export const OVERLAP_HOURS = 24;
export const TOKEN_DAYS = [90, 365];
export const tokenOpen = (token: Pick<Token, "revoked" | "expires">, at = Date.now()) => !token.revoked && token.expires > at;

export async function listTokens(account: string) {
  return (await (await partnerDb()).prepare(`SELECT ${TOKEN} FROM partner_api_tokens WHERE account=? ORDER BY revoked<>'',created DESC LIMIT 100`).bind(account).all<Token>()).results;
}
/**
 * Makes a token and gives back its value, the only time it exists outside the partner's hands. `form` is a one-time
 * id: sending the same form again makes nothing and returns null.
 */
export async function makeToken(actor: string, account: Account, input: { name?: unknown; mode?: unknown; book?: unknown; days?: unknown; form?: unknown; replaces?: string; allowKind?: unknown; allow?: unknown }): Promise<string | null> {
  if (account.status !== "active") throw new PartnerError("FORBIDDEN", "This partner is suspended.");
  const db = await partnerDb(), at = Date.now();
  const old = input.replaces ? await db.prepare(`SELECT ${TOKEN} FROM partner_api_tokens WHERE id=? AND account=?`).bind(input.replaces, account.id).first<Token>() : null;
  if (input.replaces && !(old && tokenOpen(old) && !old.replaced_by)) throw new PartnerError("BAD_REQUEST", "This token cannot be replaced any more.");
  const form = text(input.form, "Form", 64), name = old ? old.name : text(input.name, "Token name", 60), mode: Mode = old ? old.mode : input.mode === "live" ? "live" : "test";
  const days = TOKEN_DAYS.includes(Number(input.days)) ? Number(input.days) : 365, scopes = old ? old.scopes : input.book ? "read,book" : "read", allow = old ? old.allow : allowText(input.allowKind, input.allow);
  const id = "PT-" + random(9), value = `la_${mode}_${random(32)}`;
  const made = await db.prepare(`INSERT OR IGNORE INTO partner_api_tokens(id,account,hash,last,name,mode,scopes,created,created_by,expires,form,allow) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM partner_api_tokens WHERE account=? AND revoked='' AND expires>?)<?`)
    .bind(id, account.id, await hashOf(value), value.slice(-4), name, mode, scopes, new Date(at).toISOString(), actor, at + days * DAY, form, allow, account.id, at, MOST_TOKENS + (old ? 1 : 0)).run();
  if (!made.meta.changes) {
    if (await db.prepare("SELECT 1 AS yes FROM partner_api_tokens WHERE form=?").bind(form).first()) return null;
    throw new PartnerError("BAD_REQUEST", `A partner can have ${MOST_TOKENS} open tokens. Revoke one first.`);
  }
  await db.batch([
    ...(old ? [db.prepare("UPDATE partner_api_tokens SET expires=min(expires,?),replaced_by=? WHERE id=?").bind(at + OVERLAP_HOURS * 3600_000, id, old.id)] : []),
    changed(db, account.id, actor, old ? "token replaced" : "token made", `${mode} · ${name} · …${value.slice(-4)}`),
  ]);
  return value;
}
export async function revokeToken(actor: string, account: string, id: string) {
  const db = await partnerDb();
  const done = await db.prepare("UPDATE partner_api_tokens SET revoked=?,revoked_by=? WHERE id=? AND account=? AND revoked=''").bind(now(), actor, id, account).run();
  if (done.meta.changes) await changed(db, account, actor, "token revoked", id).run();
  return !!done.meta.changes;
}

/** Changes where an open token may be used from. It applies to the next request. */
export async function setAllow(actor: string, account: string, id: string, kind: unknown, value: unknown) {
  const db = await partnerDb(), allow = allowText(kind, value);
  const done = await db.prepare("UPDATE partner_api_tokens SET allow=? WHERE id=? AND account=? AND revoked=''").bind(allow, id, account).run();
  if (done.meta.changes) await changed(db, account, actor, "token addresses", `${id} · ${allow ? allow.split("\n").length + " listed" : "anywhere"}`).run();
  return !!done.meta.changes;
}

export type Caller = { account: Account; token: string; mode: Mode; scopes: Scope[] };
/** Who is calling. Read again on every request, so revoking or suspending works at once. */
export async function callerOf(request: Request): Promise<Caller> {
  const header = request.headers.get("authorization") || "";
  if (!header) throw new PartnerError("UNAUTHORIZED", "Send your token as: Authorization: Bearer la_live_…", 401);
  const value = /^Bearer (la_(?:test|live)_[A-Za-z0-9_-]{43})$/.exec(header)?.[1];
  const refused = () => new PartnerError("FORBIDDEN", "This token is not valid, has expired or was revoked.", 403);
  if (!value) throw refused();
  const db = await partnerDb(), row = await db.prepare(`SELECT ${TOKEN} FROM partner_api_tokens WHERE hash=?`).bind(await hashOf(value)).first<Token>(), at = Date.now();
  if (!row || !tokenOpen(row, at)) throw refused();
  const address = request.headers.get("cf-connecting-ip");
  if (!(await permitted(row.allow, address))) throw new PartnerError("FORBIDDEN", `This token cannot be used from your address${address ? ` (${address})` : ""}. Change its allowed addresses in your partner account.`, 403);
  const account = await accountById(row.account);
  if (!account || account.status !== "active") throw new PartnerError("FORBIDDEN", "This partner account is suspended. Contact Local Alike.", 403);
  // A contract partner's prices and right to pay later end with its reseller agreement.
  if (account.kind === "contract" && !(await partner(account.org))) throw new PartnerError("FORBIDDEN", "Your agreement with Local Alike is not active. Contact Local Alike.", 403);
  if (at - row.used > 60_000) await db.prepare("UPDATE partner_api_tokens SET used=? WHERE id=?").bind(at, row.id).run();
  return { account, token: row.id, mode: row.mode, scopes: row.scopes.split(",") as Scope[] };
}

/* ---------- limits and the request record ---------- */
export const LIMITS = { read: 120, book: 30 } as const;
export async function underLimit(token: string, kind: keyof typeof LIMITS) {
  const db = await partnerDb(), minute = Math.floor(Date.now() / 60_000);
  const row = await db.prepare("INSERT INTO partner_api_rate(token,kind,minute,used) VALUES(?,?,?,1) ON CONFLICT(token,kind,minute) DO UPDATE SET used=used+1 RETURNING used").bind(token, kind, minute).first<{ used: number }>();
  return Number(row?.used) <= LIMITS[kind];
}
export const LOG_DAYS = 30;
/** What was asked and how it went: never a token, a body, an address or anything about a traveller. */
export async function record(entry: { account: string; token: string; mode: string; action: string; status: number; error: string; ms: number }) {
  const db = await partnerDb(), at = Date.now();
  await db.prepare("INSERT INTO partner_api_log(at,account,token,mode,action,status,error,ms) VALUES(?,?,?,?,?,?,?,?)").bind(at, entry.account, entry.token, entry.mode, entry.action, entry.status, entry.error, entry.ms).run();
  // Now and then, old rows go. Nothing depends on when.
  if (Math.random() < 0.01) await db.batch([db.prepare("DELETE FROM partner_api_log WHERE at<?").bind(at - LOG_DAYS * DAY), db.prepare("DELETE FROM partner_api_rate WHERE minute<?").bind(Math.floor(at / 60_000) - 60), db.prepare("DELETE FROM partner_api_sessions WHERE expires<?").bind(at)]);
}
export type LogRow = { at: number; account: string; business: string | null; token_name: string | null; mode: string; action: string; status: number; error: string; ms: number };
export async function recentRequests(options: { account?: string; errors?: boolean; mode?: Mode } = {}) {
  return (await (await partnerDb()).prepare("SELECT l.at,l.account,a.business,t.name AS token_name,l.mode,l.action,l.status,l.error,l.ms FROM partner_api_log l LEFT JOIN partner_api_accounts a ON a.id=l.account LEFT JOIN partner_api_tokens t ON t.id=l.token WHERE (?1='' OR l.account=?1) AND (?2=0 OR l.status>=400) AND (?3='' OR l.mode=?3) ORDER BY l.at DESC LIMIT 100").bind(options.account || "", options.errors ? 1 : 0, options.mode || "").all<LogRow>()).results;
}

/* ---------- trips on sale to partners, and the cancellation cutoff ---------- */
export async function tripsOn() {
  return new Set((await (await partnerDb()).prepare("SELECT slug FROM partner_api_trips").all<{ slug: string }>()).results.map((row) => row.slug));
}
export async function setTrip(actor: string, slug: string, on: boolean) {
  const db = await partnerDb();
  await db.batch([on ? db.prepare("INSERT OR IGNORE INTO partner_api_trips(slug,added,added_by) VALUES(?,?,?)").bind(slug, now(), actor) : db.prepare("DELETE FROM partner_api_trips WHERE slug=?").bind(slug), changed(db, "", actor, on ? "trip switched on" : "trip switched off", slug)]);
}
export const DEFAULT_CUTOFF_DAYS = 7;
/** Days before travel until which a contract booking can still be cancelled through the API. */
export async function cutoffDays() {
  const saved = Number(await (await partnerDb()).prepare("SELECT value FROM partner_api_settings WHERE name='cutoff_days'").first<string>("value"));
  return Number.isInteger(saved) && saved >= 1 ? saved : DEFAULT_CUTOFF_DAYS;
}
export async function setCutoffDays(actor: string, value: unknown) {
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new PartnerError("BAD_REQUEST", "Enter 1 to 90 days.");
  const db = await partnerDb();
  await db.batch([db.prepare("INSERT OR REPLACE INTO partner_api_settings(name,value,updated,updated_by) VALUES('cutoff_days',?,?,?)").bind(String(days), now(), actor), changed(db, "", actor, "cancellation cutoff", days + " days")]);
}

/* ---------- signing in on the partner site ---------- */
const COOKIE = "__Host-la-partner", HOURS = 12;
export const sessionCookie = (value: string) => `${COOKIE}=${value}; Path=/; Max-Age=${value ? HOURS * 3600 : 0}; Secure; HttpOnly; SameSite=Lax`;
const sessionOf = (request: Request) => new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`).exec(request.headers.get("cookie") || "")?.[1] || "";
export async function signIn(person: Person) {
  const value = random(32);
  await (await partnerDb()).prepare("INSERT INTO partner_api_sessions(hash,sub,email,name,expires) VALUES(?,?,?,?,?)").bind(await hashOf(value), person.sub, person.email.toLowerCase(), person.name, Date.now() + HOURS * 3600_000).run();
  return value;
}
export async function signedIn(request: Request): Promise<Person | null> {
  const value = sessionOf(request);
  return value ? (await (await partnerDb()).prepare("SELECT sub,email,name FROM partner_api_sessions WHERE hash=? AND expires>?").bind(await hashOf(value), Date.now()).first<Person>()) || null : null;
}
export async function signOut(request: Request) {
  const value = sessionOf(request);
  if (value) await (await partnerDb()).prepare("DELETE FROM partner_api_sessions WHERE hash=?").bind(await hashOf(value)).run();
}
/** Every token that still works, for the back office. */
export async function openTokens() {
  return (await (await partnerDb()).prepare(`SELECT ${TOKEN} FROM partner_api_tokens WHERE revoked='' AND expires>? ORDER BY created DESC LIMIT 1000`).bind(Date.now()).all<Token>()).results;
}