import { ContentError, quoteBooking } from "@/lib/website/model";
import { isSiteHost } from "@/lib/website/hosts";
import { attachSession, createOrder, markCheckoutFailed, newOrderId, validateCustomer } from "@/lib/website/orders";
import { StripeError, createCheckoutSession } from "@/lib/website/stripe";
import { setupOf, stripeKeys } from "@/lib/website/payment-keys";
import { publicSite } from "@/lib/website/store";
import { linkOrder, travellerCookie, travellerOf } from "@/lib/website/traveller";
import { key } from "@/lib/website/requests";
import { withExtras } from "@/lib/website/extras";
import { TRAVELLERS } from "@/lib/website/traveller-form";

export const dynamic = "force-dynamic";
const redirect = (location: string, cookie = "") => new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store", ...(cookie ? { "Set-Cookie": cookie } : {}) } });

/**
 * Public: a visitor submits the booking form on a trip page. The price is computed here from
 * stored trip content, a pending order is saved, and the visitor is sent to Stripe Checkout.
 * No sign-in; nothing from the form is trusted for the amount.
 */
export async function POST(request: Request) {
  const url = new URL(request.url), host = (request.headers.get("host") || url.host).toLowerCase(), hostname = host.split(":")[0];
  const origin = `${/^(localhost|127\.0\.0\.1)$/.test(hostname) ? "http" : "https"}://${host}`, base = isSiteHost(hostname) ? "" : "/site";
  let slug = "";
  const back = (code: string) => redirect(`${origin}${base}${slug ? `/trips/p/${slug}` : "/trips"}?booking=${code}#book`);
  try {
    const sent = request.headers.get("origin");
    if (sent && sent !== origin) return back("invalid");
    if (!/^(application\/x-www-form-urlencoded|multipart\/form-data)/i.test(request.headers.get("content-type") || "")) return back("invalid");
    const form = await request.formData(), value = (name: string) => { const entry = form.get(name); return typeof entry === "string" ? entry : ""; };
    slug = /^[a-z0-9][a-z0-9-]{0,139}$/.test(value("trip")) ? value("trip") : "";
    if (value("company")) return back("invalid"); // hidden field that people leave empty
    if (!slug) return back("invalid");
    const keys = await stripeKeys();
    if (!setupOf(keys).ready) return back("unavailable");
    const { site, live } = await publicSite();
    if (!live) return back("unavailable"); // never take payment against fallback content
    const trip = site.trips.find((item) => item.slug === slug);
    if (!trip || (trip.minimum??1)>1) return back("invalid");
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const quote = quoteBooking(trip, Number(value("option")), Number(value("guests") || 1), value("date"), today, form.getAll("count").map(Number));
    const customer = validateCustomer({ name: value("name"), email: value("email"), phone: value("phone"), note: value("note") });
    customer.note = withExtras(form, customer.note);
    const id = newOrderId(today);
    await createOrder(id, trip, quote, customer);
    try {
      const session = await createCheckoutSession({ orderId: id, name: trip.title, description: [quote.optionLabel, quote.travelDate, `Booking ${id}`].filter(Boolean).join(" · "), unitAmount: quote.unitAmount, quantity: trip.rates?.length ? 1 : quote.quantity, currency: quote.currency, email: customer.email, successUrl: `${origin}${TRAVELLERS}?order=${id}`, cancelUrl: `${origin}${base}/trips/p/${slug}?booking=cancelled#book` }, keys.secretKey);
      await attachSession(id, session.id);
      // My trips is a convenience: if it cannot be updated, the visitor still goes on to pay.
      const traveller = travellerOf(request) || key();
      const linked = await linkOrder(traveller, id).then(() => true, () => false);
      return redirect(session.url, linked ? travellerCookie(traveller) : "");
    } catch (error) {
      await markCheckoutFailed(id).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    if (error instanceof ContentError) return back(error.status === 429 ? "busy" : error.status === 503 ? "unavailable" : error.status === 409 ? "gone" : "details");
    return back(error instanceof StripeError ? "unavailable" : "error");
  }
}
