import { env } from "cloudflare:workers";
import { departuresForTrip } from "../projects/trip-links-store";
import { bookable, liveSeatsOn } from "../projects/trip-live-seats";
import { agreement, quote as agreedQuote, type Terms } from "../promotions/agreements";
import { rules } from "../promotions/channels";
import { applyOffers } from "../promotions/program-store";
import { QuoteRequired, runsOn } from "../website/group-price";
import { bookableOptions, ContentError, MAX_GUESTS, quoteBooking, type Quote, type Trip } from "../website/model";
import { orderTable } from "../website/orders";
import { paymentOffTrips } from "../website/payment-keys";
import { programs, retail } from "../website/programs";
import { today as dayToday } from "../website/requests";
import { publicSite } from "../website/store";
import { addDays, CONTACT_NEEDED, dayStart, idOf, optionName, PartnerError, pricing, seatStatus, unitType, utc, type Pricing, type Unit } from "./model";
import { cutoffDays, tripsOn, type Account } from "./store";

// What a partner can sell: the same trips, prices and seats as the website, never a copy of them.

type Program = Awaited<ReturnType<typeof programs>>[number];
/** `days`: the dates a dated option leaves on, with its place in the trip. `index`: an option open on any date. */
export type OfferOption = { id: string; label: string; days?: Map<string, number>; index?: number; min: number; max: number };
export type Offer = { trip: Trip; program?: Program; options: OfferOption[]; units: Unit[]; terms?: Terms };

function unique<T extends { id: string }>(items: T[]): T[] {
  const seen = new Map<string, number>();
  return items.map((item) => { const n = (seen.get(item.id) || 0) + 1; seen.set(item.id, n); return n > 1 ? { ...item, id: `${item.id}_${n}` } : item; });
}
function optionsOf(trip: Trip, today: string): OfferOption[] {
  if (trip.group) return unique(trip.group.variants.flatMap((variant, index) => {
    const bands = variant.bands.flatMap((band, i) => { const [from, to = from] = band.split("-").map(Number); return variant.prices[i] > 0 ? [[from, to]] : []; });
    return bands.length ? [{ id: idOf("opt", variant.label), label: variant.label, index, min: Math.min(...bands.map((b) => b[0])), max: Math.max(...bands.map((b) => b[1])) }] : [];
  }));
  const max = trip.perPerson || trip.rates?.length ? MAX_GUESTS : 1, dated: OfferOption[] = [], open: OfferOption[] = [];
  for (const option of bookableOptions(trip, today)) {
    if (!option.date) { open.push({ id: idOf("opt", option.label), label: option.label, index: option.index, min: 1, max }); continue; }
    // One option may leave on many dates. Two of the same name on the same date stay two options.
    const label = optionName(option.label) || "Standard", place = dated.find((o) => o.label === label && !o.days!.has(option.date));
    if (place) place.days!.set(option.date, option.index);
    else dated.push({ id: idOf("opt", label), label, days: new Map([[option.date, option.index]]), min: 1, max });
  }
  return unique([...open, ...dated]);
}
function unitsOf(trip: Trip): Unit[] {
  if (trip.rates?.length) return unique(trip.rates.map((rate) => ({ id: idOf("unit", rate.label), label: rate.label, type: unitType(rate.label) })));
  return trip.perPerson ? [{ id: "unit_traveller", label: "Traveller", type: "ADULT" }] : [{ id: "unit_booking", label: "Whole booking", type: "OTHER" }];
}

/** The trips this partner may sell now. The website must sell them online, the team must have switched them on, and any rule about who may sell them must name this partner. */
export async function offersFor(account: Account, only?: string): Promise<Offer[]> {
  const { site, live } = await publicSite();
  if (!live) throw new PartnerError("INTERNAL_SERVER_ERROR", "Trips cannot be read right now. Try again.", 503);
  const today = dayToday(), db = env.DB!;
  const [on, off, limits, groups] = await Promise.all([tripsOn(), paymentOffTrips(), rules(), programs().catch((error) => { if (/no such table/i.test(String(error))) return [] as Program[]; throw error; })]);
  const links = new Map((await db.prepare("SELECT trip_slug,program_slug FROM program_trip_links").all<{ trip_slug: string; program_slug: string }>()).results.map((row) => [row.trip_slug, row.program_slug]));
  const seller = account.kind === "contract" ? account.org : account.email;
  const mayRead = (slug: string) => [slug, links.get(slug)].every((key) => !key || !limits.has(key) || limits.get(key)!.includes(seller));
  // Group programs are read again rather than taken from the page cache, as checkout does.
  const fresh = await applyOffers(groups.filter((p) => on.has(p.slug)).map(retail));
  const terms = account.kind === "contract" ? await agreement(account.org) : undefined;
  return [...site.trips.filter((trip) => !trip.group), ...fresh]
    .filter((trip) => (!only || trip.slug === only) && on.has(trip.slug) && trip.booking === "online" && trip.published && (trip.minimum ?? 1) <= 1 && !off.includes(trip.slug) && mayRead(trip.slug))
    .map((trip) => ({ trip, program: trip.group ? groups.find((p) => p.slug === trip.slug) : undefined, options: optionsOf(trip, today), units: unitsOf(trip), terms }))
    .filter((offer) => offer.options.length > 0);
}
export async function offerFor(account: Account, slug: unknown): Promise<Offer> {
  const offer = typeof slug === "string" ? (await offersFor(account, slug))[0] : undefined;
  if (!offer) throw new PartnerError("INVALID_PRODUCT_ID", "This product does not exist or is not on sale to you.", 400, { productId: String(slug ?? "").slice(0, 200) });
  return offer;
}
export function optionIn(offer: Offer, id: unknown): OfferOption {
  const option = offer.options.find((item) => item.id === id);
  if (!option) throw new PartnerError("INVALID_OPTION_ID", "This option does not exist for the product.", 400, { optionId: String(id ?? "").slice(0, 200) });
  return option;
}

/** How many of each unit, in the offer's own order. */
export type Counts = Map<string, number>;
export const total = (counts: Counts) => [...counts.values()].reduce((sum, n) => sum + n, 0);
export type Priced = { quote: Quote; pricing: Pricing; unitPricing: Array<Pricing & { unitId: string }>; amount: number; unitAmount: number };
/**
 * The price of these units on this day, worked out by the website's own rules. A contract partner's net price comes
 * from its agreement; trips outside the rate sheets have no agreed price, so there its net is the public price.
 * `amount` is what the booking is stored with: what the traveller pays, or what the partner will owe.
 */
export function priceOf(offer: Offer, option: OfferOption, day: string, counts: Counts): Priced {
  const { trip, program, terms, units } = offer, index = option.days ? option.days.get(day) : option.index, wanted = total(counts);
  const refuse = (message: string) => new PartnerError("UNPROCESSABLE_ENTITY", message);
  if (index === undefined) throw new PartnerError("INVALID_AVAILABILITY_ID", "This option does not leave on that day.", 400, { availabilityId: day });
  if (wanted < option.min || wanted > option.max) throw refuse(`Book ${option.min} to ${option.max} units of this option.`);
  let quote: Quote;
  try { quote = quoteBooking(trip, index, wanted, day, dayToday(), trip.rates?.length ? units.map((unit) => counts.get(unit.id) || 0) : []); }
  catch (error) {
    if (error instanceof QuoteRequired) throw refuse("This group size needs a quotation. Contact Local Alike.");
    if (error instanceof ContentError) throw refuse(error.message);
    throw error;
  }
  const original = quote.deal?.base ?? quote.amount;
  let price = pricing(original, quote.amount, terms ? quote.amount : null), unitAmount = quote.unitAmount;
  if (terms && program) {
    const agreed = agreedQuote(terms, program, index, wanted, day, trip.pricing);
    if (!agreed) throw refuse("There is no agreed price for this group size. Contact Local Alike.");
    price = pricing(original, agreed.client, agreed.net * wanted);
    unitAmount = agreed.net;
  }
  const share = (value: number) => Math.round(value / wanted);
  const unitPricing = trip.rates?.length
    ? units.map((unit, i) => { const each = Math.round(trip.rates![i].price * 100); return { unitId: unit.id, ...pricing(each, each, terms ? each : null) }; })
    : units.map((unit) => ({ unitId: unit.id, ...pricing(share(price.original), share(price.retail), price.net === null ? null : share(price.net)) }));
  return { quote, pricing: price, unitPricing, amount: price.net ?? price.retail, unitAmount };
}

export type Day = { day: string; closed: boolean; left: number | null; capacity: number | null; cutoff: number };
/** The option's days in a range, with the seats left counted from every booking, wherever it was made. */
export async function daysOf(offer: Offer, option: OfferOption, from: string, to: string): Promise<Day[]> {
  const { trip } = offer, today = dayToday(), db = env.DB!, cap = trip.group?.dailyCap || null, lead = Math.max(1, trip.group?.leadDays || 1);
  const departures = new Map((await liveSeatsOn(trip.slug)) ? (await departuresForTrip(trip.slug)).map((d) => [d.date, d] as const) : []);
  const used = new Map<string, number>();
  if (cap) {
    await orderTable();
    for (const row of (await db.prepare("SELECT day,sum(max(0,n)) AS n FROM (SELECT travel_date AS day,quantity AS n FROM website_orders WHERE trip_slug=?1 AND travel_date BETWEEN ?2 AND ?3 AND handling<>'cancelled' AND payment IN ('paid','review','pending','contract') AND NOT EXISTS(SELECT 1 FROM staff_sale_trips k WHERE k.order_id=website_orders.id AND k.trip_slug=website_orders.trip_slug AND k.holds=0) UNION ALL SELECT i.travel_date,i.guests FROM staff_sale_trips i JOIN website_orders w ON w.id=i.order_id WHERE i.trip_slug=?1 AND i.trip_slug<>'private' AND i.holds=1 AND i.travel_date BETWEEN ?2 AND ?3 AND w.trip_slug='private' AND w.handling<>'cancelled' AND w.payment IN ('paid','review','pending','contract')) GROUP BY day").bind(trip.slug, from, to).all<{ day: string; n: number }>()).results) used.set(row.day, Number(row.n));
  }
  const wanted: string[] = [];
  if (option.days) wanted.push(...[...option.days.keys()].filter((day) => day >= today && day >= from && day <= to).sort());
  else for (let day = from > today ? from : addDays(today, 1); day <= to; day = addDays(day, 1)) if (!trip.group || (day >= trip.group.start && day <= trip.group.end && runsOn(trip, day, today))) wanted.push(day);
  return wanted.map((day) => {
    const departure = departures.get(day), closed = !!departure && !bookable(departure, today);
    const lefts = [departure ? departure.left : null, cap ? Math.max(0, cap - (used.get(day) || 0)) : null].filter((n): n is number => n !== null);
    const caps = [departure ? departure.seatsMax : null, cap].filter((n): n is number => n !== null);
    const ends = [dayStart(option.days && !departure ? addDays(day, 1) : addDays(day, 1 - lead)), ...(departure ? [dayStart(addDays(departure.deadline, 1))] : [])];
    return { day, closed, left: lefts.length ? Math.min(...lefts) : null, capacity: caps.length ? Math.min(...caps) : null, cutoff: Math.min(...ends) };
  });
}

/* ---------- the shapes partners read ---------- */
export const allDay = (day: string) => ({ localDateTimeStart: `${day}T00:00:00+07:00`, localDateTimeEnd: `${addDays(day, 1)}T00:00:00+07:00`, allDay: true });
/** The lowest price of one unit, for a group no larger than the option asks for. Null when only a quotation can say. */
function from(offer: Offer, option: OfferOption, day: string) {
  try { return priceOf(offer, option, day, new Map([[offer.units[0].id, option.min]])).unitPricing; } catch (error) { if (error instanceof PartnerError) return null; throw error; }
}
export async function productJson(offer: Offer, withPricing: boolean) {
  const { trip, units } = offer, today = dayToday(), days = await cutoffDays();
  return {
    id: trip.slug, internalName: trip.title, title: trip.title, reference: trip.slug, locale: "en", timeZone: "Asia/Bangkok",
    allowFreesale: false, instantConfirmation: !!offer.terms, instantDelivery: false, availabilityRequired: true, availabilityType: "OPENING_HOURS",
    deliveryFormats: [], deliveryMethods: [], redemptionMethod: "MANIFEST",
    options: offer.options.map((option, i) => {
      const day = option.days ? [...option.days.keys()].sort()[0] : trip.group && trip.group.start > addDays(today, 1) ? trip.group.start : addDays(today, 1);
      // The first day may be one the trip does not run on; prices do not change with the weekday, so look a week ahead.
      const prices = withPricing ? (option.days ? [day] : Array.from({ length: 45 }, (_, n) => addDays(day, n))).reduce<ReturnType<typeof from>>((found, d) => found || from(offer, option, d), null) : null;
      return {
        id: option.id, default: i === 0, internalName: option.label, reference: option.label, availabilityLocalStartTimes: ["00:00"],
        cancellationCutoff: `${days} day${days === 1 ? "" : "s"}`, cancellationCutoffAmount: days, cancellationCutoffUnit: "day",
        requiredContactFields: CONTACT_NEEDED, restrictions: { minUnits: option.min, maxUnits: option.max },
        units: units.map((unit) => ({
          id: unit.id, internalName: unit.label, reference: unit.label, type: unit.type, requiredContactFields: [],
          restrictions: { minAge: 0, maxAge: 100, idRequired: false, minQuantity: null, maxQuantity: option.max, paxCount: 1, accompaniedBy: [] },
          ...(withPricing ? { pricingFrom: (prices || []).filter((p) => p.unitId === unit.id).map((p) => pricing(p.original, p.retail, p.net)) } : {}),
        })),
      };
    }),
    ...(withPricing ? { defaultCurrency: "THB", availableCurrencies: ["THB"], pricingPer: "UNIT" } : {}),
  };
}
export function calendarJson(offer: Offer, option: OfferOption, day: Day, counts: Counts | null, withPricing: boolean) {
  const seats = seatStatus(day, counts ? total(counts) : 0);
  return { localDate: day.day, ...seats, vacancies: day.closed ? 0 : day.left, capacity: day.capacity, openingHours: [], ...(withPricing ? priceFields(offer, option, day.day, counts, "From") : {}) };
}
export function availabilityJson(offer: Offer, option: OfferOption, day: Day, counts: Counts | null, withPricing: boolean) {
  const seats = seatStatus(day, counts ? total(counts) : 0);
  return {
    id: day.day, ...allDay(day.day), utcCutoffAt: utc(day.cutoff), ...seats, vacancies: day.closed ? 0 : day.left, capacity: day.capacity,
    maxUnits: day.left === null ? option.max : Math.min(option.max, day.left), openingHours: [], ...(withPricing ? priceFields(offer, option, day.day, counts, "") : {}),
  };
}
/** With units: their exact price. Without: the price of one unit in the smallest group. */
function priceFields(offer: Offer, option: OfferOption, day: string, counts: Counts | null, suffix: "" | "From") {
  if (!counts) return { ["unitPricing" + suffix]: from(offer, option, day) || [] };
  try { const priced = priceOf(offer, option, day, counts); return { ["unitPricing" + suffix]: priced.unitPricing, ["pricing" + suffix]: priced.pricing }; }
  catch (error) { if (error instanceof PartnerError) return { ["unitPricing" + suffix]: [], ["pricing" + suffix]: null }; throw error; }
}

/** For the back office: every trip that could be offered to partners, and what stops one that is not bookable. */
export async function officeTrips(): Promise<{ slug: string; title: string; on: boolean; problem: string }[]> {
  const { site } = await publicSite(), today = dayToday();
  const [on, off, groups] = await Promise.all([tripsOn(), paymentOffTrips(), programs().catch(() => [] as Program[])]);
  const problem = (trip: Trip) => trip.booking !== "online" ? "Enquiry only" : off.includes(trip.slug) ? "Online payment is off" : (trip.minimum ?? 1) > 1 ? `Needs ${trip.minimum} travellers` : !optionsOf(trip, today).length ? "No open date or price" : "";
  return [...site.trips.filter((trip) => !trip.group), ...groups.map(retail)].filter((trip) => trip.published || on.has(trip.slug))
    .map((trip) => ({ slug: trip.slug, title: trip.title, on: on.has(trip.slug), problem: trip.published ? problem(trip) : "Not published" }))
    .sort((a, b) => a.title.localeCompare(b.title));
}