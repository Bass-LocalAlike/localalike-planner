/** Hostnames that serve the public website at their root (see proxy.ts). */
export const SITE_HOSTS = new Set(["www2.localalike.com", "www.localalike.com", "localalike.com"]);
export const isSiteHost = (host: string) => SITE_HOSTS.has(host);
/**
 * The one address offered to search engines and AI assistants, so the same page is never listed twice.
 * www took over from www2 on 27 December 2026; www2 and the bare domain send visitors here (proxy.ts).
 */
const INDEXED_HOSTS = new Set(["www.localalike.com"]);
export const isIndexedHost = (host: string) => INDEXED_HOSTS.has(host);

export const PLANNER_ORIGIN = "https://planner.localalike.com";
export const OFFICE_ORIGIN = "https://office.localalike.com";
export const WEBSITE_ORIGIN = "https://www.localalike.com";
/** Where other sellers connect: the partner API, its guide and their tokens (app/api/v1, app/partner-site). */
export const PARTNERS_ORIGIN = "https://partners.localalike.com";
/** Payment links Sales gives customers: qt.localalike.com/<link>. Only that page answers there (see proxy.ts). */
export const QUOTE_ORIGIN = "https://qt.localalike.com";
export const isQuoteHost = (host: string) => host === "qt.localalike.com";
/**
 * Marks a sign-in that began on a website address or on the partner site, so the Planner return address knows where to send the
 * answer. www2 stays here for sign-ins that began on a page opened before the move.
 */
export const WEBSITE_STATES: Record<string, string> = { [WEBSITE_ORIGIN]: "ww-", "https://www2.localalike.com": "w2-", [PARTNERS_ORIGIN]: "pa-" };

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
  const state = url.searchParams.get("state") || "";
  const website = url.pathname === "/api/auth/callback/google" && Object.keys(WEBSITE_STATES).find((origin) => state.startsWith(WEBSITE_STATES[origin]));
  if (!website && started.test(request.headers.get("cookie") || "")) return null;
  const to = website ? website + (website === PARTNERS_ORIGIN ? "/api/partner-site/google" : "/api/site/google") : OFFICE_ORIGIN + url.pathname;
  return new Response(null, { status: 302, headers: { Location: to + url.search, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
