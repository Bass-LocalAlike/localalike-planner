import { renderSite } from "@/lib/website/render";
import { publicSite } from "@/lib/website/store";
import { isSiteHost } from "@/lib/website/hosts";
import { stripeConfigured } from "@/lib/website/stripe";

export const dynamic = "force-dynamic";

/** Public website. A Route Handler, so it never passes through the signed-in dashboard layout. */
export async function GET(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await context.params, url = new URL(request.url);
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase(), main = isSiteHost(host);
  const { site, live } = await publicSite();
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // Bangkok date
  const page = renderSite({ site, base: main ? "" : "/site", today, indexable: main, origin: main ? `https://${host}` : url.origin, payments: live && stripeConfigured() && !!process.env.STRIPE_WEBHOOK_SECRET }, path.map((part) => part.toLowerCase()), url.searchParams);
  return new Response(page.html, {
    status: page.status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // Short shared cache; if storage could not be reached, do not let the fallback linger.
      "Cache-Control": live && page.status === 200 && path[0] !== "booking" && !url.searchParams.has("booking") ? "public, max-age=0, s-maxage=120, stale-while-revalidate=600" : "no-store",
      ...(main ? {} : { "X-Robots-Tag": "noindex, nofollow" }),
    },
  });
}
