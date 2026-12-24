import { backToTrip, buy, choiceFrom, previewPrice, siteOrigin } from "@/lib/website/checkout";
import { allowed } from "@/lib/website/rate";
import { travellerOf } from "@/lib/website/traveller";

export const dynamic = "force-dynamic";
const redirect = (location: string, cookies: string[] = []) => {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
};

/**
 * Public: the price the booking form shows before paying, with a coupon and points. `GET ?trip=&option=&guests=&date=&count=&coupon=&points=`.
 * It only reads; the payment form below works the price out again from stored content.
 */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!(await allowed(request, "promo-quote", 60, 600_000))) return Response.json({ error: "busy" }, { status: 429, headers });
  return Response.json(await previewPrice(choiceFrom(new URL(request.url).searchParams), travellerOf(request)), { headers });
}

/**
 * Public: a visitor submits the payment form on a trip page. The price is computed from stored trip
 * content, never from the form. Without a Google sign-in, when that is switched on, this only leads to
 * Google and back to the trip; a signed-in visitor goes on to pay at Stripe. Names, food and health are asked for after the payment.
 */
export async function POST(request: Request) {
  const sent = request.headers.get("origin");
  if (sent !== siteOrigin(request).origin) return redirect(backToTrip(request, null, "invalid"));
  if (!/^(application\/x-www-form-urlencoded|multipart\/form-data)/i.test(request.headers.get("content-type") || "")) return redirect(backToTrip(request, null, "invalid"));
  const form = await request.formData().catch(() => null);
  if (!form) return redirect(backToTrip(request, null, "invalid"));
  // One visitor cannot use up the bookings everyone may start at once.
  if (!(await allowed(request, "checkout", 8, 600_000))) return redirect(backToTrip(request, choiceFrom(form), "busy"));
  const choice = choiceFrom(form);
  if (!choice.trip || form.get("company")) return redirect(backToTrip(request, choice, "invalid")); // "company" is hidden; people leave it empty
  const { location, cookies } = await buy(request, choice, travellerOf(request));
  return redirect(location, cookies);
}
