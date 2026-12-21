import { errorPage } from "@/lib/website/error-page";
import { renderSite } from "@/lib/website/render";
import { publicSite } from "@/lib/website/store";
import { isIndexedHost, isSiteHost } from "@/lib/website/hosts";
import { googleLoginReady } from "@/lib/website/google-login";
import { travellerAccount, travellerOf } from "@/lib/website/traveller";
import { paymentOffTrips, paymentsReady } from "@/lib/website/payment-keys";

export const dynamic = "force-dynamic";

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  try { return match ? decodeURIComponent(match[1]) : null; } catch { return null; }
}

/** Public website. A Route Handler, so it never passes through the signed-in dashboard layout. */
export async function GET(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await context.params, url = new URL(request.url);
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase(), main = isSiteHost(host), indexed = isIndexedHost(host);
  try {
  const { site, live } = await publicSite();
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // Bangkok date
  const cookieLang = readCookie(request.headers.get("cookie"), "la_site_lang");
  const acceptLanguage = request.headers.get("accept-language");
  // A trip page shows the buy button only to a signed-in visitor, so it is never shared between visitors.
  const personal = googleLoginReady() && path[0]?.toLowerCase() === "trips" && path[1]?.toLowerCase() === "p";
  const signedIn = personal && !!(await travellerAccount(travellerOf(request)).catch(() => null));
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
    },
    path.map((part) => part.toLowerCase()),
    url.searchParams,
  );
  return new Response(page.html, {
    status: page.status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Vary": "Accept-Language, Cookie",
      // Short shared cache, only when the address names the language: otherwise the page depends on the
      // visitor's cookie and device. If storage could not be reached, do not let the fallback linger.
      "Cache-Control": live && !personal && url.searchParams.has("lang") && page.status === 200 && path[0] !== "booking" && !url.searchParams.has("booking") ? "public, max-age=0, s-maxage=120, stale-while-revalidate=600" : "no-store",
      ...(indexed ? {} : { "X-Robots-Tag": "noindex, nofollow" }),
    },
  });
  } catch (error) {
    // The reason stays in the log; the visitor sees a plain page with a way on.
    console.error("website page failed", error instanceof Error ? error.message : "unknown");
    const lang = url.searchParams.get("lang") || readCookie(request.headers.get("cookie"), "la_site_lang") || ((request.headers.get("accept-language") || "").toLowerCase().startsWith("th") ? "th" : "en");
    return new Response(errorPage(lang, main ? "/" : "/site"), { status: 500, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  }
}
