import "server-only";
import { env } from "cloudflare:workers";
import { refundTable } from "@/lib/finance/refunds";
import { customerValue, type CustomerBooking } from "./customer-value";
import {
  ACTIVITY_KINDS, CHANNELS, CLASS_LABELS, CrmError, ORG_TYPES, PERSON_CLASSES, RELATION_ROLES, derivedTimeline, lifecycle, normEmail, normPhone,
  normValue, partyId, resolveIdentity, spend, type Candidate, type Channel, type Known, type OrderFact, type PartyKind, type RequestFact, type TimelineEvent,
} from "./model";

// CRM storage on D1. Owns crm_* tables only; reads website_* tables, never writes them (docs/CRM-INTEGRATION.md).
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS crm_parties (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', legal_name TEXT NOT NULL DEFAULT '',
    org_type TEXT NOT NULL DEFAULT '', classes TEXT NOT NULL DEFAULT '[]', tags TEXT NOT NULL DEFAULT '[]', preferences TEXT NOT NULL DEFAULT '{}',
    language TEXT NOT NULL DEFAULT '', owner TEXT NOT NULL DEFAULT '', tax_id TEXT NOT NULL DEFAULT '', branch TEXT NOT NULL DEFAULT '', billing TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active', merged_into TEXT NOT NULL DEFAULT '', acquired_at TEXT NOT NULL DEFAULT '', acquisition TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0)`,
  "CREATE INDEX IF NOT EXISTS crm_parties_list ON crm_parties(status, kind, updated_at)",
  `CREATE TABLE IF NOT EXISTS crm_contact_points (id TEXT PRIMARY KEY, party_id TEXT NOT NULL, channel TEXT NOT NULL, value TEXT NOT NULL, norm TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '', is_primary INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, UNIQUE(party_id, channel, norm))`,
  "CREATE INDEX IF NOT EXISTS crm_contact_norm ON crm_contact_points(channel, norm)",
  `CREATE TABLE IF NOT EXISTS crm_relations (id TEXT PRIMARY KEY, person_id TEXT NOT NULL, org_id TEXT NOT NULL, role TEXT NOT NULL, is_primary INTEGER NOT NULL DEFAULT 0,
    started TEXT NOT NULL DEFAULT '', ended TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS crm_relations_person ON crm_relations(person_id)",
  "CREATE INDEX IF NOT EXISTS crm_relations_org ON crm_relations(org_id)",
  `CREATE TABLE IF NOT EXISTS crm_links (entity TEXT NOT NULL, entity_id TEXT NOT NULL, role TEXT NOT NULL, party_id TEXT NOT NULL, created_at TEXT NOT NULL,
    created_by TEXT NOT NULL DEFAULT '', PRIMARY KEY(entity, entity_id, role))`,
  "CREATE INDEX IF NOT EXISTS crm_links_party ON crm_links(party_id)",
  `CREATE TABLE IF NOT EXISTS crm_activities (id TEXT PRIMARY KEY, party_id TEXT NOT NULL, at TEXT NOT NULL, kind TEXT NOT NULL, summary TEXT NOT NULL,
    outcome TEXT NOT NULL DEFAULT '', next_action TEXT NOT NULL DEFAULT '', next_date TEXT NOT NULL DEFAULT '', author TEXT NOT NULL, visibility TEXT NOT NULL DEFAULT 'team',
    ref TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS crm_activities_party ON crm_activities(party_id, at)",
  `CREATE TABLE IF NOT EXISTS crm_duplicates (a TEXT NOT NULL, b TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL,
    decided_by TEXT NOT NULL DEFAULT '', decided_at TEXT NOT NULL DEFAULT '', PRIMARY KEY(a, b))`,
  `CREATE TABLE IF NOT EXISTS crm_merges (id TEXT PRIMARY KEY, kept TEXT NOT NULL, merged TEXT NOT NULL, snapshot TEXT NOT NULL, by TEXT NOT NULL, at TEXT NOT NULL,
    undone_at TEXT NOT NULL DEFAULT '', undone_by TEXT NOT NULL DEFAULT '')`,
];

let ready: Promise<D1Database> | null = null;
export async function crmDb() {
  const db = env.DB as D1Database | undefined;
  if (!db) throw new CrmError("Customer storage is unavailable.", 503);
  ready ||= db.batch(SCHEMA.map((s) => db.prepare(s))).then(() => db).catch((e) => { ready = null; throw e; });
  return ready;
}

const now = () => new Date().toISOString();
const rid = (prefix: string) => prefix + "-" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
const tableExists = async (db: D1Database, name: string) => !!(await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").bind(name).first());
const json = <T,>(value: unknown, fallback: T): T => { try { return value ? (JSON.parse(String(value)) as T) : fallback; } catch { return fallback; } };
const iso = (value: unknown) => (typeof value === "number" ? new Date(value).toISOString() : String(value || ""));

// ── Sync on read: link website records that no party owns yet. Idempotent; the links primary key stops doubles. ──
let lastSync = 0;
export async function syncWebsite(force = false) {
  if (!force && Date.now() - lastSync < 20_000) return { linked: 0 };
  lastSync = Date.now();
  const db = await crmDb();
  let linked = 0;
  if (await tableExists(db, "website_accounts")) {
    const rows = (await db.prepare("SELECT a.sub, a.profile, a.email, a.name, a.updated FROM website_accounts a LEFT JOIN crm_links l ON l.entity='website_account' AND l.entity_id=a.sub AND l.role='account' WHERE l.party_id IS NULL LIMIT 200").all<{ sub: string; profile: string; email: string; name: string; updated: number }>()).results;
    for (const r of rows) linked += await place(db, { name: r.name, email: r.email, phone: "", sub: r.sub, profile: r.profile }, [["website_account", r.sub, "account"], ["website_profile", r.profile, "device"]], iso(r.updated), "Google sign-in");
  }
  if (await tableExists(db, "website_profiles")) {
    const rows = (await db.prepare("SELECT p.profile, p.name, p.email, p.phone, p.updated FROM website_profiles p LEFT JOIN crm_links l ON l.entity='website_profile' AND l.entity_id=p.profile AND l.role='device' WHERE l.party_id IS NULL AND (p.email<>'' OR p.phone<>'') LIMIT 200").all<{ profile: string; name: string; email: string; phone: string; updated: number }>()).results;
    for (const r of rows) linked += await place(db, { name: r.name, email: r.email, phone: r.phone, profile: r.profile }, [["website_profile", r.profile, "device"]], iso(r.updated), "My trips details");
  }
  if (await tableExists(db, "website_requests")) {
    const rows = (await db.prepare("SELECT r.id, r.profile, r.name, r.email, r.phone, r.kind, r.created FROM website_requests r LEFT JOIN crm_links l ON l.entity='website_request' AND l.entity_id=r.id AND l.role='requester' WHERE l.party_id IS NULL ORDER BY r.created LIMIT 200").all<{ id: string; profile: string; name: string; email: string; phone: string; kind: string; created: number }>()).results;
    for (const r of rows) linked += await place(db, { name: r.name, email: r.email, phone: r.phone, profile: r.profile }, [["website_request", r.id, "requester"]], iso(r.created), r.kind.replace(/^cancelled-/, "") === "interest" ? "Join tour interest" : "Trip request");
  }
  if (await tableExists(db, "website_orders")) {
    const hasLinks = await tableExists(db, "website_order_profiles");
    const rows = (await db.prepare(`SELECT o.id, o.customer_name, o.customer_email, o.customer_phone, o.created_at${hasLinks ? ", (SELECT profile FROM website_order_profiles p WHERE p.order_id=o.id ORDER BY claimed LIMIT 1) AS profile" : ", '' AS profile"} FROM website_orders o LEFT JOIN crm_links l ON l.entity='website_order' AND l.entity_id=o.id AND l.role='purchaser' WHERE l.party_id IS NULL ORDER BY o.created_at LIMIT 200`).all<{ id: string; customer_name: string; customer_email: string; customer_phone: string; created_at: string; profile: string | null }>()).results;
    for (const r of rows) linked += await place(db, { name: r.customer_name, email: r.customer_email, phone: r.customer_phone, profile: r.profile || "" }, [["website_order", r.id, "purchaser"]], r.created_at, "Website booking");
  }
  return { linked };
}

/**
 * A booking Sales recorded, put in Customers straight away: under the customer Sales picked, or matched by email and
 * phone as a website booking is. Its company becomes an organisation (one with the same name is reused) and the
 * customer its contact. Safe to run again.
 */
export async function placeSale(orderId: string, actor: string, sale: { party?: unknown; name: string; email: string; phone: string; company: string }) {
  const db = await crmDb(), stamp = now(), candidate = { name: sale.name, email: sale.email, phone: sale.phone };
  const picked = typeof sale.party === "string" && sale.party ? await db.prepare("SELECT id FROM crm_parties WHERE id=? AND status='active' AND kind='person'").bind(sale.party).first<{ id: string }>() : null;
  if (picked) await db.batch([
    ...contactStatements(db, picked.id, candidate, "Booking by Sales", stamp),
    db.prepare("INSERT OR IGNORE INTO crm_links (entity, entity_id, role, party_id, created_at, created_by) VALUES ('website_order', ?, 'purchaser', ?, ?, ?)").bind(orderId, picked.id, stamp, actor),
    db.prepare("UPDATE crm_parties SET updated_at=? WHERE id=?").bind(stamp, picked.id),
  ]);
  else await place(db, candidate, [["website_order", orderId, "purchaser"]], stamp, "Booking by Sales");
  const person = await partyFor(db, "website_order", orderId, "purchaser"), company = sale.company.trim().slice(0, 160);
  if (!company) return { person, organization: null };
  const same = await db.prepare("SELECT id FROM crm_parties WHERE status='active' AND kind='organization' AND (lower(name)=lower(?1) OR lower(legal_name)=lower(?1)) ORDER BY created_at LIMIT 1").bind(company).first<{ id: string }>();
  const organization = same?.id || partyId("organization");
  await db.batch([
    ...(same ? [] : [db.prepare("INSERT INTO crm_parties (id, kind, name, org_type, acquired_at, acquisition, created_at, updated_at, created_by) VALUES (?, 'organization', ?, 'corporate', ?, ?, ?, ?, ?)").bind(organization, company, stamp, JSON.stringify({ source: "Booking by Sales", first: "website_order:" + orderId }), stamp, stamp, actor)]),
    db.prepare("INSERT OR IGNORE INTO crm_links (entity, entity_id, role, party_id, created_at, created_by) VALUES ('website_order', ?, 'organization', ?, ?, ?)").bind(orderId, organization, stamp, actor),
    ...(person ? [db.prepare("INSERT INTO crm_relations (id, person_id, org_id, role, is_primary, started, created_by, created_at) SELECT ?1, ?2, ?3, 'booker', 0, ?4, ?5, ?6 WHERE NOT EXISTS (SELECT 1 FROM crm_relations WHERE person_id=?2 AND org_id=?3 AND ended='')").bind(rid("REL"), person, organization, stamp.slice(0, 10), actor, stamp)] : []),
    db.prepare("UPDATE crm_parties SET updated_at=? WHERE id=?").bind(stamp, organization),
  ]);
  return { person, organization };
}

/** People who paid through Stripe outside the website (lib/finance/stripe-sales.ts), matched by email and phone. Holds no amounts. */
export async function placePayers() {
  const db = await crmDb();
  if (!(await tableExists(db, "stripe_sales")) || !(await tableExists(db, "website_orders"))) return 0;
  const rows = (await db.prepare(`SELECT s.intent, max(s.customer) AS customer, max(s.email) AS email, max(s.phone) AS phone, min(s.created) AS created FROM stripe_sales s
    LEFT JOIN crm_links l ON l.entity='stripe_payment' AND l.entity_id=s.intent AND l.role='purchaser' LEFT JOIN website_orders o ON o.stripe_payment_intent=s.intent
    WHERE s.mode='live' AND s.kind IN ('charge','payment') AND s.intent<>'' AND (s.email<>'' OR s.phone<>'') AND l.party_id IS NULL AND o.id IS NULL GROUP BY s.intent ORDER BY created LIMIT 100`).all<{ intent: string; customer: string; email: string; phone: string; created: string }>()).results;
  let linked = 0;
  for (const r of rows) linked += await place(db, { name: r.customer, email: r.email, phone: r.phone }, [["stripe_payment", r.intent, "purchaser"]], r.created, "Stripe payment");
  return linked;
}

async function partyFor(db: D1Database, entity: string, id: string | undefined, role: string) {
  if (!id) return null;
  const row = await db.prepare("SELECT l.party_id AS id, p.merged_into FROM crm_links l JOIN crm_parties p ON p.id=l.party_id WHERE l.entity=? AND l.entity_id=? AND l.role=?").bind(entity, id, role).first<{ id: string; merged_into: string }>();
  return row ? row.merged_into || row.id : null;
}

async function knownFor(db: D1Database, candidate: Candidate, extra: (string | null)[]) {
  const email = normEmail(candidate.email), phone = normPhone(candidate.phone);
  const rows = (await db.prepare(`SELECT p.id, p.name, c.channel, c.norm FROM crm_parties p JOIN crm_contact_points c ON c.party_id=p.id
    WHERE p.status='active' AND p.kind='person' AND (p.id IN (SELECT party_id FROM crm_contact_points WHERE (channel='email' AND norm=?1 AND ?1<>'') OR (channel='phone' AND norm=?2 AND ?2<>'')) OR p.id=?3 OR p.id=?4)`)
    .bind(email, phone, extra[0] || "", extra[1] || "").all<{ id: string; name: string; channel: string; norm: string }>()).results;
  const map = new Map<string, Known>();
  for (const r of rows) {
    const k = map.get(r.id) || { id: r.id, name: r.name, emails: [], phones: [] };
    if (r.channel === "email") k.emails.push(r.norm);
    if (r.channel === "phone") k.phones.push(r.norm);
    map.set(r.id, k);
  }
  for (const id of extra) if (id && !map.has(id)) {
    const p = await db.prepare("SELECT id, name FROM crm_parties WHERE id=? AND status='active'").bind(id).first<{ id: string; name: string }>();
    if (p) map.set(p.id, { id: p.id, name: p.name, emails: [], phones: [] });
  }
  return [...map.values()];
}

function contactStatements(db: D1Database, party: string, candidate: Candidate, source: string, at: string) {
  const out: D1PreparedStatement[] = [];
  for (const [channel, value] of [["email", candidate.email], ["phone", candidate.phone]] as const) {
    const norm = normValue(channel, value);
    if (!norm) continue;
    out.push(db.prepare("INSERT OR IGNORE INTO crm_contact_points (id, party_id, channel, value, norm, label, is_primary, source, created_at) VALUES (?, ?, ?, ?, ?, '', CASE WHEN EXISTS (SELECT 1 FROM crm_contact_points WHERE party_id=?2 AND channel=?3) THEN 0 ELSE 1 END, ?, ?)")
      .bind(rid("CP"), party, channel, String(value).trim(), norm, source, at));
  }
  return out;
}

async function place(db: D1Database, candidate: Candidate, links: [string, string, string][], at: string, source: string) {
  if (!normEmail(candidate.email) && !normPhone(candidate.phone) && !candidate.sub) return 0;
  const bySub = await partyFor(db, "website_account", candidate.sub, "account");
  const byProfile = await partyFor(db, "website_profile", candidate.profile, "device");
  const known = await knownFor(db, candidate, [bySub, byProfile]);
  const found = resolveIdentity(candidate, known, { bySub, byProfile });
  const stamp = now();
  const statements: D1PreparedStatement[] = [];
  let party = found.party;
  if (!party) {
    party = partyId("person");
    statements.push(db.prepare("INSERT INTO crm_parties (id, kind, name, acquired_at, acquisition, created_at, updated_at, created_by) VALUES (?, 'person', ?, ?, ?, ?, ?, 'website')")
      .bind(party, String(candidate.name || "").trim().slice(0, 160), at || stamp, JSON.stringify({ source, first: links[0][0] + ":" + links[0][1] }), stamp, stamp));
  }
  statements.push(...contactStatements(db, party, candidate, source, stamp));
  for (const [entity, id, role] of links) if (id) statements.push(db.prepare("INSERT OR IGNORE INTO crm_links (entity, entity_id, role, party_id, created_at, created_by) VALUES (?, ?, ?, ?, ?, 'website')").bind(entity, id, role, party, stamp));
  for (const other of found.duplicateOf) if (other !== party) {
    const [a, b] = [party, other].sort();
    statements.push(db.prepare("INSERT OR IGNORE INTO crm_duplicates (a, b, reason, created_at) VALUES (?, ?, ?, ?)").bind(a, b, "Same email or phone, different name", stamp));
  }
  statements.push(db.prepare("UPDATE crm_parties SET updated_at=? WHERE id=?").bind(stamp, party));
  await db.batch(statements);
  return 1;
}

// ── Reads ──
export type PartyRow = { id: string; kind: PartyKind; name: string; legal_name: string; org_type: string; classes: string; tags: string; preferences: string; language: string; owner: string; tax_id: string; branch: string; billing: string; status: string; merged_into: string; acquired_at: string; acquisition: string; created_at: string; updated_at: string; revision: number };

async function factsFor(db: D1Database, partyIds: string[]) {
  if (!partyIds.length) return { links: [] as { entity: string; entity_id: string; role: string; party_id: string }[], requests: new Map<string, RequestFact>(), orders: new Map<string, OrderFact>() };
  const marks = partyIds.map(() => "?").join(",");
  const links = (await db.prepare(`SELECT entity, entity_id, role, party_id FROM crm_links WHERE party_id IN (${marks})`).bind(...partyIds).all<{ entity: string; entity_id: string; role: string; party_id: string }>()).results;
  const requestIds = [...new Set(links.filter((l) => l.entity === "website_request").map((l) => l.entity_id))];
  const orderIds = [...new Set(links.filter((l) => l.entity === "website_order").map((l) => l.entity_id))];
  const requests = new Map<string, RequestFact>(), orders = new Map<string, OrderFact>();
  if (requestIds.length && await tableExists(db, "website_requests")) {
    const rows = (await db.prepare(`SELECT id, kind, slug, title, day, guests, amount, share, confirmed, order_id, created, booking FROM website_requests WHERE id IN (${requestIds.map(() => "?").join(",")})`).bind(...requestIds).all<{ id: string; kind: string; slug: string; title: string; day: string; guests: number; amount: number; share: string; confirmed: number; order_id: string; created: number; booking: string }>()).results;
    for (const r of rows) requests.set(r.id, { id: r.id, kind: r.kind.replace(/^cancelled-/, ""), slug: r.slug, title: r.title, day: r.day, guests: r.guests, amount: r.amount || 0, share: !!r.share, confirmed: !!r.confirmed, orderId: r.order_id || "", created: iso(r.created), owner: r.booking || "", cancelled: r.kind.startsWith("cancelled-") });
  }
  if (orderIds.length && await tableExists(db, "website_orders")) {
    await refundTable(db);
    const rows = (await db.prepare(`SELECT id, created_at, payment, handling, trip_title, trip_slug, travel_date, quantity, amount, currency, paid_at, (SELECT coalesce(sum(r.amount),0) FROM booking_refunds r WHERE r.order_id=website_orders.id AND r.status='succeeded' AND r.currency=lower(website_orders.currency)) AS refunded FROM website_orders WHERE id IN (${orderIds.map(() => "?").join(",")})`).bind(...orderIds).all<{ id: string; created_at: string; payment: string; handling: string; trip_title: string; trip_slug: string; travel_date: string; quantity: number; amount: number; currency: string; paid_at: string }>()).results;
    for (const o of rows) orders.set(o.id, { id: o.id, created: o.created_at, payment: o.payment, handling: o.handling, trip: o.trip_title, slug: o.trip_slug, travelDate: o.travel_date, quantity: o.quantity, amount: o.amount, currency: o.currency, paidAt: o.paid_at, refunded: Number((o as { refunded?: number }).refunded) || 0 });
  }
  return { links, requests, orders };
}

const bangkokToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

export type ListView = "customers" | "organizations";
export async function listParties(view: ListView, q: string, page: number) {
  const db = await crmDb();
  const kind = view === "organizations" ? "organization" : "person";
  const needle = q.trim().toLowerCase().slice(0, 80);
  const like = "%" + needle.replace(/[%_]/g, "") + "%";
  const where = `p.status='active' AND p.kind=?1 ${needle ? "AND (lower(p.name) LIKE ?2 OR lower(p.legal_name) LIKE ?2 OR p.id LIKE upper(?2) OR EXISTS (SELECT 1 FROM crm_contact_points c WHERE c.party_id=p.id AND c.norm LIKE ?2))" : ""}`;
  const size = 50, offset = Math.max(0, page - 1) * size;
  const total = (await db.prepare(`SELECT count(*) AS n FROM crm_parties p WHERE ${where}`).bind(kind, ...(needle ? [like] : [])).first<{ n: number }>())?.n || 0;
  const rows = (await db.prepare(`SELECT p.*, (SELECT value FROM crm_contact_points c WHERE c.party_id=p.id AND c.channel='email' ORDER BY is_primary DESC, created_at LIMIT 1) AS email,
      (SELECT value FROM crm_contact_points c WHERE c.party_id=p.id AND c.channel='phone' ORDER BY is_primary DESC, created_at LIMIT 1) AS phone,
      (SELECT group_concat(o.name, ', ') FROM crm_relations r JOIN crm_parties o ON o.id=${kind === "person" ? "r.org_id" : "r.person_id"} WHERE ${kind === "person" ? "r.person_id" : "r.org_id"}=p.id AND r.ended='') AS related
    FROM crm_parties p WHERE ${where} ORDER BY p.updated_at DESC LIMIT ${size} OFFSET ${offset}`).bind(kind, ...(needle ? [like] : [])).all<PartyRow & { email: string | null; phone: string | null; related: string | null }>()).results;
  const facts = await factsFor(db, rows.map((r) => r.id));
  const today = bangkokToday();
  const items = rows.map((r) => {
    const mine = facts.links.filter((l) => l.party_id === r.id);
    const reqs = mine.filter((l) => l.entity === "website_request").map((l) => facts.requests.get(l.entity_id)).filter(Boolean) as RequestFact[];
    const ords = mine.filter((l) => l.entity === "website_order").map((l) => facts.orders.get(l.entity_id)).filter(Boolean) as OrderFact[];
    const life = lifecycle(reqs, ords, today);
    return { id: r.id, kind: r.kind, name: r.name || r.legal_name || "(no name)", orgType: r.org_type, classes: json<string[]>(r.classes, []), owner: r.owner, email: r.email || "", phone: r.phone || "", related: r.related || "", lifecycle: life.label, stage: life.stage, trips: life.trips, upcoming: life.upcoming, requests: reqs.length, lastActivity: life.lastActivity || r.updated_at.slice(0, 10) };
  });
  return { items, total, page: Math.max(1, page), size };
}

export async function counts() {
  const db = await crmDb();
  const r = await db.prepare("SELECT (SELECT count(*) FROM crm_parties WHERE status='active' AND kind='person') AS customers, (SELECT count(*) FROM crm_parties WHERE status='active' AND kind='organization') AS organizations, (SELECT count(*) FROM crm_duplicates WHERE status='open') AS duplicates").first<{ customers: number; organizations: number; duplicates: number }>();
  return r || { customers: 0, organizations: 0, duplicates: 0 };
}

/** Repeat customers and lifetime value across active customers (lib/crm/customer-value.ts). For money viewers only. */
export async function customerValueReport() {
  const db = await crmDb();
  if (!(await tableExists(db, "website_orders"))) return customerValue([]);
  await refundTable(db);
  const rows = (await db.prepare(`SELECT DISTINCT l.party_id AS party, o.id AS "order", o.amount AS amount, lower(o.currency) AS currency,
      (SELECT coalesce(sum(r.amount),0) FROM booking_refunds r WHERE r.order_id=o.id AND r.status='succeeded' AND r.currency=lower(o.currency)) AS refunded
    FROM crm_links l JOIN crm_parties p ON p.id=l.party_id AND p.status='active'
    JOIN website_orders o ON o.id=l.entity_id AND o.payment='paid' AND o.handling<>'cancelled'
    WHERE l.entity='website_order'`).all<CustomerBooking>()).results || [];
  return customerValue(rows);
}

export type Viewer = { email: string; edit: boolean; money: boolean; merge: boolean };

export async function profile(id: string, viewer: Viewer) {
  const db = await crmDb();
  let party = await db.prepare("SELECT * FROM crm_parties WHERE id=?").bind(id).first<PartyRow>();
  if (party?.merged_into) party = await db.prepare("SELECT * FROM crm_parties WHERE id=?").bind(party.merged_into).first<PartyRow>();
  if (!party) throw new CrmError("This customer no longer exists.", 404);
  const contacts = (await db.prepare("SELECT id, channel, value, label, is_primary, source, created_at FROM crm_contact_points WHERE party_id=? ORDER BY channel, is_primary DESC, created_at").bind(party.id).all<{ id: string; channel: Channel; value: string; label: string; is_primary: number; source: string; created_at: string }>()).results;
  const relations = (await db.prepare(`SELECT r.id, r.role, r.is_primary, r.started, r.ended, r.person_id, r.org_id, p.name AS person_name, o.name AS org_name, o.org_type FROM crm_relations r
    JOIN crm_parties p ON p.id=r.person_id JOIN crm_parties o ON o.id=r.org_id WHERE r.person_id=?1 OR r.org_id=?1 ORDER BY r.ended<>'', r.is_primary DESC, r.created_at`).bind(party.id).all<{ id: string; role: string; is_primary: number; started: string; ended: string; person_id: string; org_id: string; person_name: string; org_name: string; org_type: string }>()).results;
  const facts = await factsFor(db, [party.id]);
  const requests = [...facts.requests.values()].sort((a, b) => b.created.localeCompare(a.created));
  const orders = [...facts.orders.values()].sort((a, b) => b.created.localeCompare(a.created));
  const roles = Object.fromEntries(facts.links.map((l) => [l.entity + ":" + l.entity_id, l.role]));
  const bookingIds = [...requests.map((r) => r.id), ...orders.map((o) => o.id)];
  let itineraries: { booking_id: string; id: string; title: string; status: string; updated_at: string }[] = [];
  if (bookingIds.length && await tableExists(db, "itineraries")) {
    itineraries = (await db.prepare(`SELECT booking_id, id, title, status, updated_at FROM itineraries WHERE booking_id IN (${bookingIds.map(() => "?").join(",")})`).bind(...bookingIds).all<{ booking_id: string; id: string; title: string; status: string; updated_at: string }>().catch(() => ({ results: [] as never[] }))).results;
  }
  const today = bangkokToday();
  const restricted = viewer.merge ? "" : " AND (visibility='team' OR author=?2)";
  const manual = (await db.prepare(`SELECT id, at, kind, summary, outcome, next_action, next_date, author, visibility FROM crm_activities WHERE party_id=?1${restricted} ORDER BY at DESC LIMIT 200`).bind(party.id, ...(viewer.merge ? [] : [viewer.email])).all<{ id: string; at: string; kind: string; summary: string; outcome: string; next_action: string; next_date: string; author: string; visibility: string }>()).results;
  const timeline: (TimelineEvent & { outcome?: string; nextAction?: string; nextDate?: string; visibility?: string })[] = [
    ...derivedTimeline(requests, orders, today),
    ...manual.map((a) => ({ key: "activity:" + a.id, at: a.at, kind: a.kind, title: a.summary, detail: "", by: a.author, manual: true, outcome: a.outcome, nextAction: a.next_action, nextDate: a.next_date, visibility: a.visibility })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const life = lifecycle(requests, orders, today);
  const nextAction = manual.filter((a) => a.next_action && (!a.next_date || a.next_date >= today)).sort((a, b) => (a.next_date || "9").localeCompare(b.next_date || "9"))[0];
  const duplicates = (await db.prepare(`SELECT d.a, d.b, d.reason, p.id, p.name FROM crm_duplicates d JOIN crm_parties p ON p.id=CASE WHEN d.a=?1 THEN d.b ELSE d.a END WHERE (d.a=?1 OR d.b=?1) AND d.status='open' AND p.status='active'`).bind(party.id).all<{ a: string; b: string; reason: string; id: string; name: string }>()).results;
  const strip = (o: OrderFact) => (viewer.money ? o : { ...o, amount: 0, payment: o.payment === "paid" || o.payment === "review" ? "paid" : o.payment === "pending" || o.payment === "contract" ? o.payment : "unpaid" });
  return {
    party: { id: party.id, kind: party.kind, name: party.name, legalName: party.legal_name, orgType: party.org_type, classes: json<string[]>(party.classes, []), tags: json<string[]>(party.tags, []), preferences: json<Record<string, unknown>>(party.preferences, {}), language: party.language, owner: party.owner, taxId: viewer.money || viewer.edit ? party.tax_id : "", branch: party.branch, billing: viewer.money || viewer.edit ? party.billing : "", acquiredAt: party.acquired_at, acquisition: json<Record<string, string>>(party.acquisition, {}), createdAt: party.created_at, updatedAt: party.updated_at, revision: party.revision },
    contacts: contacts.map((c) => ({ id: c.id, channel: c.channel, value: c.value, label: c.label, primary: !!c.is_primary, source: c.source })),
    relations: relations.map((r) => ({ id: r.id, role: r.role, primary: !!r.is_primary, started: r.started, ended: r.ended, personId: r.person_id, personName: r.person_name, orgId: r.org_id, orgName: r.org_name, orgType: r.org_type })),
    requests: requests.map((r) => ({ ...r, amount: viewer.money ? r.amount : 0, role: roles["website_request:" + r.id] })),
    orders: orders.map((o) => ({ ...strip(o), role: roles["website_order:" + o.id] })),
    itineraries: itineraries.map((i) => ({ bookingId: i.booking_id, id: i.id, title: i.title, status: i.status, updatedAt: i.updated_at })),
    timeline: viewer.money ? timeline : timeline.map((t) => (t.kind === "payment" ? { ...t, title: "Payment received" } : t)),
    lifecycle: life,
    spend: viewer.money ? spend(orders) : null,
    nextAction: nextAction ? { action: nextAction.next_action, date: nextAction.next_date, by: nextAction.author } : null,
    duplicates: duplicates.map((d) => ({ id: d.id, name: d.name, reason: d.reason })),
    access: { edit: viewer.edit, money: viewer.money, merge: viewer.merge },
  };
}

export async function duplicates() {
  const db = await crmDb();
  const pairs = (await db.prepare("SELECT d.a, d.b, d.reason, d.created_at FROM crm_duplicates d JOIN crm_parties x ON x.id=d.a JOIN crm_parties y ON y.id=d.b WHERE d.status='open' AND x.status='active' AND y.status='active' ORDER BY d.created_at DESC LIMIT 100").all<{ a: string; b: string; reason: string; created_at: string }>()).results;
  const ids = [...new Set(pairs.flatMap((p) => [p.a, p.b]))];
  if (!ids.length) return { pairs: [] };
  const marks = ids.map(() => "?").join(",");
  const parties = (await db.prepare(`SELECT id, name, created_at, acquisition FROM crm_parties WHERE id IN (${marks})`).bind(...ids).all<{ id: string; name: string; created_at: string; acquisition: string }>()).results;
  const contacts = (await db.prepare(`SELECT party_id, channel, value FROM crm_contact_points WHERE party_id IN (${marks})`).bind(...ids).all<{ party_id: string; channel: string; value: string }>()).results;
  const links = (await db.prepare(`SELECT party_id, entity, count(*) AS n FROM crm_links WHERE party_id IN (${marks}) GROUP BY party_id, entity`).bind(...ids).all<{ party_id: string; entity: string; n: number }>()).results;
  const card = (id: string) => {
    const p = parties.find((x) => x.id === id)!;
    return { id, name: p.name, createdAt: p.created_at, source: json<Record<string, string>>(p.acquisition, {}).source || "", contacts: contacts.filter((c) => c.party_id === id).map((c) => `${c.channel}: ${c.value}`), records: Object.fromEntries(links.filter((l) => l.party_id === id).map((l) => [l.entity, l.n])) };
  };
  return { pairs: pairs.map((p) => ({ reason: p.reason, at: p.created_at, a: card(p.a), b: card(p.b) })) };
}

// ── Writes ──
const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
const list = (value: unknown, allowed?: readonly string[], max = 20) => (Array.isArray(value) ? [...new Set(value.map((v) => text(v, 40)).filter((v) => v && (!allowed || allowed.includes(v))))].slice(0, max) : []);

async function bump(db: D1Database, id: string) { await db.prepare("UPDATE crm_parties SET updated_at=?, revision=revision+1 WHERE id=?").bind(now(), id).run(); }
async function activeParty(db: D1Database, id: unknown, kind?: PartyKind) {
  const p = await db.prepare("SELECT id, kind, revision FROM crm_parties WHERE id=? AND status='active'").bind(String(id || "")).first<{ id: string; kind: PartyKind; revision: number }>();
  if (!p || (kind && p.kind !== kind)) throw new CrmError(kind === "organization" ? "Choose an existing organisation." : "This customer no longer exists. Reload.", 404);
  return p;
}

export async function act(action: string, body: Record<string, unknown>, viewer: Viewer) {
  const db = await crmDb();
  const stamp = now();
  if (!viewer.edit) throw new CrmError("You can view customers but not change them.", 403);
  switch (action) {
    case "person.create":
    case "organization.create": {
      const kind: PartyKind = action === "person.create" ? "person" : "organization";
      const name = text(body.name, 160);
      if (!name) throw new CrmError(kind === "person" ? "Enter the customer's name." : "Enter the organisation's name.");
      const orgType = kind === "organization" && (ORG_TYPES as readonly string[]).includes(String(body.orgType)) ? String(body.orgType) : "";
      const id = partyId(kind);
      const candidate = { name, email: text(body.email, 200), phone: text(body.phone, 40) };
      if (candidate.email && !normEmail(candidate.email)) throw new CrmError("Check the email address.");
      if (candidate.phone && !normPhone(candidate.phone)) throw new CrmError("Check the phone number.");
      const statements = [db.prepare("INSERT INTO crm_parties (id, kind, name, org_type, acquired_at, acquisition, created_at, updated_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, kind, name, orgType, stamp, JSON.stringify({ source: "Added by staff" }), stamp, stamp, viewer.email), ...contactStatements(db, id, candidate, "Added by staff", stamp)];
      if (kind === "person") {
        const known = await knownFor(db, candidate, []);
        for (const k of known) { const [a, b] = [id, k.id].sort(); statements.push(db.prepare("INSERT OR IGNORE INTO crm_duplicates (a, b, reason, created_at) VALUES (?, ?, ?, ?)").bind(a, b, "Same email or phone as an existing customer", stamp)); }
      }
      await db.batch(statements);
      return { id };
    }
    case "update": {
      const p = await activeParty(db, body.id);
      if (Number(body.revision) !== p.revision) throw new CrmError("Someone else changed this customer. Reload to see their change.", 409);
      const name = text(body.name, 160);
      if (!name) throw new CrmError("The name can't be empty.");
      const prefs = body.preferences && typeof body.preferences === "object" ? body.preferences as Record<string, unknown> : {};
      const preferences = { interests: list(prefs.interests), destinations: list(prefs.destinations), channels: list(prefs.channels, ["email", "phone", "line"]), requirements: text(prefs.requirements, 1000) };
      const r = await db.prepare(`UPDATE crm_parties SET name=?, legal_name=?, org_type=?, classes=?, tags=?, preferences=?, language=?, owner=?, tax_id=?, branch=?, billing=?, updated_at=?, revision=revision+1 WHERE id=? AND revision=?`)
        .bind(name, text(body.legalName, 200), p.kind === "organization" && (ORG_TYPES as readonly string[]).includes(String(body.orgType)) ? String(body.orgType) : "",
          JSON.stringify(list(body.classes, p.kind === "person" ? PERSON_CLASSES : ORG_TYPES)), JSON.stringify(list(body.tags)), JSON.stringify(preferences),
          text(body.language, 10).toLowerCase(), normEmail(body.owner), text(body.taxId, 20).replace(/\D/g, ""), text(body.branch, 40), text(body.billing, 600), stamp, p.id, p.revision).run();
      if (!r.meta.changes) throw new CrmError("Someone else changed this customer. Reload to see their change.", 409);
      return { id: p.id };
    }
    case "contact.add": {
      const p = await activeParty(db, body.party);
      const channel = String(body.channel) as Channel;
      if (!(CHANNELS as readonly string[]).includes(channel)) throw new CrmError("Choose email, phone, LINE, address or website.");
      const value = text(body.value, 300), norm = normValue(channel, value);
      if (!norm) throw new CrmError(channel === "email" ? "Check the email address." : channel === "phone" ? "Check the phone number." : "Enter a value.");
      await db.batch([
        db.prepare("INSERT OR IGNORE INTO crm_contact_points (id, party_id, channel, value, norm, label, is_primary, source, created_at) VALUES (?, ?, ?, ?, ?, ?, CASE WHEN EXISTS (SELECT 1 FROM crm_contact_points WHERE party_id=?2 AND channel=?3) THEN 0 ELSE 1 END, ?, ?)").bind(rid("CP"), p.id, channel, value, norm, text(body.label, 40), "Added by " + viewer.email, stamp),
      ]);
      if (p.kind === "person" && (channel === "email" || channel === "phone")) {
        const others = (await db.prepare("SELECT DISTINCT c.party_id FROM crm_contact_points c JOIN crm_parties p ON p.id=c.party_id WHERE c.channel=? AND c.norm=? AND c.party_id<>? AND p.status='active' AND p.kind='person'").bind(channel, norm, p.id).all<{ party_id: string }>()).results;
        for (const o of others) { const [a, b] = [p.id, o.party_id].sort(); await db.prepare("INSERT OR IGNORE INTO crm_duplicates (a, b, reason, created_at) VALUES (?, ?, ?, ?)").bind(a, b, `Same ${channel} as another customer`, stamp).run(); }
      }
      await bump(db, p.id);
      return { id: p.id };
    }
    case "contact.remove":
    case "contact.primary": {
      const c = await db.prepare("SELECT id, party_id, channel FROM crm_contact_points WHERE id=?").bind(text(body.contact, 60)).first<{ id: string; party_id: string; channel: string }>();
      if (!c) throw new CrmError("That contact detail is already gone. Reload.", 404);
      if (action === "contact.remove") await db.prepare("DELETE FROM crm_contact_points WHERE id=?").bind(c.id).run();
      else await db.batch([db.prepare("UPDATE crm_contact_points SET is_primary=0 WHERE party_id=? AND channel=?").bind(c.party_id, c.channel), db.prepare("UPDATE crm_contact_points SET is_primary=1 WHERE id=?").bind(c.id)]);
      await bump(db, c.party_id);
      return { id: c.party_id };
    }
    case "relation.add": {
      const person = await activeParty(db, body.person, "person"), org = await activeParty(db, body.org, "organization");
      const role = (RELATION_ROLES as readonly string[]).includes(String(body.role)) ? String(body.role) : "other";
      const started = /^\d{4}-\d\d-\d\d$/.test(String(body.started)) ? String(body.started) : stamp.slice(0, 10);
      const open = await db.prepare("SELECT id FROM crm_relations WHERE person_id=? AND org_id=? AND role=? AND ended=''").bind(person.id, org.id, role).first();
      if (open) throw new CrmError("This person already has that role at this organisation.", 409);
      await db.batch([
        ...(body.primary ? [db.prepare("UPDATE crm_relations SET is_primary=0 WHERE org_id=?").bind(org.id)] : []),
        db.prepare("INSERT INTO crm_relations (id, person_id, org_id, role, is_primary, started, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(rid("REL"), person.id, org.id, role, body.primary ? 1 : 0, started, viewer.email, stamp),
      ]);
      await bump(db, person.id); await bump(db, org.id);
      return { id: String(body.from) === org.id ? org.id : person.id };
    }
    case "relation.end": {
      const r = await db.prepare("SELECT id, person_id, org_id FROM crm_relations WHERE id=? AND ended=''").bind(text(body.relation, 60)).first<{ id: string; person_id: string; org_id: string }>();
      if (!r) throw new CrmError("That relationship has already ended. Reload.", 404);
      const ended = /^\d{4}-\d\d-\d\d$/.test(String(body.ended)) ? String(body.ended) : stamp.slice(0, 10);
      await db.prepare("UPDATE crm_relations SET ended=?, is_primary=0 WHERE id=?").bind(ended, r.id).run();
      await bump(db, r.person_id); await bump(db, r.org_id);
      return { id: r.person_id };
    }
    case "link.move": {
      const entity = String(body.entity), entityId = text(body.entityId, 80);
      if (!["website_request", "website_order"].includes(entity)) throw new CrmError("Only requests and bookings can be moved.");
      const to = await activeParty(db, body.to);
      const role = to.kind === "organization" ? "organization" : entity === "website_order" ? "purchaser" : "requester";
      if (to.kind === "organization") {
        await db.prepare("INSERT INTO crm_links (entity, entity_id, role, party_id, created_at, created_by) VALUES (?, ?, 'organization', ?, ?, ?) ON CONFLICT(entity, entity_id, role) DO UPDATE SET party_id=excluded.party_id, created_by=excluded.created_by, created_at=excluded.created_at").bind(entity, entityId, to.id, stamp, viewer.email).run();
      } else {
        const r = await db.prepare("UPDATE crm_links SET party_id=?, created_by=?, created_at=? WHERE entity=? AND entity_id=? AND role=?").bind(to.id, viewer.email, stamp, entity, entityId, role).run();
        if (!r.meta.changes) throw new CrmError("That record isn't linked yet. Reload.", 404);
      }
      await bump(db, to.id);
      return { id: to.id };
    }
    case "link.remove-organization": {
      await db.prepare("DELETE FROM crm_links WHERE entity=? AND entity_id=? AND role='organization'").bind(String(body.entity), text(body.entityId, 80)).run();
      return { id: text(body.party, 40) };
    }
    case "activity.add": {
      const p = await activeParty(db, body.party);
      const kind = (ACTIVITY_KINDS as readonly string[]).includes(String(body.kind)) ? String(body.kind) : "note";
      const summary = text(body.summary, 2000);
      if (!summary) throw new CrmError("Write what happened.");
      const at = /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(String(body.at)) ? new Date(String(body.at)).toISOString() : stamp;
      const nextDate = /^\d{4}-\d\d-\d\d$/.test(String(body.nextDate)) ? String(body.nextDate) : "";
      await db.prepare("INSERT INTO crm_activities (id, party_id, at, kind, summary, outcome, next_action, next_date, author, visibility, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(rid("ACT"), p.id, at, kind, summary, text(body.outcome, 500), text(body.nextAction, 300), nextDate, viewer.email, body.visibility === "restricted" ? "restricted" : "team", stamp).run();
      await bump(db, p.id);
      return { id: p.id };
    }
    case "duplicate.dismiss": {
      const [a, b] = [text(body.a, 40), text(body.b, 40)].sort();
      await db.prepare("UPDATE crm_duplicates SET status='dismissed', decided_by=?, decided_at=? WHERE a=? AND b=? AND status='open'").bind(viewer.email, stamp, a, b).run();
      return { id: a };
    }
    case "merge": return merge(db, text(body.keep, 40), text(body.merge, 40), viewer);
    case "merge.undo": return undoMerge(db, text(body.merge, 60), viewer);
  }
  throw new CrmError("Unknown action.");
}

type Snapshot = { party: PartyRow; moved: { contacts: string[]; links: [string, string, string][]; relations: string[]; activities: string[] }; dropped: { contacts: Record<string, unknown>[] } };

async function merge(db: D1Database, keepId: string, mergeId: string, viewer: Viewer) {
  if (!viewer.merge) throw new CrmError("Only Sales heads and admins can merge customers.", 403);
  if (!keepId || keepId === mergeId) throw new CrmError("Choose two different records.");
  const keep = await activeParty(db, keepId), gone = await activeParty(db, mergeId);
  if (keep.kind !== gone.kind) throw new CrmError("A person and an organisation can't be merged.");
  const party = (await db.prepare("SELECT * FROM crm_parties WHERE id=?").bind(gone.id).first<PartyRow>())!;
  const contacts = (await db.prepare("SELECT * FROM crm_contact_points WHERE party_id=?").bind(gone.id).all<Record<string, unknown> & { id: string; channel: string; norm: string }>()).results;
  const keepNorms = new Set((await db.prepare("SELECT channel, norm FROM crm_contact_points WHERE party_id=?").bind(keep.id).all<{ channel: string; norm: string }>()).results.map((c) => c.channel + ":" + c.norm));
  const moveContacts = contacts.filter((c) => !keepNorms.has(c.channel + ":" + c.norm)), dropContacts = contacts.filter((c) => keepNorms.has(c.channel + ":" + c.norm));
  const links = (await db.prepare("SELECT entity, entity_id, role FROM crm_links WHERE party_id=?").bind(gone.id).all<{ entity: string; entity_id: string; role: string }>()).results;
  const relations = (await db.prepare("SELECT id FROM crm_relations WHERE person_id=?1 OR org_id=?1").bind(gone.id).all<{ id: string }>()).results.map((r) => r.id);
  const activities = (await db.prepare("SELECT id FROM crm_activities WHERE party_id=?").bind(gone.id).all<{ id: string }>()).results.map((r) => r.id);
  const snapshot: Snapshot = { party, moved: { contacts: moveContacts.map((c) => c.id), links: links.map((l) => [l.entity, l.entity_id, l.role]), relations, activities }, dropped: { contacts: dropContacts } };
  const stamp = now(), id = rid("MRG");
  await db.batch([
    db.prepare("INSERT INTO crm_merges (id, kept, merged, snapshot, by, at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, keep.id, gone.id, JSON.stringify(snapshot), viewer.email, stamp),
    db.prepare("UPDATE crm_contact_points SET party_id=?, is_primary=0 WHERE party_id=? AND id IN (SELECT value FROM json_each(?))").bind(keep.id, gone.id, JSON.stringify(snapshot.moved.contacts)),
    db.prepare("DELETE FROM crm_contact_points WHERE party_id=?").bind(gone.id),
    db.prepare("UPDATE crm_links SET party_id=? WHERE party_id=?").bind(keep.id, gone.id),
    db.prepare(`UPDATE crm_relations SET person_id=CASE WHEN person_id=?2 THEN ?1 ELSE person_id END, org_id=CASE WHEN org_id=?2 THEN ?1 ELSE org_id END WHERE person_id=?2 OR org_id=?2`).bind(keep.id, gone.id),
    db.prepare("UPDATE crm_activities SET party_id=? WHERE party_id=?").bind(keep.id, gone.id),
    db.prepare("UPDATE crm_duplicates SET status='merged', decided_by=?, decided_at=? WHERE (a=?3 AND b=?4) OR (a=?4 AND b=?3)").bind(viewer.email, stamp, keep.id, gone.id),
    db.prepare("UPDATE crm_parties SET status='merged', merged_into=?, updated_at=?, revision=revision+1 WHERE id=?").bind(keep.id, stamp, gone.id),
    db.prepare("UPDATE crm_parties SET updated_at=?, revision=revision+1 WHERE id=?").bind(stamp, keep.id),
  ]);
  return { id: keep.id, merge: id };
}

async function undoMerge(db: D1Database, mergeId: string, viewer: Viewer) {
  if (!viewer.merge) throw new CrmError("Only Sales heads and admins can undo a merge.", 403);
  const m = await db.prepare("SELECT * FROM crm_merges WHERE id=? AND undone_at=''").bind(mergeId).first<{ id: string; kept: string; merged: string; snapshot: string }>();
  if (!m) throw new CrmError("This merge was already undone or doesn't exist.", 404);
  const s = JSON.parse(m.snapshot) as Snapshot, stamp = now();
  const statements: D1PreparedStatement[] = [
    db.prepare("UPDATE crm_parties SET status='active', merged_into='', updated_at=?, revision=revision+1 WHERE id=?").bind(stamp, m.merged),
    db.prepare("UPDATE crm_contact_points SET party_id=? WHERE party_id=? AND id IN (SELECT value FROM json_each(?))").bind(m.merged, m.kept, JSON.stringify(s.moved.contacts)),
    db.prepare("UPDATE crm_relations SET person_id=CASE WHEN person_id=?1 THEN ?2 ELSE person_id END, org_id=CASE WHEN org_id=?1 THEN ?2 ELSE org_id END WHERE id IN (SELECT value FROM json_each(?3))").bind(m.kept, m.merged, JSON.stringify(s.moved.relations)),
    db.prepare("UPDATE crm_activities SET party_id=? WHERE id IN (SELECT value FROM json_each(?))").bind(m.merged, JSON.stringify(s.moved.activities)),
    db.prepare("UPDATE crm_duplicates SET status='open', decided_by='', decided_at='' WHERE (a=?1 AND b=?2) OR (a=?2 AND b=?1)").bind(m.kept, m.merged),
    db.prepare("UPDATE crm_merges SET undone_at=?, undone_by=? WHERE id=?").bind(stamp, viewer.email, m.id),
  ];
  for (const [entity, entityId, role] of s.moved.links) statements.push(db.prepare("UPDATE crm_links SET party_id=? WHERE entity=? AND entity_id=? AND role=? AND party_id=?").bind(m.merged, entity, entityId, role, m.kept));
  for (const c of s.dropped.contacts) statements.push(db.prepare("INSERT OR IGNORE INTO crm_contact_points (id, party_id, channel, value, norm, label, is_primary, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(c.id, m.merged, c.channel, c.value, c.norm, c.label, c.is_primary, c.source, c.created_at));
  await db.batch(statements);
  return { id: m.merged };
}

export async function merges(partyIds: string[]) {
  if (!partyIds.length) return [];
  const db = await crmDb();
  return (await db.prepare(`SELECT id, kept, merged, by, at, undone_at FROM crm_merges WHERE kept IN (${partyIds.map(() => "?").join(",")}) ORDER BY at DESC LIMIT 20`).bind(...partyIds).all<{ id: string; kept: string; merged: string; by: string; at: string; undone_at: string }>()).results;
}

export const LABELS = { classes: CLASS_LABELS };
