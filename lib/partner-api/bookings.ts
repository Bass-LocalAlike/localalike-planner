import { seatCheck, seatLimit } from "../projects/trip-live-seats";
import { cleanLabel } from "../performance/attribution";
import { WEBSITE_ORIGIN } from "../website/hosts";
import { cancelUnpaid, createOrder, newOrderId, orderTable, SeatsFull } from "../website/orders";
import { currentPayLink, payLink, PAY_PATH } from "../website/pay-links";
import { keyForSession, setupOf, stripeKeys } from "../website/payment-keys";
import { cancelLate, PAY_MINUTES } from "../website/payment-window";
import { today as dayToday } from "../website/requests";
import { closeCheckoutSession } from "../website/stripe";
import { allDay, daysOf, offerFor, optionIn, priceOf, total, type Counts, type Offer } from "./catalog";
import { bookingStatus, contactOf, dayStart, isObject, nameOf, PartnerError, textOf, utc, UUID, validDay, type Contact, type Mode, type Pricing, type UnitItem } from "./model";
import { cutoffDays, partnerDb, type Account, type Caller } from "./store";

// Partner bookings. A live one is an ordinary row in website_orders, stored by the same statement that counts the
// seats for the website, plus a row here with what the partner asked. A test one exists only here.

/** Holds a partner may have open at once, so nobody can fill a trip without booking it. */
export const OPEN_HOLDS = { direct: 10, contract: 30 } as const;
/** The longest a hold can last from when it was made. Paying first keeps the website's ten minutes. */
export const HOLD_MINUTES = { direct: PAY_MINUTES, contract: 30 } as const;
/** In test mode the traveller "pays" this long after the partner confirms. */
export const TEST_PAY_MS = 10_000;

type Stored = {
  account: string; mode: Mode; uuid: string; order_id: string; kind: "direct" | "contract"; slug: string; option_id: string; option_label: string; title: string; day: string; units: string; quantity: number; pricing: string;
  amount: number; reference: string; contact: string; notes: string; expires: number; created: string; updated: string; confirmed: string; cancelled: string; cancel_requested: string; cancel_reason: string;
};
type Row = Stored & { payment: string; handling: string; paid_at: string; stripe_session: string; changed: string };
const SELECT = "SELECT b.*,coalesce(o.payment,'') AS payment,coalesce(o.handling,'') AS handling,coalesce(o.paid_at,'') AS paid_at,coalesce(o.stripe_session,'') AS stripe_session,coalesce(o.updated_at,'') AS changed FROM partner_api_bookings b LEFT JOIN website_orders o ON o.id=b.order_id AND b.mode='live'";
const fail = (message: string) => new PartnerError("UNPROCESSABLE_ENTITY", message);
const iso = () => new Date().toISOString();
const actorOf = (account: Account) => `Partner API · ${account.business}`;

/** A test booking has no order, so its state is told from what the partner did and the clock. */
function played(row: Row, now: number): Row {
  if (row.mode !== "test") return row;
  const over = !row.confirmed && row.expires <= now, paid = row.kind === "contract" ? "contract" : now - Date.parse(row.confirmed) >= TEST_PAY_MS ? "paid" : "pending";
  return { ...row, payment: row.confirmed ? paid : over ? "expired" : "pending", handling: row.cancelled || over ? "cancelled" : "new", paid_at: row.confirmed && paid === "paid" ? new Date(Date.parse(row.confirmed) + TEST_PAY_MS).toISOString() : "", changed: "" };
}
async function rowOf(caller: Caller, uuid: string): Promise<Row | null> {
  const db = await partnerDb();
  await orderTable();
  const read = async () => { const row = await db.prepare(`${SELECT} WHERE b.account=? AND b.mode=? AND b.uuid=?`).bind(caller.account.id, caller.mode, uuid.toLowerCase()).first<Row>(); return row ? played(row, Date.now()) : null; };
  const row = await read();
  // A hold that ended and has no open payment page is closed now rather than at the next sweep.
  return row && over(row) && (await cancelLate(row.order_id)) ? read() : row;
}
const over = (row: Row) => row.mode === "live" && row.payment === "pending" && row.handling !== "cancelled" && !row.stripe_session && row.expires <= Date.now();
async function mustFind(caller: Caller, uuid: string): Promise<Row> {
  // One answer for a booking that does not exist and one that belongs to somebody else.
  const row = UUID.test(uuid) ? await rowOf(caller, uuid) : null;
  if (!row) throw new PartnerError("INVALID_BOOKING_UUID", "This booking was not found.", 400, { uuid: uuid.slice(0, 80) });
  return row;
}
const statusOf = (row: Row) => bookingStatus(row, Date.now());
const cutoffOf = (row: Row, days: number) => dayStart(row.day) - days * 86_400_000;

async function json(row: Row, withPricing: boolean) {
  const status = statusOf(row), units = JSON.parse(row.units) as UnitItem[], unpaid = ["pending", "failed"].includes(row.payment);
  const cancellable = status === "ON_HOLD" || (status === "PENDING" && unpaid) || (status === "CONFIRMED" && row.payment === "contract" && Date.now() < cutoffOf(row, await cutoffDays()));
  const link = row.mode === "live" && row.kind === "direct" && status === "PENDING" && unpaid && row.expires > Date.now() ? await currentPayLink(row.order_id) : null;
  const confirmed = row.payment === "contract" ? row.confirmed : row.paid_at, updated = [row.updated, row.changed].sort().at(-1)!;
  return {
    id: row.order_id, uuid: row.uuid, testMode: row.mode === "test", resellerReference: row.reference || null, supplierReference: row.order_id, status,
    utcCreatedAt: utc(row.created), utcUpdatedAt: utc(updated), utcExpiresAt: status === "ON_HOLD" || (status === "PENDING" && unpaid) ? utc(row.expires) : null, utcRedeemedAt: null, utcConfirmedAt: confirmed ? utc(confirmed) : null,
    productId: row.slug, optionId: row.option_id, cancellable,
    cancellation: status === "CANCELLED" ? { refund: ["paid", "review"].includes(row.payment) ? "NONE" : "FULL", reason: row.cancel_reason || null, utcCancelledAt: utc(row.cancelled || updated) } : null,
    freesale: false, availabilityId: row.day, availability: { id: row.day, ...allDay(row.day), openingHours: [] },
    contact: { fullName: null, firstName: null, lastName: null, emailAddress: null, phoneNumber: null, locales: [], postalCode: null, country: null, notes: null, ...(JSON.parse(row.contact) as Contact) },
    notes: row.notes || null, deliveryMethods: [], voucher: null,
    unitItems: units.map((unit) => ({ uuid: unit.uuid, resellerReference: null, supplierReference: null, unitId: unit.unitId, status, utcRedeemedAt: null, contact: null, ticket: null })),
    ...(withPricing ? { pricing: JSON.parse(row.pricing) as Pricing } : {}),
    // Not part of OCTO: what a partner needs to finish or follow a booking here.
    localalike: { payment: row.kind === "contract" ? "contract" : "traveller", paymentUrl: link ? WEBSITE_ORIGIN + PAY_PATH + link.token : null, amountOwed: row.payment === "contract" && status === "CONFIRMED" ? row.amount : 0, utcCancellationRequestedAt: row.cancel_requested ? utc(row.cancel_requested) : null },
  };
}

/** The units asked for, counted. An unknown one is refused by name. */
export function countsOf(offer: Offer, items: { unitId?: unknown; quantity?: unknown }[]): Counts {
  const counts: Counts = new Map();
  for (const item of items) {
    const unit = offer.units.find((u) => u.id === item.unitId), n = item.quantity === undefined ? 1 : Number(item.quantity);
    if (!unit) throw new PartnerError("INVALID_UNIT_ID", "This unit does not exist for the option.", 400, { unitId: String(item.unitId ?? "").slice(0, 200) });
    if (!Number.isSafeInteger(n) || n < 0 || n > 500) throw new PartnerError("BAD_REQUEST", "quantity must be a whole number.");
    counts.set(unit.id, (counts.get(unit.id) || 0) + n);
  }
  return counts;
}
function unitItemsOf(value: unknown): UnitItem[] {
  if (!Array.isArray(value) || !value.length || value.length > 100) throw new PartnerError("BAD_REQUEST", "unitItems must list 1 to 100 units.");
  const items = value.map((item) => {
    if (!isObject(item) || typeof item.unitId !== "string") throw new PartnerError("BAD_REQUEST", "Each unit item needs a unitId.");
    if (item.uuid != null && !(typeof item.uuid === "string" && UUID.test(item.uuid))) throw new PartnerError("BAD_REQUEST", "A unit item's uuid is not a valid UUID.");
    return { uuid: (item.uuid as string | null)?.toLowerCase() || crypto.randomUUID(), unitId: item.unitId };
  });
  if (new Set(items.map((item) => item.uuid)).size !== items.length) throw new PartnerError("BAD_REQUEST", "Each unit item needs its own uuid.");
  return items;
}
const sorted = (items: { unitId: string }[]) => items.map((item) => item.unitId).sort().join("|");
function minutesOf(value: unknown, fallback: number) {
  if (value === undefined || value === null) return fallback;
  if (!Number.isSafeInteger(value) || Number(value) < 1) throw new PartnerError("BAD_REQUEST", "expirationMinutes must be a whole number from 1.");
  return Number(value);
}

/** Holds seats. The same uuid again gives back the same booking and holds nothing more. */
export async function reserve(caller: Caller, body: Record<string, unknown>, withPricing: boolean) {
  const { account, mode } = caller;
  if (body.uuid != null && !(typeof body.uuid === "string" && UUID.test(body.uuid))) throw new PartnerError("BAD_REQUEST", "uuid is not a valid UUID.");
  const uuid = (body.uuid as string | null)?.toLowerCase() || crypto.randomUUID(), items = unitItemsOf(body.unitItems);
  const again = async () => {
    const row = await rowOf(caller, uuid);
    if (!row) return null;
    if (row.slug !== body.productId || row.option_id !== body.optionId || row.day !== body.availabilityId || sorted(JSON.parse(row.units) as UnitItem[]) !== sorted(items)) throw fail("This uuid belongs to another booking. Use a new one.");
    return json(row, withPricing);
  };
  const known = await again();
  if (known) return known;

  const offer = await offerFor(account, body.productId), option = optionIn(offer, body.optionId), day = body.availabilityId;
  if (!validDay(day)) throw new PartnerError("INVALID_AVAILABILITY_ID", "Send the availabilityId from an availability answer.", 400, { availabilityId: String(day ?? "").slice(0, 80) });
  if (body.currency != null && body.currency !== "THB") throw new PartnerError("BAD_REQUEST", "Prices are in THB only.");
  const notes = textOf(body.notes, "notes", 1000), counts = countsOf(offer, items), wanted = total(counts);
  const [seats] = await daysOf(offer, option, day, day);
  if (!seats) throw new PartnerError("INVALID_AVAILABILITY_ID", "This option does not leave on that day.", 400, { availabilityId: day });
  if (seats.closed) throw fail("This day is closed for booking.");
  const priced = priceOf(offer, option, day, counts), people = priced.quote.quantity, full = () => fail("There are not enough seats left on this day.");
  if (seats.left !== null && seats.left < people) throw full();
  if (mode === "live" && account.kind === "direct" && !setupOf(await stripeKeys()).ready) throw fail("Payments are not open right now. Try again later.");

  const db = await partnerDb(), at = iso(), minutes = Math.min(HOLD_MINUTES[account.kind], minutesOf(body.expirationMinutes, PAY_MINUTES)), most = OPEN_HOLDS[account.kind];
  await orderTable();
  const id = mode === "live" ? newOrderId(dayToday()) : "TEST-" + crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase();
  const columns = "account,mode,uuid,order_id,kind,slug,option_id,option_label,title,day,units,quantity,pricing,amount,notes,expires,created,updated";
  const values = [account.id, mode, uuid, id, account.kind, offer.trip.slug, option.id, option.label, offer.trip.title, day, JSON.stringify(items), wanted, JSON.stringify(priced.pricing), priced.amount, notes, Date.parse(at) + minutes * 60_000, at, at];
  const marks = values.map(() => "?").join(",");
  const tooMany = () => new PartnerError("UNPROCESSABLE_ENTITY", `You have ${most} open holds. Confirm or cancel one first.`);
  if (mode === "test") {
    const open = "SELECT count(*) FROM partner_api_bookings WHERE account=? AND mode='test' AND confirmed='' AND cancelled='' AND expires>?";
    const made = await db.prepare(`INSERT OR IGNORE INTO partner_api_bookings(${columns}) SELECT ${marks} WHERE (${open})<?`).bind(...values, account.id, Date.now(), most).run();
    const stored = await again();
    if (!made.meta.changes && !stored) throw tooMany();
    return stored!;
  }
  if ((await seatCheck(offer.trip.slug, day, people, dayToday())) !== "ok") throw full();
  const departure = await seatLimit(offer.trip.slug, day), cap = offer.trip.group?.dailyCap, limit = cap ? Math.min(cap, departure ?? Infinity) : departure;
  const holds = "SELECT count(*) FROM partner_api_bookings b JOIN website_orders w ON w.id=b.order_id WHERE b.account=? AND w.payment='pending' AND w.handling<>'cancelled' AND b.expires>?";
  try {
    // Seats, the partner's own limits and the uuid are checked inside the insert, so two calls at the same moment
    // cannot take the same last seat, make the same booking twice or pass the cap together.
    await createOrder(id, offer.trip, { ...priced.quote, amount: priced.amount, unitAmount: priced.unitAmount }, { name: "", email: "", phone: "", note: notes },
      { source: "partner-api", medium: "api", campaign: cleanLabel(account.business) || cleanLabel(account.id) }, limit, false, {
        guard: { sql: `NOT EXISTS(SELECT 1 FROM partner_api_bookings WHERE account=? AND mode='live' AND uuid=?) AND EXISTS(SELECT 1 FROM partner_api_accounts WHERE id=? AND status='active' AND kind=?) AND (${holds})<?`, args: [account.id, uuid, account.id, account.kind, account.id, Date.now(), most] },
        also: (store) => [store.prepare(`INSERT INTO partner_api_bookings(${columns}) SELECT ${marks} WHERE EXISTS(SELECT 1 FROM website_orders WHERE id=?)`).bind(...values, id)],
      });
  } catch (error) {
    if (!(error instanceof SeatsFull)) throw error;
    const other = await again();
    if (other) return other;
    if (Number(await db.prepare(`SELECT (${holds}) AS n`).bind(account.id, Date.now()).first<number>("n")) >= most) throw tooMany();
    throw full();
  }
  return (await again())!;
}

/**
 * Finishes a booking. On a contract it is confirmed at once and the amount is owed. Otherwise it waits for the
 * traveller: the answer carries our payment link, and only Stripe's report turns it into CONFIRMED.
 */
export async function confirm(caller: Caller, uuid: string, body: Record<string, unknown>, withPricing: boolean) {
  const { account } = caller, row = await mustFind(caller, uuid), status = statusOf(row);
  if (status === "CONFIRMED" || status === "PENDING") return json(row, withPricing);
  if (status !== "ON_HOLD" || row.expires <= Date.now()) throw fail(status === "CANCELLED" ? "This booking was cancelled." : "This hold has ended. Check availability and book again.");
  if (body.unitItems !== undefined && sorted(unitItemsOf(body.unitItems)) !== sorted(JSON.parse(row.units) as UnitItem[])) throw fail("The units cannot change here. Cancel this hold and book again.");
  const contact = { ...(JSON.parse(row.contact) as Contact), ...contactOf(body.contact) }, name = nameOf(contact), reference = textOf(body.resellerReference, "resellerReference", 120) || row.reference;
  if (!name || !contact.emailAddress) throw new PartnerError("BAD_REQUEST", "contact needs the lead traveller's name and emailAddress.");
  if (row.kind === "contract" && account.kind !== "contract") throw fail("Your contract is not active, so this booking cannot be confirmed.");
  const db = await partnerDb(), at = iso(), now = Date.now(), person = [name, contact.emailAddress.toLowerCase(), contact.phoneNumber || ""];
  const mark = (condition: string, ...args: unknown[]) => db.prepare(`UPDATE partner_api_bookings SET contact=?,reference=?,confirmed=?,updated=? WHERE account=? AND mode=? AND uuid=? AND confirmed='' AND cancelled='' AND ${condition}`)
    .bind(JSON.stringify(contact), reference, at, at, account.id, caller.mode, row.uuid, ...args);
  const owed = "SELECT coalesce(sum(w.amount),0) FROM partner_api_bookings p JOIN website_orders w ON w.id=p.order_id WHERE p.account=? AND w.payment='contract' AND w.handling<>'cancelled'";
  if (caller.mode === "test") await mark("expires>?", now).run();
  else if (row.kind === "contract") {
    // The hold, the contract and the ceiling are checked by the statement that confirms, never before it.
    const [done] = await db.batch([
      db.prepare(`UPDATE website_orders SET payment='contract',customer_name=?,customer_email=?,customer_phone=?,updated_at=?,revision=revision+1 WHERE id=? AND payment='pending' AND handling<>'cancelled'
        AND EXISTS(SELECT 1 FROM partner_api_bookings WHERE order_id=website_orders.id AND expires>?) AND EXISTS(SELECT 1 FROM partner_api_accounts WHERE id=? AND kind='contract' AND status='active' AND (credit IS NULL OR (${owed})+website_orders.amount<=credit))`)
        .bind(...person, at, row.order_id, now, account.id, account.id),
      mark("EXISTS(SELECT 1 FROM website_orders WHERE id=order_id AND payment='contract')"),
    ]);
    if (!done.meta.changes) {
      const after = await mustFind(caller, uuid);
      if (statusOf(after) === "CONFIRMED") return json(after, withPricing);
      if (statusOf(after) !== "ON_HOLD" || after.expires <= Date.now()) throw fail("This hold has ended. Check availability and book again.");
      throw fail("This booking would pass the ceiling of your contract. Contact Local Alike.");
    }
  } else {
    const [, done] = await db.batch([
      db.prepare("UPDATE website_orders SET customer_name=?,customer_email=?,customer_phone=?,updated_at=? WHERE id=? AND payment='pending' AND handling<>'cancelled'").bind(...person, at, row.order_id),
      mark("expires>? AND EXISTS(SELECT 1 FROM website_orders WHERE id=order_id AND payment='pending' AND handling<>'cancelled')", now),
    ]);
    if (done.meta.changes) await payLink(actorOf(account), row.order_id);
  }
  const after = await mustFind(caller, uuid);
  // The link is made after the booking is marked; if that step failed before, asking again makes it now.
  if (after.mode === "live" && after.kind === "direct" && statusOf(after) === "PENDING" && after.payment === "pending" && !(await currentPayLink(after.order_id))) await payLink(actorOf(account), after.order_id);
  return json(after, withPricing);
}

/** Asks for more time. A contract hold can reach 30 minutes; one the traveller pays for keeps its ten. */
export async function extend(caller: Caller, uuid: string, body: Record<string, unknown>, withPricing: boolean) {
  const row = await mustFind(caller, uuid), minutes = minutesOf(body.expirationMinutes, PAY_MINUTES);
  if (statusOf(row) !== "ON_HOLD" || row.expires <= Date.now()) throw fail("Only a booking on hold can be extended.");
  const until = Math.min(Date.now() + minutes * 60_000, Date.parse(row.created) + HOLD_MINUTES[row.kind] * 60_000);
  await (await partnerDb()).prepare("UPDATE partner_api_bookings SET expires=max(expires,?),updated=? WHERE account=? AND mode=? AND uuid=? AND confirmed='' AND cancelled='' AND expires>?").bind(until, iso(), caller.account.id, caller.mode, row.uuid, Date.now()).run();
  return json(await mustFind(caller, uuid), withPricing);
}

/**
 * Cancels what has not been paid, and a contract booking until its cutoff. Anything else is kept as a request for the
 * team, and answered as an error, so a partner never tells a traveller it is cancelled when it is not.
 */
export async function cancel(caller: Caller, uuid: string, body: Record<string, unknown>, withPricing: boolean) {
  const { account } = caller, reason = textOf(body.reason, "reason", 300), db = await partnerDb();
  let row = await mustFind(caller, uuid);
  if (statusOf(row) === "CANCELLED") return json(row, withPricing);
  if (statusOf(row) === "EXPIRED") throw fail("This booking has already ended. Nothing is held.");
  const where = "WHERE account=? AND mode=? AND uuid=?", key = [account.id, caller.mode, row.uuid];
  const done = async () => { const at = iso(); await db.prepare(`UPDATE partner_api_bookings SET cancelled=?,cancel_reason=?,updated=? ${where}`).bind(at, reason, at, ...key).run(); return json(await mustFind(caller, uuid), withPricing); };
  if (["pending", "failed"].includes(row.payment)) {
    if (row.mode === "test") return done();
    // The payment page closes first, so nobody can pay for a booking that is already cancelled.
    const page = row.stripe_session ? await closeCheckoutSession(row.stripe_session, await keyForSession(row.stripe_session)) : "closed";
    if (page === "unknown") throw fail("The payment page could not be closed. Try again in a minute.");
    if (page === "closed" && (await cancelUnpaid(row.order_id, actorOf(account)))) return done();
    row = await mustFind(caller, uuid);
    if (page === "closed" && ["CANCELLED", "EXPIRED"].includes(statusOf(row))) return json(row, withPricing);
  }
  if (row.payment === "contract" && Date.now() < cutoffOf(row, await cutoffDays())) {
    if (row.mode === "test") return done();
    const changed = await db.prepare("UPDATE website_orders SET handling='cancelled',handled_by=?,updated_at=?,revision=revision+1 WHERE id=? AND payment='contract' AND handling<>'cancelled'").bind(actorOf(account), iso(), row.order_id).run();
    return changed.meta.changes ? done() : json(await mustFind(caller, uuid), withPricing);
  }
  await db.prepare(`UPDATE partner_api_bookings SET cancel_requested=CASE cancel_requested WHEN '' THEN ? ELSE cancel_requested END,cancel_reason=?,updated=? ${where}`).bind(iso(), reason, iso(), ...key).run();
  throw fail(row.payment === "contract" ? "The cancellation cutoff has passed. Your request was sent to Local Alike; the booking stands until they answer." : "This booking is paid. Your request was sent to Local Alike; the booking stands until they answer.");
}

/** Changes the reference, notes or contact. Another trip, day or group is a new booking, because its seats and price are. */
export async function change(caller: Caller, uuid: string, body: Record<string, unknown>, withPricing: boolean) {
  const row = await mustFind(caller, uuid), status = statusOf(row);
  if (status === "CANCELLED" || status === "EXPIRED") throw fail("This booking has ended and cannot be changed.");
  const same = (name: string, now: string) => body[name] === undefined || body[name] === now;
  if (!same("productId", row.slug) || !same("optionId", row.option_id) || !same("availabilityId", row.day) || (body.unitItems !== undefined && sorted(unitItemsOf(body.unitItems)) !== sorted(JSON.parse(row.units) as UnitItem[]))) throw fail("The trip, day and units cannot change here. Cancel this booking and make a new one.");
  const contact = { ...(JSON.parse(row.contact) as Contact), ...contactOf(body.contact) }, notes = body.notes === undefined ? row.notes : textOf(body.notes, "notes", 1000), reference = body.resellerReference === undefined ? row.reference : textOf(body.resellerReference, "resellerReference", 120);
  const db = await partnerDb(), at = iso(), sent = body.contact !== undefined && body.contact !== null;
  await db.batch([
    db.prepare("UPDATE partner_api_bookings SET contact=?,notes=?,reference=?,updated=? WHERE account=? AND mode=? AND uuid=?").bind(JSON.stringify(contact), notes, reference, at, caller.account.id, caller.mode, row.uuid),
    ...(row.mode === "live" && sent ? [db.prepare("UPDATE website_orders SET customer_name=CASE ?1 WHEN '' THEN customer_name ELSE ?1 END,customer_email=CASE ?2 WHEN '' THEN customer_email ELSE ?2 END,customer_phone=CASE ?3 WHEN '' THEN customer_phone ELSE ?3 END,updated_at=?4 WHERE id=?5").bind(nameOf(contact), (contact.emailAddress || "").toLowerCase(), contact.phoneNumber || "", at, row.order_id)] : []),
    ...(row.mode === "live" && notes !== row.notes ? [db.prepare("UPDATE website_orders SET customer_note=?,updated_at=? WHERE id=? AND customer_note=?").bind(notes, at, row.order_id, row.notes)] : []),
  ]);
  return json(await mustFind(caller, uuid), withPricing);
}
export const read = async (caller: Caller, uuid: string, withPricing: boolean) => json(await mustFind(caller, uuid), withPricing);

export const LIST_LIMIT = 100;
/** The partner's own bookings, by its reference, ours, or travel day. OCTO asks for at least one of them. */
export async function list(caller: Caller, query: URLSearchParams, withPricing: boolean) {
  const get = (name: string) => (query.get(name) || "").trim().slice(0, 160), from = get("localDate") || get("localDateStart"), to = get("localDate") || get("localDateEnd");
  if (!get("resellerReference") && !get("supplierReference") && !(from && to)) throw new PartnerError("BAD_REQUEST", "Send resellerReference, supplierReference, localDate, or localDateStart with localDateEnd.");
  if ((from && !validDay(from)) || (to && !validDay(to))) throw new PartnerError("BAD_REQUEST", "Dates look like 2027-01-31.");
  const wanted: [string, string][] = [["b.reference=?", get("resellerReference")], ["b.order_id=?", get("supplierReference")], ["b.day>=?", from], ["b.day<=?", to], ["b.slug=?", get("productId")], ["b.option_id=?", get("optionId")]].filter((pair): pair is [string, string] => !!pair[1]);
  const db = await partnerDb();
  await orderTable();
  const rows = (await db.prepare(`${SELECT} WHERE b.account=? AND b.mode=? AND ${wanted.map(([sql]) => sql).join(" AND ")} ORDER BY b.created DESC LIMIT ${LIST_LIMIT}`).bind(caller.account.id, caller.mode, ...wanted.map(([, value]) => value)).all<Row>()).results;
  return Promise.all(rows.map((row) => json(played(row, Date.now()), withPricing)));
}

export type OfficeBooking = { account: string; business: string; order_id: string; mode: Mode; kind: string; title: string; option_label: string; day: string; quantity: number; amount: number; reference: string; created: string; status: string; cancelRequested: boolean; owed: number };
/** For the back office: every partner's bookings, newest first, without anything about the travellers. */
export async function officeBookings(account = "", mode: Mode = "live"): Promise<OfficeBooking[]> {
  const db = await partnerDb();
  await orderTable();
  const rows = (await db.prepare(`${SELECT.replace("SELECT b.*", "SELECT b.*,a.business AS business")} JOIN partner_api_accounts a ON a.id=b.account WHERE (?1='' OR b.account=?1) AND b.mode=?2 ORDER BY b.cancel_requested<>'' AND coalesce(o.handling,'')<>'cancelled' DESC,b.created DESC LIMIT 200`).bind(account, mode).all<Row & { business: string }>()).results;
  return rows.map((stored) => { const row = { ...played(stored, Date.now()), business: stored.business }, status = statusOf(row); return { account: row.account, business: row.business, order_id: row.order_id, mode: row.mode, kind: row.kind, title: row.title, option_label: row.option_label, day: row.day, quantity: row.quantity, amount: row.amount, reference: row.reference, created: row.created, status, cancelRequested: !!row.cancel_requested && status !== "CANCELLED", owed: row.payment === "contract" && status === "CONFIRMED" && row.mode === "live" ? row.amount : 0 }; });
}
