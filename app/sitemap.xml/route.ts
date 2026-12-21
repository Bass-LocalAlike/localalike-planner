import { isIndexedHost, WEBSITE_ORIGIN } from "@/lib/website/hosts";
import { sitemap } from "@/lib/website/seo";
import { publicSite } from "@/lib/website/store";

export const dynamic = "force-dynamic";

/** Every public page, for search engines and AI assistants. Only the public website address has one. */
export async function GET(request: Request) {
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  if (!isIndexedHost(host)) return new Response("Not found", { status: 404 });
  const { site, live } = await publicSite();
  return new Response(sitemap(site, WEBSITE_ORIGIN), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": live ? "public, max-age=0, s-maxage=3600" : "no-store" } });
}
