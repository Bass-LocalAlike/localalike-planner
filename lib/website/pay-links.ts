import {allowedTotal} from "./group-price";
// Bookings the team records by hand, and the payment link the team gives the customer for one of them.
//
// The customer pays first and signs in afterwards: the link opens our own page with the booking and a Pay
// button. Pressing it opens Stripe for the stored amount. Only once Stripe reports that payment is the booking tied
// to the phone that made it (as a website booking is): a link may be forwarded, and pressing Pay proves nothing.
// After paying they land on traveller details, where they are asked to sign in with Google so the trip
// moves into their account. A link stays the same until the booking is paid, so a QR code shown once keeps working;
// the team can replace it, which closes the old one. A booking with a link is the team's to follow up, so it is not
// cancelled after ten minutes as other website bookings are (unpaid-rule.ts): `handled_by` says so.
import { ContentError, bookableOptions, quoteBooking } from "./model";
import { createOrder, listOrders, newOrderId, rememberPayer, replaceSession, validOrderId, validateCustomer, type Order } from "./orders";
import { keyForSession, setupOf, stripeKeys } from "./payment-keys";
import { today as dayToday } from "./requests";
import { seatsGone, seatsToPay } from "./pay-seats";
import { publicSite } from "./store";
import { closeCheckoutSession, createCheckoutSession } from "./stripe";
import { travellerDatabase } from "./traveller";
import { TRAVELLERS } from "./traveller-form";

export const PAY_PATH = "/pay/";
export const payToken = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9_-]{32}$/.test(value) ? value : "";
const newToken = () => { const bytes = crypto.getRandomValues(new Uint8Array(24)); return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_"); };

let ready: Promise<void> | null = null;
async function database() {
  const db = await travellerDatabase();
  ready ||= db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS website_pay_links (token TEXT PRIMARY KEY,order_id TEXT NOT NULL,created_at TEXT NOT NULL,created_by TEXT NOT NULL,closed_at TEXT NOT NULL DEFAULT '')"),
    db.prepare("CREATE INDEX IF NOT EXISTS web_pay_links_order ON website_pay_links(order_id,closed_at)"),
    // Links made before that rule.
    db.prepare("UPDATE website_orders SET handled_by=coalesce((SELECT created_by FROM website_pay_links l WHERE l.order_id=website_orders.id AND l.closed_at='' ORDER BY created_at DESC LIMIT 1),'') WHERE handled_by='' AND payment IN ('pending','failed','expired') AND id IN (SELECT order_id FROM website_pay_links WHERE closed_at='')"),
  ]).then(() => undefined).catch((error) => { ready = null; throw error; });
  await ready;
  return db;
}

export const payLinkTable = async () => void (await database());

/** Why a booking cannot take a payment now, or "" when it can. The same rules as paying again from My trips. */
export function notPayable(order: Pick<Order, "payment" | "handling" | "travelDate" | "amount">, today: string) {
  if (order.payment === "paid" || order.payment === "review") return "This booking is already paid.";
  if (order.handling === "cancelled") return "This booking was cancelled.";
  if (!order.travelDate || order.travelDate < today) return "The travel date has passed.";
  if (!(order.amount > 0)) return "This booking has no amount to pay.";
  if (!["pending", "failed", "expired"].includes(order.payment)) return "This booking cannot take a payment.";
  return "";
}

export type RecordInput = { trip?: unknown; option?: unknown; date?: unknown; guests?: unknown; counts?: unknown; name?: unknown; email?: unknown; phone?: unknown; note?: unknown; total?: unknown; reason?: unknown };
/**
 * A booking taken by the team, for a trip on the website. The price comes from the trip unless a total is
 * given; a total needs a reason, which is kept on the booking with who set it.
 */
export async function recordOrder(actor: string, input: RecordInput): Promise<Order> {
  const { site } = await publicSite(), today = dayToday();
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
  const quote = quoteBooking(trip, option, guests, typeof input.date === "string" ? input.date : "", today, counts);
  const customer = validateCustomer({ name: input.name, email: input.email, phone: input.phone, note: input.note });
  let amount = quote.amount, staffNote = "";
  if (input.total !== undefined && input.total !== null && input.total !== "") {
    const baht = Number(input.total), reason = typeof input.reason === "string" ? input.reason.replace(/\s+/g, " ").trim().slice(0, 300) : "";
    if (!(Number.isFinite(baht) && baht >= 1 && baht <= 5_000_000) || Math.round(baht * 100) !== baht * 100) throw new ContentError("Enter the total in baht, for example 4500.");
    if (!reason) throw new ContentError("Say why the total differs from the trip price.");
    amount = Math.round(baht * 100);
    if (!allowedTotal(quote.deal,amount)) throw new ContentError("This total is below the group pricing limit.");
    if (amount !== quote.amount) staffNote = `Total set by ${actor}: ${reason}`;
  }
  const id = newOrderId(today);
  await createOrder(id, trip, { ...quote, amount, unitAmount: amount === quote.amount ? quote.unitAmount : amount, quantity: amount === quote.amount ? quote.quantity : guests }, customer,null,trip.group?.dailyCap??null,true);
  await (await database()).prepare("UPDATE website_orders SET staff_note=?,handled_by=?,updated_at=? WHERE id=?").bind(staffNote ? `Recorded in Planner by ${actor}. ${staffNote}` : `Recorded in Planner by ${actor}.`, actor, new Date().toISOString(), id).run();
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
  const reason = notPayable(order, dayToday());
  if (reason) throw new ContentError(reason, 409);
  const db = await database(), at = new Date().toISOString();
  await db.prepare("UPDATE website_orders SET handled_by=? WHERE id=? AND handled_by='' AND handling<>'cancelled'").bind(actor, orderId).run();
  // It may have been cancelled for not being paid a moment ago.
  if ((await listOrders(1, orderId))[0]?.handling === "cancelled") throw new ContentError("This booking was cancelled.", 409);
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
  if (notPayable(order, dayToday())) return "pay-closed";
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
  const session = await createCheckoutSession({ orderId: order.id, attempt: crypto.randomUUID(), name: order.tripTitle, description: [order.optionLabel, order.travelDate, `Booking ${order.id}`].filter(Boolean).join(" · "), unitAmount: order.amount, quantity: 1, currency: order.currency, email: order.customerEmail || undefined, askPhone: !order.customerPhone, successUrl: `${origin}${base}${TRAVELLERS}?order=${encodeURIComponent(order.id)}`, cancelUrl: `${origin}${base}${PAY_PATH}${token}` }, keys.secretKey);
  if (!(await replaceSession(order.id, order.stripeSession, session.id, seats.limit))) {
    // Something changed meanwhile (a payment arrived, another tap got here first, or the last seat went): the new page must not stay open.
    await closeCheckoutSession(session.id, keys.secretKey);
    return (await seatsGone(order, seats.limit)) ? "pay-closed" : "pay-later";
  }
  await rememberPayer(session.id, order.id, device);
  return { url: session.url, profile: device };
}
