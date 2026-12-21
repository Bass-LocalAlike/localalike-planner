/** Hostnames that serve the public website at their root (see proxy.ts). */
export const SITE_HOSTS = new Set(["www2.localalike.com", "www.localalike.com", "localalike.com"]);
export const isSiteHost = (host: string) => SITE_HOSTS.has(host);
/**
 * The one address offered to search engines and AI assistants, so the same page is never listed twice.
 * www2 is the website's address until the main one moves here; change this and WEBSITE_ORIGIN together then.
 */
const INDEXED_HOSTS = new Set(["www2.localalike.com"]);
export const isIndexedHost = (host: string) => INDEXED_HOSTS.has(host);

export const PLANNER_ORIGIN = "https://planner.localalike.com";
export const OFFICE_ORIGIN = "https://office.localalike.com";
export const WEBSITE_ORIGIN = "https://www2.localalike.com";
/** Marks a customer sign-in that began on www2, so the Planner return address knows where to send the answer. */
export const WEBSITE_STATE = "w2-";

/** The staff address this request came to: the back office when it is used, otherwise the configured sign-in address. */
export const staffOrigin = (request: Request) => (new URL(request.url).origin === OFFICE_ORIGIN ? OFFICE_ORIGIN : process.env.AUTH_URL || "");
/** Addresses a staff sign-in may return to. The last one is where staff pages live. */
export const staffOrigins = () => [process.env.AUTH_URL || "", ...(process.env.AUTH_URL === PLANNER_ORIGIN ? [OFFICE_ORIGIN] : [])].filter(Boolean);

/**
 * Google and Meta still send their answers to the Planner address. When the browser began on another of our
 * addresses, its own cookies are there, so the answer is passed on unchanged. The destinations are fixed; the
 * answer is useless without the cookie that began it.
 */
export function passOn(request: Request, started: RegExp): Response | null {
  const url = new URL(request.url);
  if (url.origin !== PLANNER_ORIGIN || process.env.AUTH_URL !== PLANNER_ORIGIN) return null;
  const website = url.pathname === "/api/auth/callback/google" && (url.searchParams.get("state") || "").startsWith(WEBSITE_STATE);
  if (!website && started.test(request.headers.get("cookie") || "")) return null;
  const to = website ? WEBSITE_ORIGIN + "/api/site/google" : OFFICE_ORIGIN + url.pathname;
  return new Response(null, { status: 302, headers: { Location: to + url.search, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
