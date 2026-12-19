// Who is travelling on a paid booking: names for the insurance, contact for the guide, food and health notes.
// Only the device that made the booking sees what was sent; staff need the website.bookings permission.
import { askedExtras } from "./extras";
import { ContentError } from "./model";
import { fillCustomer, setExtrasNote, validOrderId, validateCustomer } from "./orders";
import { today } from "./requests";
import { travellerDatabase } from "./traveller";

export type Person = { first: string; last: string; diet: string; health: string };
export type TravellerForm = { people: Person[]; email: string; phone: string; remarks: string; extra?: string[]; extraDetail?: string };
export type TravellerOrder = { id: string; title: string; day: string; quantity: number; option: string; payment: string; handling: string; email: string; phone: string; claimed: number };
export const MAX_TRAVELLERS = 40;

const clean = (value: unknown, label: string, max: number) => {
  const text = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim() : "";
  if (text.length > max) throw new ContentError(`${label} is too long.`);
  return text;
};
/** What was typed, unchecked, so a form with a mistake can be shown again. */
export function typedTravellers(form: FormData): TravellerForm {
  const all = (name: string) => form.getAll(name).map((v) => (typeof v === "string" ? v.slice(0, 600) : "")), one = (name: string) => all(name)[0] || "";
  const last = all("last"), diet = all("diet"), health = all("health");
  return { people: all("first").slice(0, MAX_TRAVELLERS).map((first, i) => ({ first, last: last[i] || "", diet: diet[i] || "", health: health[i] || "" })), email: one("email"), phone: one("phone"), remarks: String(form.get("remarks") || "").slice(0, 1200), ...askedExtras(form) };
}
export function validateTravellers(form: FormData): TravellerForm {
  if (form.get("agree") !== "yes") throw new ContentError("Agreement is required.");
  const typed = typedTravellers(form);
  const people = typed.people.map((p) => ({ first: clean(p.first, "First name", 80), last: clean(p.last, "Last name", 80), diet: clean(p.diet, "Dietary restrictions", 300), health: clean(p.health, "Health conditions", 300) })).filter((p) => p.first || p.last || p.diet || p.health);
  if (!people.length || people.some((p) => !p.first || !p.last)) throw new ContentError("Enter each traveller's first and last name.");
  const { email, phone } = validateCustomer({ name: people[0].first, email: typed.email, phone: typed.phone });
  return { people, email, phone, remarks: clean(typed.remarks, "Remarks", 1000), extra: typed.extra, extraDetail: typed.extraDetail };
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
  return db.prepare(`SELECT o.id,o.trip_title AS title,o.travel_date AS day,o.quantity,o.option_label AS option,o.payment,o.handling,o.customer_email AS email,o.customer_phone AS phone,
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
export async function deleteTravellers(id: string) {
  await setExtrasNote(id, "");
  await (await travellerDatabase()).prepare("DELETE FROM website_travellers WHERE order_id=?").bind(id).run();
}