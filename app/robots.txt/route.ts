import { isIndexedHost as isSiteHost } from "@/lib/website/hosts";

/** Points search engines at the sitemap. Planner and the link tracker answer as before: there is no such file. */
export function GET(request: Request) {
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  if (!isSiteHost(host)) return new Response("Not found", { status: 404 });
  return new Response("User-agent: *\nDisallow: /api/\nDisallow: /booking/\n\nSitemap: https://www.localalike.com/sitemap.xml\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
