// The rules of the partner API that need no storage: words, ids, units and statuses, in the shape of the OCTO standard
// (docs.octo.travel). Trips, prices and seats come from catalog.ts; bookings from bookings.ts.
import { optionStartDay } from "../website/option-dates";

export type Kind = "direct" | "contract";
export type Mode = "test" | "live";
export type Scope = "read" | "book";
export type ErrorCode = "INVALID_PRODUCT_ID" | "INVALID_OPTION_ID" | "INVALID_UNIT_ID" | "INVALID_AVAILABILITY_ID" | "INVALID_BOOKING_UUID" | "BAD_REQUEST" | "UNPROCESSABLE_ENTITY" | "INTERNAL_SERVER_ERROR" | "UNAUTHORIZED" | "FORBIDDEN" | "TOO_MANY_REQUESTS";
/** An answer the partner can act on. `extra` carries the id that was wrong, as OCTO asks. */
export class PartnerError extends Error {
  constructor(public code: ErrorCode, message: string, public status = 400, public extra: Record<string, string> = {}) { super(message); }
}

export type Pricing = { original: number; retail: number; net: number | null; currency: "THB"; currencyPrecision: 2; includedTaxes: [] };
export const pricing = (original: number, retail: number, net: number | null): Pricing => ({ original, retail, net, currency: "THB", currencyPrecision: 2, includedTaxes: [] });

/** A short, stable id for a name that has none of its own. The same words always give the same id. */
export function idOf(prefix: string, words: string) {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (const ch of words.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim()) { const n = ch.codePointAt(0)!; a = Math.imul(a ^ n, 0x01000193); b = Math.imul(b ^ n, 0x5bd1e995) ^ (b >>> 13); }
  return `${prefix}_${(a >>> 0).toString(36).padStart(7, "0")}${(b >>> 0).toString(36).padStart(7, "0")}`;
}

const MONTH = "[A-Za-z]{3,}", DASH = "\\s*[-–—]\\s*";
const DATE_TEXT = [
  new RegExp(`\\b\\d{4}-\\d{2}-\\d{2}(?:${DASH}\\d{4}-\\d{2}-\\d{2})?\\b`),
  new RegExp(`\\b\\d{1,2}\\s+${MONTH}(?:\\s+\\d{4})?${DASH}\\d{1,2}\\s+${MONTH}\\s+\\d{4}\\b`),
  new RegExp(`\\b\\d{1,2}${DASH}\\d{1,2}\\s+${MONTH}\\s+\\d{4}\\b`),
  new RegExp(`\\b\\d{1,2}\\s+${MONTH}\\s+\\d{4}\\b`),
];
/** What a dated option is apart from its date: "9-11 January 2027 · Single room" is "Single room" on many dates. */
export function optionName(label: string) {
  if (!optionStartDay(label)) return label.trim();
  const found = DATE_TEXT.find((pattern) => pattern.test(label));
  return found ? label.replace(found, " ").replace(/\s+/g, " ").replace(/^[\s·|,:()–—-]+|[\s·|,:(–—-]+$/g, "").trim() : label.trim();
}

export type UnitType = "ADULT" | "YOUTH" | "CHILD" | "INFANT" | "FAMILY" | "SENIOR" | "STUDENT" | "MILITARY" | "OTHER";
export function unitType(label: string): UnitType {
  const said = label.toLowerCase();
  return /infant|baby|ทารก/.test(said) ? "INFANT" : /child|kid|เด็ก/.test(said) ? "CHILD" : /youth|teen|เยาวชน/.test(said) ? "YOUTH" : /senior|elder|ผู้สูงอายุ/.test(said) ? "SENIOR"
    : /student|นักเรียน|นักศึกษา/.test(said) ? "STUDENT" : /family|ครอบครัว/.test(said) ? "FAMILY" : /adult|ผู้ใหญ่|traveller|person/.test(said) ? "ADULT" : "OTHER";
}

export type Unit = { id: string; label: string; type: UnitType };
export type UnitItem = { uuid: string; unitId: string };
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const validDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
export const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
/** Midnight in Bangkok at the start of a day, as an instant. */
export const dayStart = (day: string) => Date.parse(day + "T00:00:00+07:00");
/** OCTO writes instants without fractions of a second. */
export const utc = (at: number | string) => { const ms = typeof at === "number" ? at : Date.parse(at); return Number.isFinite(ms) ? new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z") : null; };

export type AvailabilityStatus = "AVAILABLE" | "FREESALE" | "SOLD_OUT" | "LIMITED" | "CLOSED";
/** `left` null: this day has no seat number, so it is sold freely, exactly as the website sells it. */
export function seatStatus(day: { closed: boolean; left: number | null; capacity: number | null }, wanted = 0): { available: boolean; status: AvailabilityStatus } {
  if (day.closed) return { available: false, status: "CLOSED" };
  if (day.left === null) return { available: true, status: "FREESALE" };
  if (day.left < Math.max(1, wanted)) return { available: false, status: "SOLD_OUT" };
  return { available: true, status: day.capacity && day.left * 2 < day.capacity ? "LIMITED" : "AVAILABLE" };
}

export type BookingStatus = "ON_HOLD" | "CONFIRMED" | "EXPIRED" | "CANCELLED" | "PENDING";
/**
 * OCTO's word for where a booking stands, from the order the whole app shares. A booking that waits for the
 * traveller's payment is PENDING, never CONFIRMED: only Stripe's own report, or a contract, confirms one.
 */
export function bookingStatus(b: { payment: string; handling: string; confirmed: string; cancelled: string; expires: number }, now: number): BookingStatus {
  if (b.handling === "cancelled") return b.cancelled || ["paid", "review", "contract"].includes(b.payment) ? "CANCELLED" : "EXPIRED";
  if (b.payment === "paid" || b.payment === "contract") return "CONFIRMED";
  if (b.payment === "review") return "PENDING";
  if (b.payment === "pending") return b.confirmed ? "PENDING" : "ON_HOLD";
  return b.payment === "failed" && b.expires > now ? "PENDING" : "EXPIRED"; // a failed payment can be tried again until the hold ends
}

const CONTACT = { fullName: 160, firstName: 80, lastName: 80, emailAddress: 160, phoneNumber: 30, postalCode: 20, country: 2, notes: 1000 } as const;
export type Contact = Partial<Record<keyof typeof CONTACT, string>> & { locales?: string[] };
export const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
/** Text a partner sent: control characters removed, a wrong type or too long refused. Missing and null are "". */
export function textOf(value: unknown, name: string, max: number) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new PartnerError("BAD_REQUEST", `${name} must be text.`);
  const clean = value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  if (clean.length > max) throw new PartnerError("BAD_REQUEST", `${name} can have at most ${max} characters.`);
  return clean;
}
export function contactOf(value: unknown): Contact {
  if (value === undefined || value === null) return {};
  if (!isObject(value)) throw new PartnerError("BAD_REQUEST", "contact must be an object.");
  const out: Contact = {};
  for (const [name, max] of Object.entries(CONTACT) as [keyof typeof CONTACT, number][]) { const said = textOf(value[name], "contact." + name, max); if (said) out[name] = said; }
  if (out.emailAddress && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(out.emailAddress)) throw new PartnerError("BAD_REQUEST", "contact.emailAddress is not a valid email address.");
  if (out.phoneNumber && !/^\+?[0-9][0-9 ()-]{6,24}$/.test(out.phoneNumber)) throw new PartnerError("BAD_REQUEST", "contact.phoneNumber is not a valid phone number.");
  if (Array.isArray(value.locales)) out.locales = value.locales.filter((l): l is string => typeof l === "string" && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(l)).slice(0, 5);
  return out;
}
export const nameOf = (contact: Contact) => (contact.fullName || [contact.firstName, contact.lastName].filter(Boolean).join(" ")).slice(0, 120);
export const CONTACT_NEEDED = ["firstName", "lastName", "emailAddress"];
