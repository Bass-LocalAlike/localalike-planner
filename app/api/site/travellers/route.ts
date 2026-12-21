import { isSiteHost } from "@/lib/website/hosts";
import { extrasNote } from "@/lib/website/extras";
import { resolveLanguage } from "@/lib/website/language";
import { ContentError } from "@/lib/website/model";
import { privateHeaders, today } from "@/lib/website/requests";
import { publicSite } from "@/lib/website/store";
import { travellerOf } from "@/lib/website/traveller";
import { TRAVELLERS, renderTravellerForm, type TravellerNotice } from "@/lib/website/traveller-form";
import { deleteTravellers, readTravellers, saveTravellers, travellerOrder, travellersOpen, typedTravellers, validateTravellers, type TravellerForm, type TravellerOrder } from "@/lib/website/travellers";

export const dynamic = "force-dynamic";
const go = (location: string) => new Response(null, { status: 303, headers: { ...privateHeaders, Location: location } });
const baseOf = (request: Request) => (isSiteHost((request.headers.get("host") || "").split(":")[0].toLowerCase()) ? "" : "/site");
const cookie = (request: Request, name: string) => new RegExp(`(?:^|;\\s*)${name}=([a-z]+)`).exec(request.headers.get("cookie") || "")?.[1];

async function show(request: Request, order: TravellerOrder, lang: string | null, notice: TravellerNotice, typed?: TravellerForm) {
  const [{ site }, saved] = await Promise.all([publicSite(), readTravellers(order.id)]), url = new URL(request.url);
  const code = resolveLanguage(lang, cookie(request, "la_site_lang"), request.headers.get("accept-language"), site.settings);
  const html = renderTravellerForm(
    { site, base: baseOf(request), today: today(), indexable: false, origin: url.origin, lang: code, thai: code === "th", queryBase: new URLSearchParams({ order: order.id }).toString() },
    // A booking added with its number and email can be filled in, but what was sent before is not shown there.
    order, { form: typed || (order.claimed ? null : saved), stored: !!saved, notice, locked: !!order.claimed && !!saved },
  );
  return new Response(html, { status: notice === "invalid" ? 400 : 200, headers: { ...privateHeaders, "Content-Type": "text/html;charset=utf-8" } });
}

/** Stripe returns here after payment; My trips links here until the day before the trip. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams, id = query.get("order") || "", thanks = `${baseOf(request)}/booking/success${/^LA-\d{6}-[0-9A-F]{8}$/.test(id) ? "?order=" + id : ""}`;
  try {
    const order = await travellerOrder(travellerOf(request), id), notice = query.get("notice");
    // Without this device's cookie, or once the form is closed, the plain thank-you page still answers.
    if (!order || !travellersOpen(order)) return go(thanks);
    return await show(request, order, query.get("lang"), notice === "saved" || notice === "deleted" ? notice : "");
  } catch { return go(thanks); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response("Open this form on Local Alike.", { status: 403, headers: privateHeaders });
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded") || Number(request.headers.get("content-length")) > 200_000) return new Response("Invalid form", { status: 400, headers: privateHeaders });
  try {
    const form = await request.formData(), id = String(form.get("order") || ""), lang = /^[a-z]{2}$/.exec(String(form.get("lang") || ""))?.[0] || "";
    const order = await travellerOrder(travellerOf(request), id);
    if (!order || !travellersOpen(order)) return go("/api/site/requests");
    const back = (notice: string) => go(`${TRAVELLERS}?${new URLSearchParams({ order: order.id, notice, ...(lang && lang !== "en" ? { lang } : {}) })}`);
    // A booking added by its number and email can be filled in once. What is there is never shown, replaced or deleted from it.
    if (order.claimed && (await readTravellers(order.id))) return await show(request, order, lang, "");
    if (form.get("action") === "delete") { await deleteTravellers(order.id); return back("deleted"); }
    let data: TravellerForm;
    try { data = validateTravellers(form); } catch (error) {
      if (error instanceof ContentError) return await show(request, order, lang, "invalid", typedTravellers(form));
      throw error;
    }
    await saveTravellers(order.id, data, extrasNote(form));
    return back("saved");
  } catch { return new Response("Traveller details could not be saved. Go back and try again.", { status: 503, headers: privateHeaders }); }
}