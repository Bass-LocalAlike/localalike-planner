import { htmlPolicy } from "@/lib/website/csp";
import { errorPage } from "@/lib/website/error-page";
import { isQuoteHost, isSiteHost, WEBSITE_ORIGIN } from "@/lib/website/hosts";
import { resolveLanguage } from "@/lib/website/language";
import { notPayable, orderForLink, payToken, payWithLink, welcomePayer, PAY_PATH } from "@/lib/website/pay-links";
import { renderPayPage, type PayNotice } from "@/lib/website/pay-page";
import { key, privateHeaders, sheet, today } from "@/lib/website/requests";
import { setupOf, stripeKeys } from "@/lib/website/payment-keys";
import { staffSale } from "@/lib/website/staff-sales";
import { publicSite } from "@/lib/website/store";
import { travellerCookie, travellerOf } from "@/lib/website/traveller";
import { TRAVELLERS } from "@/lib/website/traveller-form";

// A payment link the team gave a customer: qt.localalike.com/<link>, or /pay/<link> on the website, shows the booking
// (see proxy.ts); its Pay button posts here. /pay/done?s= is where the browser returns after paying on qt.localalike.com.
export const dynamic = "force-dynamic";
const hostOf = (request: Request) => (request.headers.get("host") || "").split(":")[0].toLowerCase();
/** Where the website's pages are, seen from this address. */
const baseOf = (request: Request) => isQuoteHost(hostOf(request)) ? WEBSITE_ORIGIN : isSiteHost(hostOf(request)) ? "" : "/site";
const langCookie = (request: Request) => /(?:^|;\s*)la_site_lang=([a-z]+)/.exec(request.headers.get("cookie") || "")?.[1];
const NOTICES: PayNotice[] = ["paid", "closed", "later", "failed"];
// Never no-referrer: browsers then post forms with Origin: null and the origin check refuses them.
const html = (body: string, status = 200) => new Response(body, { status, headers: { ...privateHeaders, "Content-Type": "text/html;charset=utf-8", "Content-Security-Policy": htmlPolicy(body), "X-Robots-Tag": "noindex" } });
const broken = (request: Request) => html(errorPage(new URL(request.url).searchParams.get("lang") || langCookie(request) || "", baseOf(request) || "/"), 503);
const go = (location: string, cookies: string[] = []) => { const headers = new Headers({ ...privateHeaders, Location: location }); for (const cookie of cookies) headers.append("Set-Cookie", cookie); return new Response(null, { status: 303, headers }); };

async function page(request: Request, token: string, lang: string | null, notice: PayNotice) {
  const [{ site }, order, keys] = await Promise.all([publicSite(), orderForLink(token), stripeKeys()]);
  const code = resolveLanguage(lang, langCookie(request), request.headers.get("accept-language"), site.settings);
  const ctx = { site, base: baseOf(request), today: today(), indexable: false, origin: new URL(request.url).origin, lang: code, thai: code === "th", queryBase: "" };
  const sale = order ? await staffSale(order.id) : null, payable = !!order && !notPayable(order, today(), sale?.kind === "custom") && setupOf(keys).ready;
  return html(renderPayPage(ctx, { token, order, notice, payable, sale, trip: order ? site.trips.find((trip) => trip.slug === order.tripSlug) : undefined }), order ? 200 : 410);
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams, notice = query.get("notice") as PayNotice;
  // Back from Stripe: open the booking to this browser, then ask for the travellers' details. Without a booking to
  // open (an old or altered address), My trips.
  if (query.has("s") && !query.has("t")) {
    const profile = travellerOf(request) || key(), order = await welcomePayer(query.get("s"), profile).catch(() => null), base = baseOf(request);
    return order ? go(`${base}${TRAVELLERS}?order=${encodeURIComponent(order)}`, [travellerCookie(profile)]) : go("/my-trips");
  }
  try { return await page(request, payToken(query.get("t")), query.get("lang"), NOTICES.includes(notice) ? notice : ""); }
  catch { return broken(request); }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return sheet("<h1>Open this link on Local Alike</h1>", 403);
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded") || Number(request.headers.get("content-length")) > 2000) return new Response("Invalid form", { status: 400, headers: privateHeaders });
  const form = await request.formData(), token = payToken(form.get("t")), lang = /^[a-z]{2}$/.exec(String(form.get("lang") || ""))?.[0] || "";
  const base = baseOf(request), back = (notice: PayNotice) => go(`${isQuoteHost(hostOf(request)) ? "/" : base + PAY_PATH}${token}?${new URLSearchParams({ notice, ...(lang ? { lang } : {}) })}`);
  if (!token) return back("closed");
  try {
    const result = await payWithLink(token, travellerOf(request), key, new URL(request.url).origin, base);
    if (typeof result === "object") return go(result.url, [travellerCookie(result.profile)]);
    return back(result === "pay-paid" ? "paid" : result === "pay-later" ? "later" : "closed");
  } catch {
    // Stripe could not be reached or refused: nothing was charged, and the button can be pressed again.
    return back("failed");
  }
}
