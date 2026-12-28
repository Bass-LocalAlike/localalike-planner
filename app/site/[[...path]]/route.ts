import { errorPage } from "@/lib/website/error-page";
import { renderSite } from "@/lib/website/render";
import { shownSite } from "@/lib/website/store";
import { isIndexedHost, isSiteHost } from "@/lib/website/hosts";
import { googleLoginReady } from "@/lib/website/google-login";
import { travellerAccount, travellerOf } from "@/lib/website/traveller";
import { movedTo, type MoveKind } from "@/lib/website/slug-moves";
import { oldAddress } from "@/lib/website/old-addresses";
import { paymentOffTrips, paymentsReady } from "@/lib/website/payment-keys";
import { surveySitePage } from "@/lib/surveys/site";
import { publicReviews } from "@/lib/surveys/store";
import { shopData } from "@/lib/commerce/shop-data";
import { spread } from "@/lib/shared-cache.mjs";
import { htmlPolicy, listPictures } from "@/lib/website/csp";
import { affiliateCode, trackVisit } from "@/lib/promotions/affiliates";
import { closedLiveSeatTrips, publicDepartures } from "@/lib/projects/trip-live-seats";

export const dynamic = "force-dynamic";

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  try { return match ? decodeURIComponent(match[1]) : null; } catch { return null; }
}

/** 301 to the page that replaced an old address. The query is kept, except the part that chose the old page. */
function movedPage(to: string, url: URL, main: boolean) {
  const [pathname, own = ""] = to.split("?"), query = new URLSearchParams(own);
  for (const [name, value] of url.searchParams) if (name !== "category" && !query.has(name)) query.append(name, value);
  const search = query.toString(), path = main ? pathname : "/site" + (pathname === "/" ? "" : pathname);
  return new Response(null, { status: 301, headers: { Location: path + (search ? "?" + search : ""), "Cache-Control": "public, max-age=3600" } });
}

/** Public website. A Route Handler, so it never passes through the signed-in dashboard layout. */
export async function GET(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await context.params, url = new URL(request.url);
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase(), main = isSiteHost(host), indexed = isIndexedHost(host);
  // Customer surveys are personal to a departure: never cached, never indexed.
  if (path[0]?.toLowerCase() === "survey") return surveySitePage(request, path.map((part) => part.toLowerCase()), url, readCookie(request.headers.get("cookie"), "la_site_lang"), main ? "" : "/site");
  // An address of the old website whose page exists, but not with this query.
  const old = oldAddress(path, url.searchParams);
  if (old?.always) return movedPage(old.to, url, main);
  try {
  // This page only shows prices; the booking and payment routes work them out again.
  const { site, live } = await shownSite();
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // Bangkok date
  const cookieLang = readCookie(request.headers.get("cookie"), "la_site_lang");
  const acceptLanguage = request.headers.get("accept-language");
  // A trip page shows the buy button only to a signed-in visitor, so it is never shared between visitors.
  const personal = googleLoginReady() && path[0]?.toLowerCase() === "trips" && path[1]?.toLowerCase() === "p";
  const signedIn = personal && !!(await travellerAccount(travellerOf(request)).catch(() => null));
  // Only owner-approved, published, consented reviews; a storage problem never breaks the page.
  const parts = path.map((part) => part.toLowerCase()), reviews = parts[0] === "trips" && parts[1] === "p" && parts[2] ? await publicReviews({ tripSlug: parts[2], placement: "trip", limit: 9 }).catch(() => []) : parts[0] === "traveller-reviews" ? await publicReviews({ placement: "stories", limit: 60 }).catch(() => []) : [];
  const storefront = ["shop", "food", "goods"].includes(parts[0]);
  const catalog = storefront || !main ? await shopData().catch(() => ({ products: [] })) : undefined;
  // Seats left from departure Projects, only for a trip that has live seats switched on; a problem shows the page as before.
  const departures = parts[0] === "trips" && parts[1] === "p" && parts[2] ? await publicDepartures(parts[2], today).catch(() => null) : null;
  // Nothing open on this trip: the page suggests trips open to book now, never another trip whose dates are all closed.
  const closedTrips = departures && !departures.some((d) => d.open) ? await closedLiveSeatTrips(today).catch(() => null) : null;
  const page = renderSite(
    {
      site,
      base: main ? "" : "/site",
      today,
      indexable: indexed,
      origin: main ? `https://${host}` : url.origin,
      payments: live && await paymentsReady(),
      paymentOff: await paymentOffTrips(),
      signIn: googleLoginReady(),
      signedIn,
      cookieLang,
      acceptLanguage,
      reviews,
      departures,
      closedTrips,
      shop: storefront ? catalog : undefined,
      menuProducts: catalog?.products.map(({brand, category}) => ({brand, category})),
    },
    path.map((part) => part.toLowerCase()),
    url.searchParams,
  );
  if (page.status === 404) {
    // An address that was changed in the back office forwards to where the item lives now.
    const parts = path.map((part) => part.toLowerCase()), found: [MoveKind, string, string] | null = parts[0] === "trips" && parts[1] === "p" && parts.length === 3 ? ["trip", parts[2], "/trips/p/"] : parts[0] === "attractions" && parts.length === 2 ? ["attraction", parts[1], "/attractions/"] : parts[0] === "update" && parts.length === 2 ? ["post", parts[1], "/update/"] : parts.length === 1 ? ["page", parts[0], "/"] : null;
    const to = found && await movedTo(found[0], found[1]);
    if (found && to) {
      const next = new URL(url.href);
      next.pathname = (main ? "" : "/site") + found[2] + to;
      return new Response(null, { status: 301, headers: { Location: next.pathname + next.search, "Cache-Control": "no-store" } });
    }
    // An address of the old website that has no page here: search engines and saved links go to the closest page.
    if (old) return movedPage(old.to, url, main);
  }
  // A visitor arriving through an affiliate link is remembered for the booking they may make; a problem never breaks the page.
  const aff = affiliateCode(url.searchParams.get("aff")), affCookie = aff && page.status === 200 ? await trackVisit(aff, today).catch(() => "") : "";
  return new Response(page.html, {
    status: page.status,
    headers: {
      ...(affCookie ? { "Set-Cookie": affCookie } : {}),
      "Content-Type": "text/html; charset=utf-8",
      ...(main ? { "Content-Security-Policy": htmlPolicy(page.html, listPictures(site)) } : {}),
      "Vary": "Accept-Language, Cookie",
      // Short shared cache, only when the address names the language: otherwise the page depends on the
      // visitor's cookie and device. If storage could not be reached, do not let the fallback linger. A page that
      // shows seats left is never shared.
      "Cache-Control": !storefront && live && !aff && !personal && !reviews.length && !departures && url.searchParams.has("lang") && page.status === 200 && path[0] !== "booking" && !url.searchParams.has("booking") ? `public, max-age=0, s-maxage=${spread(120)}, stale-while-revalidate=600` : "no-store",
      ...(indexed ? {} : { "X-Robots-Tag": "noindex, nofollow" }),
    },
  });
  } catch (error) {
    // The reason stays in the log; the visitor sees a plain page with a way on.
    console.error("website page failed", error instanceof Error ? error.message : "unknown");
    const lang = url.searchParams.get("lang") || readCookie(request.headers.get("cookie"), "la_site_lang") || ((request.headers.get("accept-language") || "").toLowerCase().startsWith("th") ? "th" : "en");
    return new Response(errorPage(lang, main ? "/" : "/site"), { status: 500, headers: { "Content-Type": "text/html; charset=utf-8", ...(main ? { "Content-Security-Policy": htmlPolicy("") } : {}), "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  }
}
