import { htmlPolicy } from "@/lib/website/csp";
import { errorPage } from "@/lib/website/error-page";
import { isSiteHost } from "@/lib/website/hosts";
import { resolveLanguage } from "@/lib/website/language";
import { notPayable, orderForLink, payToken, payWithLink, PAY_PATH } from "@/lib/website/pay-links";
import { renderPayPage, type PayNotice } from "@/lib/website/pay-page";
import { key, privateHeaders, sheet, today } from "@/lib/website/requests";
import { setupOf, stripeKeys } from "@/lib/website/payment-keys";
import { publicSite } from "@/lib/website/store";
import { travellerCookie, travellerOf } from "@/lib/website/traveller";

// A payment link the team gave a customer: /pay/<link> on the website shows the booking (see proxy.ts); its Pay button posts here.
export const dynamic = "force-dynamic";
const baseOf = (request: Request) => (isSiteHost((request.headers.get("host") || "").split(":")[0].toLowerCase()) ? "" : "/site");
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
  const payable = !!order && !notPayable(order, today()) && setupOf(keys).ready;
  return html(renderPayPage(ctx, token, order, notice, payable), order ? 200 : 410);
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams, notice = query.get("notice") as PayNotice;
  try { return await page(request, payToken(query.get("t")), query.get("lang"), NOTICES.includes(notice) ? notice : ""); }
  catch { return broken(request); }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return sheet("<h1>Open this link on Local Alike</h1>", 403);
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded") || Number(request.headers.get("content-length")) > 2000) return new Response("Invalid form", { status: 400, headers: privateHeaders });
  const form = await request.formData(), token = payToken(form.get("t")), lang = /^[a-z]{2}$/.exec(String(form.get("lang") || ""))?.[0] || "";
  const base = baseOf(request), back = (notice: PayNotice) => go(`${base}${PAY_PATH}${token}?${new URLSearchParams({ notice, ...(lang && lang !== "en" ? { lang } : {}) })}`);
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
