import {allowedTotal} from "./group-price";
// Bookings the team records by hand, and the payment link the team gives the customer for one of them.
//
// The customer pays first and signs in afterwards: the link opens our own page with the booking and a Pay
// button. Pressing it opens Stripe for the stored amount. Only once Stripe reports that payment is the booking tied
// to the phone that made it (as a website booking is): a link may be forwarded, and pressing Pay proves nothing.
// After paying they land on traveller details, where they are asked to sign in with Google so the trip
// moves into their account. A link stays the same until the booking is paid, so a QR code shown once keeps working;
// the team can replace it, which closes the old one.
import { ContentError, bookableOptions, quoteBooking } from "./model";
import { createOrder, listOrders, newOrderId, rememberPayer, replaceSession, validOrderId, validateCustomer, type Order } from "./orders";
import { keyForSession, setupOf, stripeKeys } from "./payment-keys";
import { today as dayToday } from "./requests";
import { seatWarning, seatsGone, seatsToPay, type SeatWarning } from "./pay-seats";
import { publicSite } from "./store";
import { closeCheckoutSession, createCheckoutSession } from "./stripe";
import { travellerDatabase } from "./traveller";
import { partnerHold } from "../partner-api/holds";
import { PAY_WINDOW_NOTE } from "./payment-window";
import { TRAVELLERS } from "./traveller-form";
import { QUOTE_ORIGIN, WEBSITE_ORIGIN } from "./hosts";
import { CUSTOM_SLUG, companyName, discountNote, readDiscount, saleStatements, sellerName, staffSale, staffSaleTable, tripDetails, type SaleTrip } from "./staff-sales";

export const PAY_PATH = "/pay/";
/** Where the browser goes on the website after paying a link opened on qt.localalike.com. */
export const PAID_PATH = "/pay/done";
/** The address customers are given: qt.localalike.com/<link>. The same link also opens at www.localalike.com/pay/<link>. */
export const payAddress = (token: string) => QUOTE_ORIGIN + "/" + token;
export const payToken = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9_-]{32}$/.test(value) ? value : "";
const newToken = () => { const bytes = crypto.getRandomValues(new Uint8Array(24)); return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_"); };

let ready: Promise<void> | null = null;
async function database() {
  const db = await travellerDatabase();
  ready ||= db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS website_pay_links (token TEXT PRIMARY KEY,order_id TEXT NOT NULL,created_at TEXT NOT NULL,created_by TEXT NOT NULL,closed_at TEXT NOT NULL DEFAULT '')"),
    db.prepare("CREATE INDEX IF NOT EXISTS web_pay_links_order ON website_pay_links(order_id,closed_at)"),
  ]).then(() => undefined).catch((error) => { ready = null; throw error; });
  await ready;
  return db;
}

/**
 * Why a booking cannot take a payment now, or "" when it can. The same rules as paying again from My trips.
 * `anyDay`: a trip Sales put together stays payable until it is paid or cancelled, also after its travel date (a company
 * often pays afterwards). One the website sells closes with its travel date, as its seats do.
 */
export function notPayable(order: Pick<Order, "payment" | "handling" | "travelDate" | "amount">, today: string, anyDay = false) {
  if (order.payment === "paid" || order.payment === "review") return "This booking is already paid.";
  if (order.payment === "contract") return "The partner pays for this booking under its contract.";
  if (order.handling === "cancelled") return "This booking was cancelled.";
  if (!anyDay && (!order.travelDate || order.travelDate < today)) return "The travel date has passed.";
  if (!(order.amount > 0)) return "This booking has no amount to pay.";
  if (!["pending", "failed", "expired"].includes(order.payment)) return "This booking cannot take a payment.";
  return "";
}

export type TripInput = { trip?: unknown; option?: unknown; date?: unknown; guests?: unknown; counts?: unknown; total?: unknown; reason?: unknown; discount?: unknown; discountIn?: unknown; custom?: unknown; title?: unknown; programme?: unknown; details?: unknown; photos?: unknown; holds?: unknown };
export type RecordInput = TripInput & { trips?: unknown; name?: unknown; email?: unknown; phone?: unknown; note?: unknown; company?: unknown };
/** Whether the booking holds only trips Sales put together, which can be paid on any day. */
export const anyDayOrder = async (id: string) => (await staffSale(id))?.kind === "custom";
const MAX_TRIPS = 10;
/** A trip of the booking being made: what is stored, how the booking row counts it and a note for the team. */
type Line = { trip: SaleTrip; quantity: number; unitAmount: number; note: string };
type Site = Awaited<ReturnType<typeof publicSite>>["site"];
const oneLine = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
const WRONG_TOTAL = "Enter the total in baht, for example 4500.";
/** Baht as typed, in satang; 0 when it is not an amount. */
const satang = (value: unknown, least: number) => { const baht = Number(value); return Number.isFinite(baht) && baht >= least && baht <= 5_000_000 && Math.abs(Math.round(baht * 100) - baht * 100) <= 1e-6 ? Math.round(baht * 100) : 0; };

/** A trip on the website. Its price is always worked out from the trip; Sales may take a discount off it, or give a total with the reason. */
async function websiteLine(actor: string, input: TripInput, site: Site, today: string): Promise<Line> {
  let trip = site.trips.find((item) => item.slug === input.trip);
  if(trip?.group){
    const {programs,retail}=await import("./programs");
    const current=(await programs()).find(p=>p.slug===input.trip);
    trip=current?(await (await import("../promotions/program-store")).applyOffers([retail(current)]))[0]:undefined;
  }
  if (!trip) throw new ContentError("Choose a trip.");
  // A trip priced by traveller type (adult, child) takes a count for each; the guests are their sum.
  const counts = trip.rates?.length && Array.isArray(input.counts) ? input.counts.slice(0, trip.rates.length).map((n) => Math.trunc(Number(n)) || 0) : [];
  const guests = counts.length ? counts.reduce((a, b) => a + b, 0) : Math.trunc(Number(input.guests)), option = Math.trunc(Number(input.option));
  if (!(guests >= 1 && guests <= 60)) throw new ContentError("Enter between 1 and 60 guests.");
  const quote = quoteBooking(trip, option, guests, typeof input.date === "string" ? input.date : "", today, counts), reason = oneLine(input.reason, 300);
  let amount = quote.amount, note = "";
  if (input.total !== undefined && input.total !== null && input.total !== "") {
    const total = satang(input.total, 1);
    if (!total) throw new ContentError(WRONG_TOTAL);
    if (!reason) throw new ContentError("Say why the total differs from the trip price.");
    if (total !== quote.amount) note = `Total set by ${actor}: ${reason}`;
    amount = total;
  } else amount -= readDiscount(input.discount, input.discountIn, quote.amount);
  if (!allowedTotal(quote.deal, amount)) throw new ContentError("This total is below the group pricing limit.");
  const list = Math.max(quote.amount, amount), line = { slug: trip.slug, title: trip.title, optionLabel: quote.optionLabel, travelDate: quote.travelDate, guests, list, discount: list - amount, amount, details: tripDetails(input.details), photos: trip.slug, holds: input.holds !== false };
  return { trip: line, quantity: amount === quote.amount ? quote.quantity : guests, unitAmount: amount === quote.amount ? quote.unitAmount : amount, note: note || (line.discount ? discountNote(actor, line, reason) : "") };
}
/** A trip Sales put together, not on the website: Sales writes its name, date, size, what it includes and the price. */
function customLine(actor: string, input: TripInput, site: Site): Line {
  const title = oneLine(input.title, 160), date = typeof input.date === "string" ? input.date : "", guests = Math.trunc(Number(input.guests));
  if (!title) throw new ContentError("Enter the trip name.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw new ContentError("Choose the travel date.");
  if (!(guests >= 1 && guests <= 1000)) throw new ContentError("Enter between 1 and 1,000 travellers.");
  const list = satang(input.total, 10);
  if (!list) throw new ContentError(WRONG_TOTAL);
  const discount = readDiscount(input.discount, input.discountIn, list), photos = site.trips.find((trip) => trip.slug === input.photos && trip.published)?.slug || "";
  const trip = { slug: CUSTOM_SLUG, title, optionLabel: oneLine(input.programme, 120), travelDate: date, guests, list, discount, amount: list - discount, details: tripDetails(input.details), photos, holds: false };
  return { trip, quantity: guests, unitAmount: trip.amount, note: discount ? discountNote(actor, trip, oneLine(input.reason, 300)) : "" };
}

/** Days this sale takes over their seats, the same trip and day counted together. Sales may still sell. */
export async function overSeats(trips: Pick<SaleTrip, "slug" | "title" | "travelDate" | "guests" | "holds">[]): Promise<SeatWarning[]> {
  const days = new Map<string, { slug: string; title: string; date: string; guests: number }>();
  for (const trip of trips) if (trip.slug !== CUSTOM_SLUG && trip.holds) { const day = trip.slug + " " + trip.travelDate, seen = days.get(day); if (seen) seen.guests += trip.guests; else days.set(day, { slug: trip.slug, title: trip.title, date: trip.travelDate, guests: trip.guests }); }
  return (await Promise.all([...days.values()].map((day) => seatWarning(day.slug, day.date, day.guests, day.title)))).filter((day): day is SeatWarning => !!day);
}

/**
 * A booking taken by the team: one trip, or several paid together (`trips`). One website trip is stored as that trip, as a
 * website booking is. Several are stored under "private" with the first day of travel, and each trip in staff_sale_trips.
 */
export async function recordOrder(actor: string, input: RecordInput, signedInAs = ""): Promise<Order> {
  const { site } = await publicSite(), today = dayToday(), asked = Array.isArray(input.trips) ? input.trips.map((item) => (item && typeof item === "object" ? item as TripInput : {})) : [input];
  if (!asked.length || asked.length > MAX_TRIPS) throw new ContentError(`Add between 1 and ${MAX_TRIPS} trips.`);
  const lines: Line[] = [];
  for (const [n, item] of asked.entries()) {
    try { lines.push(item.custom === true ? customLine(actor, item, site) : await websiteLine(actor, item, site, today)); }
    catch (error) { throw error instanceof ContentError && asked.length > 1 ? new ContentError(`Trip ${n + 1}: ${error.message}`, error.status) : error; }
  }
  const customer = validateCustomer({ name: input.name, email: input.email, phone: input.phone, note: input.note }), company = companyName(input.company);
  const trips = lines.map((line) => line.trip), amount = trips.reduce((sum, trip) => sum + trip.amount, 0);
  // Stripe takes no less than 10 baht.
  if (amount < 1000) throw new ContentError("The total to pay must be at least ฿10.");
  if (amount > 500_000_000) throw new ContentError("The total to pay is at most ฿5,000,000.");
  const id = newOrderId(today), at = new Date().toISOString(), one = lines.length === 1 ? lines[0] : null, db = await staffSaleTable();
  const quote = one ? { optionLabel: one.trip.optionLabel, travelDate: one.trip.travelDate, quantity: one.quantity, unitAmount: one.unitAmount, amount, currency: "thb" }
    : { optionLabel: "", travelDate: trips.map((trip) => trip.travelDate).sort()[0], quantity: Math.max(...trips.map((trip) => trip.guests)), unitAmount: amount, amount, currency: "thb" };
  const over = await overSeats(trips);
  const sale = { orderId: id, seller: actor, sellerName: await sellerName(actor, signedInAs), kind: trips.every((trip) => trip.slug === CUSTOM_SLUG) ? "custom" as const : "trip" as const, company, createdAt: at, trips };
  const note = [`Recorded in Planner by ${actor}.`, ...lines.map((line) => line.note).filter(Boolean), ...over.map((day) => `Sold ${day.over} over the seats: ${day.title.slice(0, 60)}, ${day.date}.`), ...trips.filter((trip) => trip.slug !== CUSTOM_SLUG && !trip.holds).map((trip) => `Seats not taken off the website: ${trip.title.slice(0, 60)}, ${trip.travelDate}.`)].join(" ").slice(0, 2000);
  await createOrder(id, one ? one.trip : { slug: CUSTOM_SLUG, title: trips.map((trip) => trip.title).join(" + ").slice(0, 300) }, quote, customer, null, null, true, { guard: { sql: "1=1", args: [] }, also: (store) => [
    store.prepare("UPDATE website_orders SET staff_note=?,handled_by=?,updated_at=? WHERE id=?").bind(note, actor, at, id),
    ...saleStatements(db, sale),
  ] });
  const order = (await listOrders(1, id))[0];
  if (!order) throw new ContentError("The booking was saved but could not be read back. Reload the list.", 503);
  return order;
}

/** Trips the team can record a booking for: those the website sells online, with the options open today. */
export async function bookableTrips() {
  const { site } = await publicSite(), today = dayToday();
  return site.trips.filter((trip) => trip.booking === "online" && trip.published).map((trip) => ({
    slug: trip.slug, title: trip.title, pricing:trip.pricing, perPerson: !!trip.perPerson,
    rates: (trip.rates || []).map((rate) => ({ label: rate.label, price: rate.price })),
    options: bookableOptions(trip, today).map((option) => ({ index: option.index, label: option.label, price: option.price, date:option.date, dated: !!option.date })),
  })).filter((trip) => trip.options.length);
}
/** Website trips whose photos Sales can show with a trip of their own. */
export async function photoTrips() {
  const { site } = await publicSite();
  return site.trips.filter((trip) => trip.published && trip.images?.length).map((trip) => ({ slug: trip.slug, title: trip.title }));
}

export type PayLink = { token: string; createdAt: string; createdBy: string };
/** The open link of a booking, if it has one. */
export async function currentPayLink(orderId: string): Promise<PayLink | null> {
  if (!validOrderId(orderId)) return null;
  const row = await (await database()).prepare("SELECT token,created_at,created_by FROM website_pay_links WHERE order_id=? AND closed_at='' ORDER BY created_at DESC LIMIT 1").bind(orderId).first<{ token: string; created_at: string; created_by: string }>();
  return row ? { token: row.token, createdAt: row.created_at, createdBy: row.created_by } : null;
}
/** Gives the booking's open link, or makes one. `fresh` closes the open link first, so an old QR code stops working. */
export async function payLink(actor: string, orderId: unknown, fresh = false): Promise<PayLink> {
  if (!validOrderId(orderId)) throw new ContentError("Choose a booking.");
  const order = (await listOrders(1, orderId))[0];
  if (!order) throw new ContentError("This booking was not found.", 404);
  const reason = notPayable(order, dayToday(), await anyDayOrder(order.id));
  if (reason) throw new ContentError(reason, 409);
  if ((await partnerHold(orderId))?.kind === "contract") throw new ContentError("The partner pays for this booking under its contract.", 409);
  const db = await database(), at = new Date().toISOString();
  if (fresh) await db.prepare("UPDATE website_pay_links SET closed_at=? WHERE order_id=? AND closed_at=''").bind(at, orderId).run();
  else { const open = await currentPayLink(orderId); if (open) return open; }
  const token = newToken();
  await db.prepare("INSERT INTO website_pay_links (token,order_id,created_at,created_by) VALUES (?,?,?,?)").bind(token, orderId, at, actor).run();
  return { token, createdAt: at, createdBy: actor };
}

/** The booking behind an open link, for the customer's page. */
export async function orderForLink(token: string): Promise<Order | null> {
  if (!payToken(token)) return null;
  const row = await (await database()).prepare("SELECT order_id FROM website_pay_links WHERE token=? AND closed_at=''").bind(token).first<{ order_id: string }>();
  return row ? (await listOrders(1, row.order_id))[0] || null : null;
}

export type LinkPayResult = { url: string; profile: string } | "pay-paid" | "pay-later" | "pay-missing" | "pay-closed";
/**
 * The customer pressed Pay. As when paying again from My trips, any older payment page is closed at Stripe
 * before a new one opens, so one booking never has two pages that both take money. The device is only noted with
 * its payment page; traveller details and signing in find the booking once that page is paid (orders.ts openForPayer).
 */
export async function payWithLink(token: string, profile: string, newProfile: () => string, origin: string, base: string): Promise<LinkPayResult> {
  const order = await orderForLink(token);
  if (!order) return "pay-missing";
  if (order.payment === "paid" || order.payment === "review") return "pay-paid";
  if (notPayable(order, dayToday(), await anyDayOrder(order.id))) return "pay-closed";
  // A partner's booking keeps the website's 10 minutes; one on a contract is never paid here.
  const partner = await partnerHold(order.id);
  if (partner && (partner.kind === "contract" || partner.expires <= Date.now())) return "pay-closed";
  const keys = await stripeKeys();
  if (!setupOf(keys).ready) return "pay-closed";
  if (order.stripeSession) {
    const state = await closeCheckoutSession(order.stripeSession, await keyForSession(order.stripeSession));
    if (state === "paid") return "pay-paid";
    if (state !== "closed") return "pay-later";
  }
  const seats = await seatsToPay(order);
  if (seats === "closed") return "pay-closed";
  const device = profile || newProfile();
  // Before this rule, pressing Pay opened a booking the team recorded to any device. Nobody has paid it yet, so take those back.
  if (/^Recorded in Planner by /.test(order.staffNote)) await (await database()).prepare("DELETE FROM website_order_profiles WHERE order_id=? AND claimed=0").bind(order.id).run();
  // A link opened on qt.localalike.com returns to the website with the page Stripe just finished, because a device's
  // cookie belongs to one address (welcomePayer below).
  const quoted = origin === QUOTE_ORIGIN, successUrl = quoted ? `${WEBSITE_ORIGIN}${PAID_PATH}?s={CHECKOUT_SESSION_ID}` : `${origin}${base}${TRAVELLERS}?order=${encodeURIComponent(order.id)}`, cancelUrl = quoted ? payAddress(token) : `${origin}${base}${PAY_PATH}${token}`;
  const session = await createCheckoutSession({ ...(partner ? { note: PAY_WINDOW_NOTE } : {}), orderId: order.id, attempt: crypto.randomUUID(), name: order.tripTitle, description: [order.optionLabel, order.travelDate, `Booking ${order.id}`].filter(Boolean).join(" · "), unitAmount: order.amount, quantity: 1, currency: order.currency, email: order.customerEmail || undefined, askPhone: !order.customerPhone, successUrl, cancelUrl }, keys.secretKey);
  if (!(await replaceSession(order.id, order.stripeSession, session.id, seats.limit))) {
    // Something changed meanwhile (a payment arrived, another tap got here first, or the last seat went): the new page must not stay open.
    await closeCheckoutSession(session.id, keys.secretKey);
    return (await seatsGone(order, seats.limit)) ? "pay-closed" : "pay-later";
  }
  await rememberPayer(session.id, order.id, device);
  return { url: session.url, profile: device };
}
/** How long after paying the finished payment page may open the booking on the website. */
const WELCOME_MS = 60 * 60_000;
/**
 * The browser comes back from Stripe to www after paying a link it opened on qt.localalike.com. It carries the id of the
 * payment page, which only the browser that paid was given, so the booking is opened to this device as it was to
 * the one that pressed Pay. Works only for the booking's own page, and for an hour after the payment.
 */
export async function welcomePayer(session: unknown, profile: string): Promise<string | null> {
  if (typeof session !== "string" || !/^cs_(?:test|live)_[A-Za-z0-9]{6,200}$/.test(session) || !profile) return null;
  const db = await database();
  // When Stripe's notice has not arrived yet, the booking opens to this device once it does. Read afterwards, so a
  // notice that arrives at this very moment is not missed.
  const moved = await db.prepare("UPDATE website_pay_devices SET profile=? WHERE session=?").bind(profile, session).run();
  const order = await db.prepare("SELECT id,payment,paid_at FROM website_orders WHERE stripe_session=?").bind(session).first<{ id: string; payment: string; paid_at: string }>();
  if (!order) return null;
  if (order.payment !== "paid" && order.payment !== "review") return moved.meta.changes ? order.id : null;
  if (!(Date.now() - Date.parse(order.paid_at) < WELCOME_MS)) return null;
  await db.prepare("INSERT INTO website_order_profiles(order_id,profile,claimed,created) VALUES(?,?,0,?) ON CONFLICT(order_id,profile) DO UPDATE SET claimed=0").bind(order.id, profile, Date.now()).run();
  return order.id;
}
