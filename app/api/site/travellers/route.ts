import { htmlPolicy } from "@/lib/website/csp";
import { errorPage } from "@/lib/website/error-page";
import { isSiteHost } from "@/lib/website/hosts";
import { extrasNote } from "@/lib/website/extras";
import { resolveLanguage } from "@/lib/website/language";
import { ContentError } from "@/lib/website/model";
import { privateHeaders, sheet, today } from "@/lib/website/requests";
import { publicSite } from "@/lib/website/store";
import { AnswerError, typedAnswers } from "@/lib/website/trip-questions";
import { questionsFor } from "@/lib/website/trip-questions-store";
import { travellerAccount, travellerOf } from "@/lib/website/traveller";
import { googleLoginReady } from "@/lib/website/google-login";
import { TRAVELLERS, renderJoinClosed, renderTravellerForm, renderTravellerJoin, type GroupLinks, type JoinNotice, type TravellerNotice } from "@/lib/website/traveller-form";
import { MAX_TRAVELLERS, createTravellerLink, deleteTravellers, linkOrder, linkToken, linkedNames, ownerView, readTravellers, revokeTravellerLink, saveLinkedPerson, saveTravellers, travellerLinks, travellerOrder, travellersOpen, typedTravellers, validatePerson, validateTravellers, withLinked, type Person, type TravellerForm, type TravellerOrder } from "@/lib/website/travellers";

export const dynamic = "force-dynamic";
const go = (location: string) => new Response(null, { status: 303, headers: { ...privateHeaders, Location: location } });
const baseOf = (request: Request) => (isSiteHost((request.headers.get("host") || "").split(":")[0].toLowerCase()) ? "" : "/site");
const cookie = (request: Request, name: string) => new RegExp(`(?:^|;\\s*)${name}=([a-z]+)`).exec(request.headers.get("cookie") || "")?.[1];

// Never no-referrer here: browsers then post forms with Origin: null and the origin check refuses them. Cross-site links get the origin only.
const html = (body: string, status = 200) => new Response(body, { status, headers: { ...privateHeaders, "Content-Type": "text/html;charset=utf-8", "Content-Security-Policy": htmlPolicy(body) } });
const broken = (request: Request) => html(errorPage(new URL(request.url).searchParams.get("lang") || cookie(request, "la_site_lang") || "", baseOf(request) || "/"), 503);
async function context(request: Request, lang: string | null, queryBase: string) {
  const { site } = await publicSite(), url = new URL(request.url);
  const code = resolveLanguage(lang, cookie(request, "la_site_lang"), request.headers.get("accept-language"), site.settings);
  return { site, base: baseOf(request), today: today(), indexable: false, origin: url.origin, lang: code, thai: code === "th", queryBase };
}
async function show(request: Request, order: TravellerOrder, lang: string | null, notice: TravellerNotice, typed?: TravellerForm, fresh?: string) {
  const [ask, ctx, saved, account] = await Promise.all([questionsFor(order.slug), context(request, lang, new URLSearchParams({ order: order.id }).toString()), readTravellers(order.id), googleLoginReady() ? travellerAccount(travellerOf(request)).catch(() => undefined) : undefined]);
  // Group links belong to the one who made the booking; a booking added with its number and email gets none.
  const group: GroupLinks | undefined = order.claimed ? undefined : { list: await travellerLinks(order.id), names: linkedNames(saved), fresh: fresh && `${ctx.origin}${ctx.base}${TRAVELLERS}?join=${fresh}` };
  const page = renderTravellerForm(ctx,
    // A booking added with its number and email can be filled in, but what was sent before is not shown there.
    // The owner sees travellers' own entries by name only, never their food or health notes.
    order, { form: typed || (order.claimed ? null : ownerView(saved)), stored: !!saved?.people.some((p) => !p.link), notice, locked: !!order.claimed && !!saved, group, signIn: account === null, ask },
  );
  return html(page, notice === "invalid" || notice === "answers" ? 400 : 200);
}
async function join(request: Request, token: string, lang: string | null, notice: JoinNotice, typed?: Person) {
  const trip = await linkOrder(token), ctx = await context(request, lang, "");
  if (!trip) return html(renderJoinClosed(ctx), 410);
  const ask = await questionsFor(trip.slug), mine = typed || (await readTravellers(trip.id))?.people.find((p) => p.link === trip.link) || null;
  return html(renderTravellerJoin(ctx, trip, token, { person: mine, notice, ask }), notice === "invalid" || notice === "answers" ? 400 : 200);
}

/** Stripe returns here after payment; My trips links here until the day before the trip. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams, id = query.get("order") || "";
  // A traveller's own link: no booking cookie needed, and nothing about the booking's owner.
  if (query.has("join")) { try { return await join(request, linkToken(query.get("join")), query.get("lang"), ""); } catch { return broken(request); } }
  const thanks = `${baseOf(request)}/booking/success${/^LA-\d{6}-[0-9A-F]{8}$/.test(id) ? "?order=" + id : ""}`;
  try {
    const order = await travellerOrder(travellerOf(request), id), notice = query.get("notice");
    // Without this device's cookie, or once the form is closed, the plain thank-you page still answers.
    if (!order || !travellersOpen(order)) return go(thanks);
    return await show(request, order, query.get("lang"), notice === "saved" || notice === "deleted" || notice === "link-off" ? notice : "");
  } catch { return go(thanks); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return sheet("<h1>Open this form on Local Alike</h1>", 403);
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded") || Number(request.headers.get("content-length")) > 400_000) return new Response("Invalid form", { status: 400, headers: privateHeaders });
  try {
    const form = await request.formData(), id = String(form.get("order") || ""), lang = /^[a-z]{2}$/.exec(String(form.get("lang") || ""))?.[0] || "";
    if (form.has("join")) {
      const token = linkToken(String(form.get("join"))), trip = await linkOrder(token);
      if (!trip) return await join(request, token, lang, "");
      const ask = await questionsFor(trip.slug);
      let person: Person;
      try { person = validatePerson(form, ask); } catch (error) {
        if (error instanceof ContentError) return await join(request, token, lang, error instanceof AnswerError ? "answers" : "invalid", { answers: typedAnswers(form, ask.questions, "person", "0"), first: String(form.get("first") || "").slice(0, 80), last: String(form.get("last") || "").slice(0, 80), diet: String(form.get("diet") || "").slice(0, 300), health: String(form.get("health") || "").slice(0, 300) });
        throw error;
      }
      await saveLinkedPerson(trip.id, trip.link, person);
      return await join(request, token, lang, "saved");
    }
    const order = await travellerOrder(travellerOf(request), id);
    if (!order || !travellersOpen(order)) return go("/my-trips");
    const back = (notice: string) => go(`${TRAVELLERS}?${new URLSearchParams({ order: order.id, notice, ...(lang && lang !== "en" ? { lang } : {}) })}`);
    // A booking added by its number and email can be filled in once. What is there is never shown, replaced or deleted from it.
    if (order.claimed && (await readTravellers(order.id))) return await show(request, order, lang, "");
    if (form.get("action") === "delete") { await deleteTravellers(order.id); return back("deleted"); }
    if (form.get("action") === "link-new") { const made = order.claimed ? null : await createTravellerLink(order.id); return made ? await show(request, order, lang, "", undefined, made.token) : await show(request, order, lang, "link-full"); }
    if (form.get("action") === "link-off") { if (!order.claimed) await revokeTravellerLink(order.id, String(form.get("link") || "")); return back("link-off"); }
    const ask = await questionsFor(order.slug);
    let data: TravellerForm;
    try { data = validateTravellers(form, ask); } catch (error) {
      if (error instanceof ContentError) return await show(request, order, lang, error instanceof AnswerError ? "answers" : "invalid", typedTravellers(form, ask));
      throw error;
    }
    // Travellers' own entries stay as they sent them; the owner's form only carries the owner's rows.
    const all = withLinked(data, await readTravellers(order.id));
    if (all.people.length > MAX_TRAVELLERS) return await show(request, order, lang, "invalid", typedTravellers(form, ask));
    await saveTravellers(order.id, all, extrasNote(form));
    return back("saved");
  } catch { return sheet("<h1>Traveller details could not be saved</h1><p>Go back and try again. What you typed is still in the form.</p><nav><button type=\"button\" data-back>Go back</button></nav>", 503); }
}