// CRM rules with no storage: identity matching, lifecycle and the derived activity timeline. Pure, so tests run them
// without a database. The CRM owns relationships, not transactions: bookings, requests and payments stay in their
// own tables and are only referenced here (docs/CRM-INTEGRATION.md).

export const PARTY_KINDS = ["person", "organization"] as const;
export type PartyKind = (typeof PARTY_KINDS)[number];

export const PERSON_CLASSES = ["individual", "family", "private-group", "repeat", "product-customer"] as const;
export const ORG_TYPES = ["corporate", "csr", "school", "university", "government", "ngo", "foundation", "travel-agency", "hospitality", "business-partner"] as const;
export const ORG_TYPE_LABELS: Record<(typeof ORG_TYPES)[number], string> = {
  corporate: "Corporate", csr: "CSR", school: "School", university: "University", government: "Government", ngo: "NGO",
  foundation: "Foundation", "travel-agency": "Travel agency", hospitality: "Hotel & hospitality", "business-partner": "Business partner",
};
export const CLASS_LABELS: Record<(typeof PERSON_CLASSES)[number], string> = {
  individual: "Individual traveller", family: "Family", "private-group": "Friends & private group", repeat: "Repeat traveller", "product-customer": "Product customer",
};
export const RELATION_ROLES = ["main", "hr", "procurement", "finance", "decision-maker", "booker", "coordinator", "teacher", "employee", "other"] as const;
export const RELATION_LABELS: Record<(typeof RELATION_ROLES)[number], string> = {
  main: "Main contact", hr: "HR", procurement: "Procurement", finance: "Finance", "decision-maker": "Decision maker",
  booker: "Booker", coordinator: "Coordinator", teacher: "Teacher", employee: "Employee", other: "Other",
};
export const CHANNELS = ["email", "phone", "line", "address", "website"] as const;
export type Channel = (typeof CHANNELS)[number];
export const ACTIVITY_KINDS = ["call", "meeting", "message", "line", "note", "requirement", "complaint", "follow-up"] as const;
export const ACTIVITY_LABELS: Record<(typeof ACTIVITY_KINDS)[number], string> = {
  call: "Phone call", meeting: "Meeting", message: "Customer message summary", line: "LINE conversation summary", note: "Internal note",
  requirement: "Customer requirement", complaint: "Complaint", "follow-up": "Follow-up commitment",
};

export class CrmError extends Error { constructor(message: string, readonly status = 400) { super(message); } }

/** Lowercased, trimmed. No provider-specific rewriting: two spellings that might be different inboxes stay different. */
export function normEmail(value: unknown) {
  const email = String(value ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

/** Digits in +E.164-like form. Thai numbers written 0XXXXXXXX(X) become +66XXXXXXXX(X). Too short to be a phone → "". */
export function normPhone(value: unknown) {
  const raw = String(value ?? "").trim();
  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (raw.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? "+" + digits : "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (/^0\d{8,9}$/.test(digits)) digits = "66" + digits.slice(1);
  return digits.length >= 8 && digits.length <= 15 ? "+" + digits : "";
}

export function normValue(channel: Channel, value: unknown) {
  if (channel === "email") return normEmail(value);
  if (channel === "phone") return normPhone(value);
  if (channel === "line") return String(value ?? "").trim().replace(/^@/, "").toLowerCase();
  return String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

const nameKey = (value: unknown) => String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Same person by name? Blank on either side, the same normalised name, or the same first name. Used only to decide
 *  whether an exact email/phone match may be linked without review; never to merge on names alone. */
export function namesCompatible(a: unknown, b: unknown) {
  const x = nameKey(a), y = nameKey(b);
  if (!x || !y || x === y) return true;
  return x.split(" ")[0] === y.split(" ")[0];
}

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export function partyId(kind: PartyKind, random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = random(10);
  return (kind === "organization" ? "ORG-" : "CUS-") + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("").toUpperCase();
}

export type Candidate = { name: string; email: string; phone: string; sub?: string; profile?: string };
export type Known = { id: string; name: string; emails: string[]; phones: string[] };
export type Resolution = { party: string | null; duplicateOf: string[] };

/** Decide which existing person a website record belongs to. `bySub`/`byProfile` are parties already linked to the
 *  record's Google account or device. A contact match with an incompatible name creates a new party and asks staff. */
export function resolveIdentity(candidate: Candidate, known: Known[], linked: { bySub?: string | null; byProfile?: string | null } = {}): Resolution {
  const email = normEmail(candidate.email), phone = normPhone(candidate.phone);
  for (const id of [linked.bySub, linked.byProfile]) {
    if (!id) continue;
    const party = known.find((k) => k.id === id);
    if (!party) continue;
    if (namesCompatible(party.name, candidate.name)) return { party: id, duplicateOf: [] };
  }
  const matches = known.filter((k) => (email && k.emails.includes(email)) || (phone && k.phones.includes(phone)));
  const same = matches.filter((k) => namesCompatible(k.name, candidate.name));
  if (same.length === 1) return { party: same[0].id, duplicateOf: matches.filter((k) => k !== same[0]).map((k) => k.id) };
  return { party: null, duplicateOf: matches.map((k) => k.id) };
}

// ── Lifecycle: separate fields, each explainable. Configurable thresholds live in LIFECYCLE_DEFAULTS. ──
export const LIFECYCLE_DEFAULTS = { inactiveDays: 365, loyalTrips: 3 };
export const LIFECYCLE_LABELS = {
  lead: "Lead", prospect: "Prospect", opportunity: "Opportunity", "first-time": "First-time customer", returned: "Returned traveller",
  repeat: "Repeat customer", loyal: "Loyal customer", inactive: "Inactive customer", reactivated: "Reactivated customer",
} as const;
export type Lifecycle = keyof typeof LIFECYCLE_LABELS;

export type RequestFact = { id: string; kind: string; slug: string; title: string; day: string; guests: number; amount: number; share: boolean; confirmed: boolean; orderId: string; created: string; owner: string; cancelled: boolean };
export type OrderFact = { id: string; created: string; payment: string; handling: string; trip: string; slug: string; travelDate: string; quantity: number; amount: number; currency: string; paidAt: string; refunded?: number };

const paid = (o: OrderFact) => o.payment === "paid" && o.handling !== "cancelled";

export function lifecycle(requests: RequestFact[], orders: OrderFact[], today: string, rules = LIFECYCLE_DEFAULTS) {
  const purchases = orders.filter(paid).sort((a, b) => (a.paidAt || a.created).localeCompare(b.paidAt || b.created));
  const travelled = purchases.filter((o) => o.travelDate && o.travelDate <= today);
  const upcoming = purchases.filter((o) => !o.travelDate || o.travelDate > today);
  const openAsks = requests.filter((r) => !r.cancelled && !r.orderId);
  const opportunity = openAsks.some((r) => r.share || r.owner || r.amount > 0);
  const lastDates = [...purchases.map((o) => o.travelDate || (o.paidAt || o.created).slice(0, 10)), ...requests.map((r) => r.created.slice(0, 10))].filter(Boolean).sort();
  const last = lastDates.at(-1) || "";
  const days = last ? Math.floor((Date.parse(today) - Date.parse(last)) / 86400000) : 0;
  const reasons: string[] = [];
  let stage: Lifecycle;
  // Reactivated: a purchase that came after a gap longer than the inactive period.
  const gaps = purchases.map((o, i) => (i ? (Date.parse((o.paidAt || o.created).slice(0, 10)) - Date.parse((purchases[i - 1].travelDate || purchases[i - 1].created).slice(0, 10))) / 86400000 : 0));
  if (purchases.length && last && days > rules.inactiveDays && !upcoming.length) { stage = "inactive"; reasons.push(`No purchase or enquiry for ${days} days (rule: ${rules.inactiveDays}).`); }
  else if (purchases.length >= 2 && gaps.at(-1)! > rules.inactiveDays) { stage = "reactivated"; reasons.push(`Bought again after ${Math.round(gaps.at(-1)!)} days without a purchase.`); }
  else if (purchases.length >= rules.loyalTrips) { stage = "loyal"; reasons.push(`${purchases.length} paid bookings (rule: ${rules.loyalTrips}).`); }
  else if (purchases.length >= 2) { stage = "repeat"; reasons.push(`${purchases.length} paid bookings.`); }
  else if (travelled.length) { stage = "returned"; reasons.push("Travelled on a paid booking."); }
  else if (purchases.length) { stage = "first-time"; reasons.push("First paid booking."); }
  else if (opportunity) { stage = "opportunity"; reasons.push("An open request has an owner or a quotation."); }
  else if (openAsks.some((r) => r.kind !== "interest")) { stage = "prospect"; reasons.push("Sent a trip request."); }
  else { stage = "lead"; reasons.push(requests.length ? "Registered interest." : "Known contact with no request or booking yet."); }
  return { stage, label: LIFECYCLE_LABELS[stage], reasons, upcoming: upcoming.length, trips: purchases.length, travelled: travelled.length, lastActivity: last };
}

/**
 * Net payments per currency: each paid, uncancelled booking once, its verified payment less refunds recorded from
 * Stripe (approved rule, 26 Dec 2026). Minor units, never converted. Cash received, not accounting revenue.
 */
export function spend(orders: OrderFact[]) {
  const totals: Record<string, number> = {}, seen = new Set<string>();
  for (const o of orders.filter(paid)) {
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    const net = o.amount - Math.min(Math.max(0, o.refunded || 0), o.amount);
    totals[o.currency || "THB"] = (totals[o.currency || "THB"] || 0) + net;
  }
  return totals;
}

export type TimelineEvent = { key: string; at: string; kind: string; title: string; detail: string; ref?: { type: "request" | "order"; id: string }; by?: string; manual?: boolean };

/** Events derived from owner records. Keys are stable, so the same fact never appears twice. */
export function derivedTimeline(requests: RequestFact[], orders: OrderFact[], today: string): TimelineEvent[] {
  const out: TimelineEvent[] = [];
  for (const r of requests) {
    const what = r.kind==="individual"?"Requested trip availability":r.kind === "interest" ? "Registered interest" : r.kind === "corporate" ? "Sent a corporate request" : "Sent a private trip request";
    out.push({ key: "request:" + r.id, at: r.created, kind: r.kind === "interest" ? "interest" : "enquiry", title: what, detail: `${r.title || r.slug}${r.day ? " · " + r.day : ""} · ${r.guests} traveller${r.guests === 1 ? "" : "s"}`, ref: { type: "request", id: r.id } });
    if (r.share && r.amount) out.push({ key: "quote:" + r.id, at: r.created, kind: "quotation", title: "Quotation published", detail: r.title || r.slug, ref: { type: "request", id: r.id } });
    if (r.confirmed) out.push({ key: "confirmed:" + r.id, at: r.created, kind: "quotation", title: "Customer confirmed the proposal", detail: r.title || r.slug, ref: { type: "request", id: r.id } });
    if (r.cancelled) out.push({ key: "cancelled:" + r.id, at: r.created, kind: "cancelled", title: "Request withdrawn", detail: r.title || r.slug, ref: { type: "request", id: r.id } });
  }
  for (const o of orders) {
    out.push({ key: "order:" + o.id, at: o.created, kind: "booking", title: "Booking created", detail: `${o.trip}${o.travelDate ? " · " + o.travelDate : ""} · ${o.quantity} traveller${o.quantity === 1 ? "" : "s"}`, ref: { type: "order", id: o.id } });
    if (paid(o) || o.payment === "review") out.push({ key: "paid:" + o.id, at: o.paidAt || o.created, kind: "payment", title: o.payment === "review" ? "Payment received, in review" : "Payment verified", detail: o.trip, ref: { type: "order", id: o.id } });
    if (paid(o) && o.travelDate && o.travelDate <= today) out.push({ key: "travelled:" + o.id, at: o.travelDate + "T00:00:00.000Z", kind: "trip", title: "Trip date reached", detail: o.trip, ref: { type: "order", id: o.id } });
    if (o.handling === "cancelled") out.push({ key: "order-cancelled:" + o.id, at: o.created, kind: "cancelled", title: "Booking cancelled", detail: o.trip, ref: { type: "order", id: o.id } });
  }
  return out;
}
