import { googleLoginReady, startGoogle } from "./google-login";
import { isSiteHost } from "./hosts";
import { ContentError, quoteBooking } from "./model";
import { attachSession, createOrder, markCheckoutFailed, newOrderId } from "./orders";
import { paymentOffTrips, setupOf, stripeKeys } from "./payment-keys";
import { key, today as dayToday } from "./requests";
import { publicSite } from "./store";
import { StripeError, createCheckoutSession } from "./stripe";
import { linkOrder, travellerAccount, travellerCookie } from "./traveller";
import { TRAVELLERS } from "./traveller-form";

// Buying: sign in with Google, come back to the trip, pay, then answer the questions. The choice waits in a cookie while the
// customer is at Google. It is only a choice: the price always comes from the stored trip.
const BUY_COOKIE = "__Host-la-buy";
const buyCookie = (value: string, age: number) => `${BUY_COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
export const clearBuyCookie = buyCookie("", 0);
export type Choice = { trip: string; option: string; guests: string; date: string; counts: string[]; lang: string };

const pack = (c: Choice) => encodeURIComponent(new URLSearchParams([["trip", c.trip], ["option", c.option], ["guests", c.guests], ["date", c.date], ["lang", c.lang], ...c.counts.map((n) => ["count", n])]).toString());
export function choiceFrom(form: { get(name: string): unknown; getAll(name: string): unknown[] }): Choice {
  const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 160) : ""), slug = text(form.get("trip")), lang = text(form.get("lang"));
  return { trip: /^[a-z0-9][a-z0-9-]{0,139}$/.test(slug) ? slug : "", option: text(form.get("option")), guests: text(form.get("guests")), date: text(form.get("date")), counts: form.getAll("count").slice(0, 20).map(text), lang: /^[a-z]{2}$/.test(lang) ? lang : "" };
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
  for (const [name, value] of [["option", choice.option], ["guests", choice.guests], ["date", choice.date], ...choice.counts.map((n) => ["count", n])]) if (value) url.searchParams.append(name, value);
  return url.href;
}

/** Where to send the visitor next, with the cookies to set: Google, Stripe, or back to the trip. */
export async function buy(request: Request, choice: Choice, profile: string): Promise<{ location: string; cookies: string[] }> {
  const back = (code: string) => ({ location: backToTrip(request, choice, code), cookies: [] });
  try {
    const keys = await stripeKeys();
    if (!setupOf(keys).ready || (await paymentOffTrips()).includes(choice.trip)) return back("unavailable");
    const { site, live } = await publicSite();
    if (!live) return back("unavailable"); // never take payment against fallback content
    const trip = site.trips.find((item) => item.slug === choice.trip);
    if (!trip || (trip.minimum ?? 1) > 1) return back("invalid");
    const today = dayToday(), quote = quoteBooking(trip, Number(choice.option), Number(choice.guests || 1), choice.date, today, choice.counts.map(Number));
    const account = await travellerAccount(profile).catch(() => null);
    if (!account && googleLoginReady()) {
      const start = await startGoogle(new URL(request.url).origin, choice.lang);
      return start ? { location: start.url, cookies: [start.cookie, buyCookie(pack(choice), 600)] } : back("login");
    }
    const { origin, base } = siteOrigin(request), id = newOrderId(today);
    await createOrder(id, trip, quote, { name: account?.name || "", email: account?.email || "", phone: "", note: "" });
    try {
      const session = await createCheckoutSession({ orderId: id, name: trip.title, description: [quote.optionLabel, quote.travelDate, `Booking ${id}`].filter(Boolean).join(" · "), unitAmount: quote.unitAmount, quantity: trip.rates?.length ? 1 : quote.quantity, currency: quote.currency, email: account?.email, askPhone: true, successUrl: `${origin}${TRAVELLERS}?order=${id}`, cancelUrl: `${origin}${base}/trips/p/${choice.trip}?booking=cancelled#book` }, keys.secretKey);
      await attachSession(id, session.id);
      // My trips is a convenience: if it cannot be updated, the visitor still goes on to pay.
      const traveller = profile || key(), linked = await linkOrder(traveller, id).then(() => true, () => false);
      return { location: session.url, cookies: linked ? [travellerCookie(traveller)] : [] };
    } catch (error) {
      await markCheckoutFailed(id).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    if (error instanceof ContentError) return back(error.status === 429 ? "busy" : error.status === 503 ? "unavailable" : error.status === 409 ? "gone" : "details");
    return back(error instanceof StripeError ? "unavailable" : "error");
  }
}
