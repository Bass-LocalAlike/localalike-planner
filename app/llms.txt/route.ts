import { llms } from "@/lib/website/crawlers";
import { isIndexedHost, WEBSITE_ORIGIN } from "@/lib/website/hosts";
import { publicSite } from "@/lib/website/store";

export const dynamic = "force-dynamic";

/** A plain-text guide to the website for AI assistants. Only the public website address has one. */
export async function GET(request: Request) {
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  if (!isIndexedHost(host)) return new Response("Not found", { status: 404 });
  const { site, live } = await publicSite();
  return new Response(llms(site, WEBSITE_ORIGIN), { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": live ? "public, max-age=0, s-maxage=3600" : "no-store" } });
}
