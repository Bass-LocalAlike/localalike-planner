import {allowedTotal,QuoteRequired} from "./group-price";
import { googleLoginReady, startGoogle } from "./google-login";
import { isSiteHost } from "./hosts";
import { ContentError, NeedsAdult, NeedsChildDetails, childDetails, quoteBooking, tooFarAhead } from "./model";
import { fitsDay, SeatsFull, attachSession, createOrder, markCheckoutFailed, newOrderId, setChildren } from "./orders";
import { paymentOffTrips, setupOf, stripeKeys } from "./payment-keys";
import { key, today as dayToday } from "./requests";
import { publicSite } from "./store";
import { StripeError, createCheckoutSession } from "./stripe";
import { linkOrder, tooManyOpen, travellerAccount, travellerCookie, travellerSub } from "./traveller";
import { priceBooking, travelTypeOf, usesOf } from "../promotions/checkout";
import { OfferUsedUp, PromotionError } from "../promotions/model";
import { holdBooking, releaseBooking } from "../promotions/store";
import {credit} from "../promotions/channels";
import { TRAVELLERS } from "./traveller-form";
import { seatCheck, seatLimit } from "../projects/trip-live-seats";
import { formSource, attributionFromParams, attributionFromReferer, attributionParams, type Attribution } from "../performance/attribution";
import { PAY_WINDOW_NOTE } from "./payment-window";

// Buying: sign in with Google, come back to the trip, pay, then answer the questions. The choice waits in a cookie while the
// customer is at Google. It is only a choice: the price always comes from the stored trip.
const BUY_COOKIE = "__Host-la-buy";
const buyCookie = (value: string, age: number) => `${BUY_COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
export const clearBuyCookie = buyCookie("", 0);
// The campaign of the page the choice was made on rides along, so it is still known after signing in with Google.
export type Choice = { trip: string; option: string; guests: string; date: string; counts: string[]; lang: string; coupon: string; points: string; attribution?: Attribution | null; born?: string[]; ages?: string[] };

const pack = (c: Choice) => encodeURIComponent(new URLSearchParams([["trip", c.trip], ["option", c.option], ["guests", c.guests], ["date", c.date], ["lang", c.lang], ["coupon", c.coupon], ["points", c.points], ...c.counts.map((n) => ["count", n]), ...(c.born || []).map((d) => ["child_born", d]), ...(c.ages || []).map((a) => ["child_age", a]), ...attributionParams(c.attribution)]).toString());
export function choiceFrom(form: { get(name: string): unknown; getAll(name: string): unknown[] }): Choice {
  const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 160) : ""), slug = text(form.get("trip")), lang = text(form.get("lang"));
  return { trip: /^[a-z0-9][a-z0-9-]{0,139}$/.test(slug) ? slug : "", option: text(form.get("option")), guests: text(form.get("guests")), date: text(form.get("date")), counts: form.getAll("count").slice(0, 20).map(text), born: form.getAll("child_born").length ? form.getAll("child_born").slice(0, 20).map(text) : form.getAll("child_year").slice(0, 20).map((year, i) => `${text(year)}-${text(form.getAll("child_month")[i])}-${text(form.getAll("child_day")[i])}`), ages: form.getAll("child_age").slice(0, 20).map(text), lang: /^[a-z]{2}$/.test(lang) ? lang : "", coupon: text(form.get("coupon")).toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24), points: /^(max|\d{1,9})$/.test(text(form.get("points"))) ? text(form.get("points")) : "", attribution: attributionFromParams({ get: (name) => { const value = form.get(name); return typeof value === "string" ? value : null; } }) ?? formSource(form.get("traffic_source")) };
}
/** The choice made before going to Google, or null. */
export function waitingChoice(request: Request): Choice | null {
  const saved = new RegExp(`(?:^|;\\s*)${BUY_COOKIE}=([^;]+)`).exec(request.headers.get("cookie") || "")?.[1];
  if (!saved) return null;
  try { const choice = choiceFrom(new URLSearchParams(decodeURIComponent(saved))); return choice.trip ? choice : null; } catch { return null; }
}

export function siteOrigin(request: Request) {
  const url = new URL(request.url), host = (request.headers.get("host") || url.host).toLowerCase(), hostname = host.split(":")[0];
  return { origin: `${/^(localhost|127\.0\.0\.1)$/.test(hostname) ? "http" : "https"}://${host}`, base: isSiteHost(hostname) ? "" : "/site" };
}
/** Back to the trip with a short message. */
export function backToTrip(request: Request, choice: Pick<Choice, "trip" | "lang"> | null, code: string) {
  const { origin, base } = siteOrigin(request), query = new URLSearchParams({ booking: code, ...(choice?.lang && choice.lang !== "en" ? { lang: choice.lang } : {}) });
  return `${origin}${base}${choice?.trip ? `/trips/p/${choice.trip}` : "/trips"}?${query}#book`;
}

/** Back to the trip after signing in, with the choice still filled in. */
export function backToChoice(request: Request, choice: Choice, code: string) {
  const url = new URL(backToTrip(request, choice, code));
  for (const [name, value] of [["option", choice.option], ["guests", choice.guests], ["date", choice.date], ["coupon", choice.coupon], ["points", choice.points], ...choice.counts.map((n) => ["count", n]), ...attributionParams(choice.attribution)]) if (value) url.searchParams.append(name, value);
  return url.href;
}

/** What the booking form shows before paying: the price with the coupon and points, and the points the customer has. Amounts in satang. */
export async function previewPrice(choice: Choice, profile: string) {
  try {
    const { site } = await publicSite(), trip = site.trips.find((item) => item.slug === choice.trip);
    if (!trip) return { ok: false as const };
    if(trip.group?.dailyCap && !(await fitsDay(trip.slug,choice.date,Number(choice.guests),trip.group.dailyCap)))return {ok:false as const,full:true};
    if(trip.group && (trip.group.method!=="instant" || trip.group.variants[Number(choice.option)]?.staffConfirmation)){
      if(choice.date<=dayToday() || !/^\d{4}-\d{2}-\d{2}$/.test(choice.date) || new Date(choice.date).toISOString().slice(0,10)!==choice.date)return {ok:false as const};
      const {groupQuote}=await import("./programs");
      const q=groupQuote(trip,choice.option,Number(choice.guests),choice.date,dayToday());
      return q?{ok:true as const,total:q.amount,subtotal:q.amount,groupSaving:q.deal?.save||0,hint:q.deal?.hint}:{ok:false as const};
    }
    const today = dayToday(), quote = quoteBooking(trip, Number(choice.option), Number(choice.guests || 1), choice.date, today, choice.counts.map(Number));
    if (tooFarAhead(trip, Number(choice.option), quote.travelDate, today)) return { ok: false as const };
    const sub = await travellerSub(profile).catch(() => "");
    const priced = await priceBooking(sub, [{ kind: "trip", amount: quote.amount, trip: trip.slug, travelType: travelTypeOf(trip) }], { coupon: choice.coupon, points: choice.points }, today);
    if(!allowedTotal(quote.deal,priced.total))return {ok:false as const,restricted:true};
    return { ok: true as const, groupSaving:quote.deal?.save||0,hint:quote.deal?.hint,signedIn: !!sub, subtotal: priced.subtotal, couponDiscount: priced.couponDiscount, pointsDiscount: priced.pointsDiscount, pointsUsed: priced.pointsUsed, total: priced.total, balance: priced.balance, rate: priced.rate, couponProblem: priced.couponProblem, pointsProblem: priced.pointsProblem };
  } catch(e) {
    return { ok: false as const,custom:e instanceof QuoteRequired,day:e instanceof QuoteRequired?e.day:undefined };
  }
}

/** To Google, with the choice waiting in a cookie for the way back. Null when Google cannot be reached. */
export async function signInFirst(request: Request, choice: Choice): Promise<{ location: string; cookies: string[] } | null> {
  const start = await startGoogle(new URL(request.url).origin, choice.lang);
  return start ? { location: start.url, cookies: [start.cookie, buyCookie(pack(choice), 600)] } : null;
}

/** Where to send the visitor next, with the cookies to set: Google, Stripe, or back to the trip. */
export async function buy(request: Request, picked: Choice, profile: string): Promise<{ location: string; cookies: string[] }> {
  // The campaign on the trip page the form was sent from, or the one carried back from Google sign-in.
  const choice: Choice = { ...picked, attribution: attributionFromReferer(request.headers.get("referer"), siteOrigin(request).origin) ?? picked.attribution ?? null };
  const back = (code: string) => ({ location: backToTrip(request, choice, code), cookies: [] });
  try {
    const keys = await stripeKeys();
    if (!setupOf(keys).ready || (await paymentOffTrips()).includes(choice.trip)) return back("unavailable");
    const { site, live } = await publicSite();
    if (!live) return back("unavailable"); // never take payment against fallback content
    let trip = site.trips.find((item) => item.slug === choice.trip);
    if(trip?.group){
      if(!/^\d+$/.test(choice.option)||!choice.guests) return back("invalid");
      // Never charge against a cached price, a withdrawn program or a previous method.
      const {programs,retail}=await import("./programs");
      const current=(await programs()).find(p=>p.slug===choice.trip);
      if(!current)return back("unavailable");
      trip=(await (await import("../promotions/program-store")).applyOffers([retail(current)]))[0];
    }
    if (!trip || (trip.minimum ?? 1) > 1) return back("invalid");
    const today = dayToday(), quote = quoteBooking(trip, Number(choice.option), Number(choice.guests || 1), choice.date, today, choice.counts.map(Number));
    if (tooFarAhead(trip, Number(choice.option), quote.travelDate, today)) return back("details");
    // A join tour with live seats: a full or closed departure is refused before any payment. Otherwise unchanged.
    if ((await seatCheck(trip.slug, quote.travelDate, quote.quantity, today).catch(() => "ok")) !== "ok") return back("gone");
    const account = await travellerAccount(profile).catch(() => null);
    if (!account && googleLoginReady()) return (await signInFirst(request, choice)) ?? back("login");
    // Each child's date of birth and age, asked once the visitor is signed in. They are not put in a web address.
    const children = childDetails(trip, choice.counts.map(Number), choice.born || [], choice.ages || [], quote.travelDate);
    // Unpaid bookings hold seats, so one customer cannot fill a departure with them.
    if (await tooManyOpen(profile, account?.email || "")) return back("busy");
    // A coupon and points come off before payment. The stored amount is what Stripe must collect, so the payment check holds.
    const wantsDeal = !!(choice.coupon || choice.points);
    const sub = wantsDeal ? await travellerSub(profile).catch(() => "") : "";
    const priced = wantsDeal ? await priceBooking(sub, [{ kind: "trip", amount: quote.amount, trip: trip.slug, travelType: travelTypeOf(trip) }], { coupon: choice.coupon, points: choice.points }, today) : null;
    if (priced?.couponProblem) return back("coupon");
    if (priced?.pointsProblem) return back("points");
    const discount = priced ? priced.couponDiscount + priced.pointsDiscount : 0, amount = quote.amount - discount;
    if(!allowedTotal(quote.deal,amount))return back("coupon");
    const { origin, base } = siteOrigin(request), id = newOrderId(today);
    // The insert itself refuses a booking that no longer fits, so two people cannot take the last seat at once.
    const departureLimit = await seatLimit(trip.slug, quote.travelDate).catch(() => null);
    const limit=trip.group?.dailyCap?Math.min(trip.group.dailyCap,departureLimit??Infinity):departureLimit;
    try {
      await createOrder(id, trip, { ...quote, amount }, { name: account?.name || "", email: account?.email || "", phone: "", note: "" }, choice.attribution, limit);
    } catch (error) {
      if (error instanceof SeatsFull) return back("gone");
      throw error;
    }
    await setChildren(id, children);
    try {
      if (priced && discount) await holdBooking(sub, id, usesOf(priced));
      const description = [quote.optionLabel, quote.travelDate, discount ? `Discount ฿${(discount / 100).toLocaleString("en-US")}` : "", `Booking ${id}`].filter(Boolean).join(" · ");
      const session = await createCheckoutSession({ note: PAY_WINDOW_NOTE, orderId: id, name: trip.title, description, unitAmount: discount || trip.group ? amount : quote.unitAmount, quantity: discount || trip.group || trip.rates?.length ? 1 : quote.quantity, currency: quote.currency, email: account?.email, askPhone: true, successUrl: `${origin}${TRAVELLERS}?order=${id}`, cancelUrl: `${origin}${base}/trips/p/${choice.trip}?booking=cancelled#book` }, keys.secretKey);
      await attachSession(id, session.id);
      // A visitor who came through an affiliate link: the booking is credited to that affiliate. Never blocks paying.
      await credit(request,id,trip.slug,amount,sub||await travellerSub(profile).catch(()=>""),account?.email||"").catch(()=>console.error("Channel credit failed",id));
      // My trips is a convenience: if it cannot be updated, the visitor still goes on to pay.
      const traveller = profile || key(), linked = await linkOrder(traveller, id).then(() => true, () => false);
      return { location: session.url, cookies: linked ? [travellerCookie(traveller)] : [] };
    } catch (error) {
      await markCheckoutFailed(id).catch(() => undefined);
      await releaseBooking(id).catch(() => undefined);
      if (error instanceof PromotionError) return back(error instanceof OfferUsedUp && !error.points ? "coupon" : "points");
      throw error;
    }
  } catch (error) {
    if (error instanceof NeedsAdult) return { location: backToChoice(request, choice, "adult"), cookies: [] };
    if (error instanceof NeedsChildDetails) return { location: backToChoice(request, choice, "children"), cookies: [] };
    if (error instanceof ContentError) return back(error.status === 429 ? "busy" : error.status === 503 ? "unavailable" : error.status === 409 ? "gone" : "details");
    return back(error instanceof StripeError ? "unavailable" : "error");
  }
}
