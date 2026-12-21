import { robots } from "@/lib/website/crawlers";
import { isIndexedHost, WEBSITE_ORIGIN } from "@/lib/website/hosts";

/** Welcomes search engines and AI assistants and points them at the sitemap. The staff addresses and the link tracker answer as before: there is no such file. */
export function GET(request: Request) {
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  if (!isIndexedHost(host)) return new Response("Not found", { status: 404 });
  return new Response(robots(WEBSITE_ORIGIN), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
