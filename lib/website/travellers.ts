// Who is travelling on a paid booking: names for the insurance, contact for the guide, food and health notes.
// Only the device that made the booking sees what was sent; staff need the website.bookings permission.
import { askedExtras } from "./extras";
import { ContentError } from "./model";
import { fillCustomer, setExtrasNote, validOrderId, validateCustomer } from "./orders";
import { today } from "./requests";
import { travellerDatabase } from "./traveller";
import { NO_QUESTIONS, readAnswers, typedAnswers, type Answer, type QuestionSet } from "./trip-questions";

/** `link`: sent by the traveller through their own link. Its food and health notes and answers are never shown to the booking owner. */
export type Person = { first: string; last: string; diet: string; health: string; link?: string; answers?: Answer[] };
export type TravellerForm = { people: Person[]; email: string; phone: string; remarks: string; extra?: string[]; extraDetail?: string; answers?: Answer[] };
export type TravellerOrder = { id: string; slug: string; title: string; day: string; quantity: number; option: string; payment: string; handling: string; email: string; phone: string; claimed: number };
export const MAX_TRAVELLERS = 40;

const clean = (value: unknown, label: string, max: number) => {
  const text = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim() : "";
  if (text.length > max) throw new ContentError(`${label} is too long.`);
  return text;
};
/** The row a traveller's own questions are named after (trip-questions.ts fieldName): a small number on the form. */
const rowsOf = (form: FormData) => form.getAll("row").map((v) => (typeof v === "string" && /^\d{1,3}$/.test(v) ? v : ""));
/** What was typed, unchecked, so a form with a mistake can be shown again. */
export function typedTravellers(form: FormData, { questions }: QuestionSet = NO_QUESTIONS): TravellerForm {
  const all = (name: string) => form.getAll(name).map((v) => (typeof v === "string" ? v.slice(0, 600) : "")), one = (name: string) => all(name)[0] || "";
  const last = all("last"), diet = all("diet"), health = all("health"), rows = rowsOf(form);
  return { people: all("first").slice(0, MAX_TRAVELLERS).map((first, i) => ({ first, last: last[i] || "", diet: diet[i] || "", health: health[i] || "", answers: typedAnswers(form, questions, "person", rows[i] || "") })), answers: typedAnswers(form, questions, "booking"), email: one("email"), phone: one("phone"), remarks: String(form.get("remarks") || "").slice(0, 1200), ...askedExtras(form) };
}
export function validateTravellers(form: FormData, set: QuestionSet = NO_QUESTIONS): TravellerForm {
  if (form.get("agree") !== "yes") throw new ContentError("Agreement is required.");
  const typed = typedTravellers(form);
  // Each traveller's answers stay with their row; an empty row is dropped before its answers are looked at.
  const rows = rowsOf(form);
  const people = typed.people.map((p, i) => ({ row: rows[i] || "", first: clean(p.first, "First name", 80), last: clean(p.last, "Last name", 80), diet: clean(p.diet, "Dietary restrictions", 300), health: clean(p.health, "Health conditions", 300) })).filter((p) => p.first || p.last || p.diet || p.health);
  if (!people.length || people.some((p) => !p.first || !p.last)) throw new ContentError("Enter each traveller's first and last name.");
  const { email, phone } = validateCustomer({ name: people[0].first, email: typed.email, phone: typed.phone });
  const answered = people.map(({ row, ...person }) => { const answers = readAnswers(form, set.questions, "person", row); return { ...person, ...(answers.length ? { answers } : {}) }; }), answers = readAnswers(form, set.questions, "booking");
  return { people: answered, email, phone, remarks: clean(typed.remarks, "Remarks", 1000), extra: typed.extra, extraDetail: typed.extraDetail, ...(answers.length ? { answers } : {}) };
}
/** How many name rows to offer: a group option or a quoted request says its size in words. */
export const travellerCount = (order: Pick<TravellerOrder, "quantity" | "option">) =>
  Math.min(MAX_TRAVELLERS, Math.max(1, Number(/^Group of (\d+)/i.exec(order.option)?.[1] || /^(\d+) travellers$/i.exec(order.option)?.[1]) || order.quantity));
/** Open from payment until the day before the trip. "pending" covers the minutes before Stripe confirms. */
export const travellersOpen = (order: { payment: string; handling?: string; day: string }) =>
  ["paid", "review", "pending"].includes(order.payment) && order.handling !== "cancelled" && order.day > today();

/** The booking, only when this device made it or added it with its number and email. */
export async function travellerOrder(profile: string, id: string): Promise<TravellerOrder | null> {
  if (!profile || !validOrderId(id)) return null;
  const db = await travellerDatabase();
  return db.prepare(`SELECT o.id,o.trip_slug AS slug,o.trip_title AS title,o.travel_date AS day,o.quantity,o.option_label AS option,o.payment,o.handling,o.customer_email AS email,o.customer_phone AS phone,
    CASE WHEN EXISTS(SELECT 1 FROM website_requests r WHERE r.order_id=o.id AND r.profile=?2) THEN 0 ELSE p.claimed END AS claimed
    FROM website_orders o LEFT JOIN website_order_profiles p ON p.order_id=o.id AND p.profile=?2
    WHERE o.id=?1 AND (p.profile IS NOT NULL OR EXISTS(SELECT 1 FROM website_requests r WHERE r.order_id=o.id AND r.profile=?2))`).bind(id, profile).first<TravellerOrder>();
}
export async function readTravellers(id: string): Promise<(TravellerForm & { updated: number }) | null> {
  const row = await (await travellerDatabase()).prepare("SELECT data,updated FROM website_travellers WHERE order_id=?").bind(id).first<{ data: string; updated: number }>();
  return row ? { ...(JSON.parse(row.data) as TravellerForm), updated: row.updated } : null;
}
export async function saveTravellers(id: string, data: TravellerForm, extras: string) {
  await fillCustomer(id, { name: `${data.people[0].first} ${data.people[0].last}`, email: data.email, phone: data.phone });
  await setExtrasNote(id, extras);
  await (await travellerDatabase()).prepare("INSERT OR REPLACE INTO website_travellers(order_id,data,updated) VALUES(?,?,?)").bind(id, JSON.stringify(data), Date.now()).run();
}
/** Deletes what the owner sent. Entries travellers sent through their own links stay, without the owner's contact. */
export async function deleteTravellers(id: string) {
  await setExtrasNote(id, "");
  const kept = ((await readTravellers(id))?.people || []).filter((p) => p.link), db = await travellerDatabase();
  if (kept.length) await db.prepare("INSERT OR REPLACE INTO website_travellers(order_id,data,updated) VALUES(?,?,?)").bind(id, JSON.stringify({ people: kept, email: "", phone: "", remarks: "" }), Date.now()).run();
  else await db.prepare("DELETE FROM website_travellers WHERE order_id=?").bind(id).run();
}
// ---- Group links: each traveller fills in their own details. Only a hash of a link is stored; the owner sees it once.
export type TravellerLink = { id: string; created: number; revoked: number; used: number };
const hex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
const hashOf = async (token: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("traveller-link:" + token)))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const linkToken = (value: string | null | undefined) => /^[a-f0-9]{48}$/.exec(value || "")?.[0] || "";
let linkTable: Promise<unknown> | undefined;
async function links() {
  const db = await travellerDatabase();
  linkTable ??= db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS website_traveller_links(id TEXT PRIMARY KEY,order_id TEXT NOT NULL,hash TEXT NOT NULL UNIQUE,created INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0,used INTEGER NOT NULL DEFAULT 0)"),
    db.prepare("CREATE INDEX IF NOT EXISTS web_traveller_link_order ON website_traveller_links(order_id)"),
  ]).catch((error) => { linkTable = undefined; throw error; });
  await linkTable;
  return db;
}
export async function travellerLinks(orderId: string) {
  return (await (await links()).prepare("SELECT id,created,revoked,used FROM website_traveller_links WHERE order_id=? ORDER BY created").bind(orderId).all<TravellerLink>()).results;
}
/** A new link for one traveller. Returns the secret once; it cannot be read back later. */
export async function createTravellerLink(orderId: string) {
  const db = await links(), token = hex(24), id = hex(8);
  const added = await db.prepare("INSERT INTO website_traveller_links(id,order_id,hash,created) SELECT ?,?,?,? WHERE (SELECT count(*) FROM website_traveller_links WHERE order_id=? AND revoked=0)<?")
    .bind(id, orderId, await hashOf(token), Date.now(), orderId, MAX_TRAVELLERS).run();
  return added.meta.changes ? { id, token } : null;
}
/** Closes a link and removes what that traveller sent through it. */
export async function revokeTravellerLink(orderId: string, id: string) {
  const db = await links();
  if (!(await db.prepare("UPDATE website_traveller_links SET revoked=? WHERE order_id=? AND id=? AND revoked=0").bind(Date.now(), orderId, id).run()).meta.changes) return false;
  const saved = await readTravellers(orderId);
  if (saved?.people.some((p) => p.link === id)) {
    const people = saved.people.filter((p) => p.link !== id), { updated: _, ...rest } = saved;
    if (people.length) await db.prepare("INSERT OR REPLACE INTO website_travellers(order_id,data,updated) VALUES(?,?,?)").bind(orderId, JSON.stringify({ ...rest, people }), Date.now()).run();
    else await db.prepare("DELETE FROM website_travellers WHERE order_id=?").bind(orderId).run();
  }
  return true;
}
/** The booking behind a traveller's link, while the link is live and the form is open. Nothing about the owner. */
export async function linkOrder(token: string) {
  if (!linkToken(token)) return null;
  const db = await links();
  const row = await db.prepare(`SELECT l.id AS link,o.id,o.trip_slug AS slug,o.trip_title AS title,o.travel_date AS day,o.quantity,o.option_label AS option,o.payment,o.handling
    FROM website_traveller_links l JOIN website_orders o ON o.id=l.order_id WHERE l.hash=? AND l.revoked=0`).bind(await hashOf(token)).first<{ link: string; id: string; slug: string; title: string; day: string; quantity: number; option: string; payment: string; handling: string }>();
  return row && travellersOpen(row) ? row : null;
}
export function validatePerson(form: FormData, set: QuestionSet = NO_QUESTIONS): Person {
  if (form.get("agree") !== "yes") throw new ContentError("Agreement is required.");
  const v = (k: string) => (typeof form.get(k) === "string" ? String(form.get(k)) : "");
  const person = { first: clean(v("first"), "First name", 80), last: clean(v("last"), "Last name", 80), diet: clean(v("diet"), "Dietary restrictions", 300), health: clean(v("health"), "Health conditions", 300) };
  if (!person.first || !person.last) throw new ContentError("Enter your first and last name.");
  const answers = readAnswers(form, set.questions, "person", "0");
  return { ...person, ...(answers.length ? { answers } : {}) };
}
/** A traveller's own entry, added to the booking's list or replacing their earlier one. The booking contact is untouched. */
export async function saveLinkedPerson(orderId: string, link: string, person: Person) {
  const db = await links(), saved = await readTravellers(orderId);
  const others = (saved?.people || []).filter((p) => p.link !== link);
  if (others.length >= MAX_TRAVELLERS) throw new ContentError("This booking already lists the maximum number of travellers.");
  const { updated: _, ...rest } = saved || { people: [], email: "", phone: "", remarks: "", updated: 0 };
  const data: TravellerForm = { ...rest, people: [...others, { ...person, link }] };
  await db.batch([
    db.prepare("INSERT OR REPLACE INTO website_travellers(order_id,data,updated) VALUES(?,?,?)").bind(orderId, JSON.stringify(data), Date.now()),
    db.prepare("UPDATE website_traveller_links SET used=? WHERE id=? AND order_id=?").bind(Date.now(), link, orderId),
  ]);
}
/** The owner's own rows plus every entry travellers sent themselves, which the owner's form never replaces. */
export const withLinked = (owner: TravellerForm, saved: TravellerForm | null): TravellerForm => ({ ...owner, people: [...owner.people.map(({ link: _, ...p }) => p), ...(saved?.people || []).filter((p) => p.link)] });
/** What the owner's form may show: their own rows in full, travellers' own entries by name only. */
export const ownerView = (saved: TravellerForm | null) => saved ? { ...saved, people: saved.people.filter((p) => !p.link) } : null;
export const linkedNames = (saved: TravellerForm | null) => (saved?.people || []).filter((p) => p.link).map((p) => ({ link: p.link!, name: `${p.first} ${p.last}`.trim() }));