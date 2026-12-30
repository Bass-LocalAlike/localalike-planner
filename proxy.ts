import { NextRequest, NextResponse } from "next/server";
import { sitePolicy } from "./lib/website/csp";

// The old address. Its pages now live on the back office and on the website address; see lib/website/hosts.ts.
const PLANNER_HOST = "planner.localalike.com";
const OFFICE_HOST = "office.localalike.com";
const WEBSITE_HOST = "www.localalike.com";
const TRACKING_HOST = "go.localalike.com";
// Where other sellers connect: the partner API, its guide and their tokens. Nothing else answers there.
const PARTNERS_HOST = "partners.localalike.com";
// Payment links Sales sends to customers: qt.localalike.com/<link>. Only that page and our own files answer there.
const QUOTE_HOST = "qt.localalike.com";
// Hosts that show the public website (app/site) at their root. Keep in step with lib/website/hosts.ts.
const SITE_HOSTS = new Set(["www2.localalike.com", "www.localalike.com", "localalike.com"]);
const SITE_FILES = new Set(["/robots.txt", "/sitemap.xml", "/llms.txt", "/favicon.svg", "/apple-touch-icon.png"]);
const DASHBOARD_PATHS = new Set([
  "studio",
  "projects",
  "exhibitions",
  "join-tour",
  "tasks",
  "calendar",
  "assign-marketing",
  "planner",
  "post-today",
  "link-tracker",
  "tools",
  "website",
  "sales-performance",
  "pipeline",
  "itinerary",
  "operations-itinerary",
  "project-performance",
  "operation",
  "project-reports",
  "marketing-tracks",
  "invoices-payments",
  "performance",
  "kpi",
  "comments",
  "assets",
  "connections",
  "roles",
  "people",
  "hr-management",
  "privacy",
  "terms",
  "data-deletion",
]);

// Earlier addresses of the website. Their pages are the same pages on WEBSITE_HOST.
const FORMER_SITE_HOSTS = new Set(["www2.localalike.com", "localalike.com"]);
const TRAVELLER_COOKIE = "__Host-la-traveller";

// A request that changes something must come from our own pages. See guardApi below.
const TOKEN_COOKIE = "__Host-la-token";
const TOKEN_HEADER = "x-la-token";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
// Pages that were open before this was released do not send the token yet. From this moment (24 December 2026,
// 00:00 in Bangkok) it is required.
const TOKEN_REQUIRED_FROM = Date.UTC(2026, 11, 23, 17);

// Until the zone's own firewall can be switched on (the domain's nameservers are not on Cloudflare yet), addresses that
// carry an obvious attack are refused here, before any page or API runs. Only the address is read, never a body.
const ATTACK = /<\s*script|javascript:|\bon(?:error|load)\s*=|\.\.[\/\\]|\/etc\/passwd|\bunion\s+(?:all\s+)?select\b|'\s*or\s*'?1'?\s*=\s*'?1/i;
const decoded = (value: string) => { let out = value; for (let i = 0; i < 2; i++) { try { const next = decodeURIComponent(out.replace(/\+/g, " ")); if (next === out) break; out = next; } catch { break; } } return out; };
export function attackInAddress(pathAndQuery: string) {
  return ATTACK.test(pathAndQuery) || ATTACK.test(decoded(pathAndQuery));
}

// The identity headers of the original Sites platform. Only that platform may send them, and this application is not
// on it: unless the runtime is named "sites" (see sitesIdentityTrusted in app/chatgpt-auth.ts) a caller's copy is
// dropped before any page or route can read it.
const IDENTITY_HEADERS = "oai-authenticated-";
function withoutIdentity(headers: Headers): Headers | null {
  if (typeof process !== "undefined" && process.env.PLANNER_RUNTIME === "sites" && process.env.VERCEL !== "1") return null;
  const sent = [...headers.keys()].filter((name) => name.toLowerCase().startsWith(IDENTITY_HEADERS));
  if (!sent.length) return null;
  const clean = new Headers(headers);
  for (const name of sent) clean.delete(name);
  return clean;
}

export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  // Set only when the caller sent identity headers that must not reach the application.
  const clean = withoutIdentity(request.headers);
  const forward = clean ? { request: { headers: clean } } : undefined;
  const { pathname, search } = request.nextUrl;
  if (attackInAddress(pathname + search)) {
    return new NextResponse("Request blocked.", { status: 403, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'", "X-Content-Type-Options": "nosniff", "Strict-Transport-Security": SECURITY_HEADERS["Strict-Transport-Security"] } });
  }

  const partnerApi = pathname.startsWith("/api/v1/") || pathname.startsWith("/api/partner-site/");
  if (partnerApi || host === PARTNERS_HOST || pathname === "/partner-site" || pathname.startsWith("/partner-site/")) return partnerSite(request, host, pathname, partnerApi, forward);

  if (host === QUOTE_HOST) return quoteSite(request, host, pathname, forward);

  // Search engines and bookmarks move to the main address for good. The API and our files still answer here, for
  // pages that were open before the move. A sign-in belongs to one address, so a customer who has one here keeps
  // My trips and payment links here until they sign out.
  if (FORMER_SITE_HOSTS.has(host) && (request.method === "GET" || request.method === "HEAD") && !/^\/(?:api|site-assets|brand|_next)\//.test(pathname)) {
    const theirs = /^\/(?:my-trips|pay)(?:\/|$)/.test(pathname) && !!request.cookies.get(TRAVELLER_COOKIE)?.value;
    if (!theirs) {
      const response = NextResponse.redirect(`https://${WEBSITE_HOST}${pathname}${search}`, 301);
      response.headers.set("Cache-Control", "public, max-age=3600");
      response.headers.set("Vary", "Cookie");
      response.headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
      response.headers.set("Strict-Transport-Security", SECURITY_HEADERS["Strict-Transport-Security"]);
      return response;
    }
  }

  // My trips has a plain address. The page itself is made by the website's API route, so the address is handed
  // to it here, and anyone who opens the old address in a tab is sent to the plain one.
  if (SITE_HOSTS.has(host) || LOCAL_HOSTS.has(host)) {
    // A payment link (/pay/<link>) is shown by the website's payment route the same way.
    const payLink = /^\/pay\/([A-Za-z0-9_-]{32})$/.exec(pathname)?.[1];
    const plain = pathname === "/my-trips" ? "/api/site/requests" : pathname === "/my-trips/travellers" ? "/api/site/travellers" : payLink || pathname === "/pay/done" ? "/api/site/pay" : "";
    if (plain && (request.method === "GET" || request.method === "HEAD")) {
      const destination = request.nextUrl.clone();
      destination.pathname = plain;
      if (payLink) destination.searchParams.set("t", payLink);
      const response = NextResponse.rewrite(destination, forward);
      for (const [name, value] of Object.entries(SITE_PAGE_HEADERS)) response.headers.set(name, value);
      return response;
    }
    const old = pathname === "/api/site/requests" ? "/my-trips" : pathname === "/api/site/travellers" ? "/my-trips/travellers" : "";
    if (old && request.method === "GET" && request.headers.get("sec-fetch-dest") === "document" && !request.nextUrl.searchParams.has("contact")) {
      const destination = request.nextUrl.clone();
      destination.pathname = old;
      return NextResponse.redirect(destination, { status: 302, headers: { "Cache-Control": "no-store" } });
    }
  }

  if (pathname.startsWith("/api/") || pathname === "/mcp") {
    // The website's own API answers only where the website is; the old address keeps the one Google return path.
    if (pathname.startsWith("/api/site/") && !SITE_HOSTS.has(host) && !LOCAL_HOSTS.has(host) && !(host === PLANNER_HOST && (pathname === "/api/site/google" || pathname === "/api/site/survey" || pathname.startsWith("/api/site/survey/")))) return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    const response = guardApi(request, host, pathname) || NextResponse.next(forward);
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Strict-Transport-Security", SECURITY_HEADERS["Strict-Transport-Security"]);
    // The website's own API sends its pages with their own policy. Anything else here has no page to show.
    if (SITE_HOSTS.has(host) && !pathname.startsWith("/api/site/")) response.headers.set("Content-Security-Policy", SITE_CONTENT_SECURITY_POLICY);
    return response;
  }
  // Only this file may say that a page is public or where sign-in returns to. A caller's own copy is dropped.
  const trusted = new Headers(clean || request.headers);
  trusted.delete("x-public-project-view");
  trusted.delete("x-dashboard-return-to");

  if (SITE_HOSTS.has(host)) {
    // Our own files are served as they are; every other path is a page of the public website, so a wrong
    // address gets the website's own "not found" page and never the back office's.
    const isFile = /^\/(?:site-assets|brand|_next)\//.test(pathname) || SITE_FILES.has(pathname);
    const destination = request.nextUrl.clone();
    if (!isFile && pathname !== "/site" && !pathname.startsWith("/site/")) destination.pathname = `/site${pathname === "/" ? "" : pathname}`;
    const response = isFile ? NextResponse.next({ request: { headers: trusted } }) : NextResponse.rewrite(destination, { request: { headers: trusted } });
    for (const [name, value] of Object.entries(isFile ? SITE_SECURITY_HEADERS : SITE_PAGE_HEADERS)) response.headers.set(name, value);
    return response;
  }

  if (host === TRACKING_HOST) {
    if (pathname === "/") {
      return NextResponse.redirect("https://www.localalike.com/", 308);
    }

    const segments = pathname.split("/").filter(Boolean);
    const first = segments[0]?.toLowerCase();

    if (first && DASHBOARD_PATHS.has(first)) {
      return NextResponse.redirect(`https://${OFFICE_HOST}${pathname}${search}`, 308);
    }

    if (segments.length === 1 && first !== "go") {
      const destination = request.nextUrl.clone();
      destination.pathname = `/go/${segments[0]}`;
      return NextResponse.rewrite(destination, { request: { headers: trusted } });
    }
  }

  if (host === PLANNER_HOST && pathname.startsWith("/go/")) {
    return NextResponse.redirect(
      `https://${TRACKING_HOST}/${pathname.slice("/go/".length)}${search}`,
      308,
    );
  }

  // The website has its own address: /site on the staff addresses goes there. Files are served where they are asked for.
  const isFile = pathname.startsWith("/site-assets/") || /\.[a-z0-9]{2,5}$/i.test(pathname);
  if ((host === PLANNER_HOST || host === OFFICE_HOST) && !isFile && (pathname === "/site" || pathname.startsWith("/site/"))) {
    return moved(`https://${WEBSITE_HOST}${pathname.slice("/site".length) || "/"}${search}`);
  }
  // Every other page of the old address is the same page on the back office. /api was answered above, so
  // sign-in answers, payment notices and schedules that still call the old address keep working.
  if (host === PLANNER_HOST && !isFile) return moved(`https://${OFFICE_HOST}${pathname}${search}`);

  const requestHeaders = trusted;
  requestHeaders.set("x-public-project-view", /^(?:\/shared\/|\/ugc\/report\/)[a-f0-9]{64}\/?$/i.test(pathname)||pathname==='/share'||pathname.startsWith('/share/')||pathname==='/sign-in'?"1":"0");
  requestHeaders.set("x-dashboard-return-to", `${pathname}${search}`);
  const response=NextResponse.next({request:{headers:requestHeaders}});
  if(requestHeaders.get("x-public-project-view")==="1"){response.headers.set("Referrer-Policy","no-referrer");response.headers.set("Cache-Control","no-store, private");response.headers.set("X-Robots-Tag","noindex, nofollow, noarchive");}
  for(const [name,value] of Object.entries(SECURITY_HEADERS)){if(!response.headers.has(name))response.headers.set(name,value);}
  // The token our own pages send back with every change. Only this exact host can set or read it.
  if (request.method === "GET" && !isFile && (request.cookies.get(TOKEN_COOKIE)?.value || "").length < 32) {
    const value = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
    response.cookies.set({ name: TOKEN_COOKIE, value, path: "/", secure: true, sameSite: "lax", httpOnly: false, maxAge: 60 * 60 * 24 * 90 });
  }
  return response;
}

/** The partner site and API: on their own address (and a local server) only, and nothing else of ours is there. */
function partnerSite(request: NextRequest, host: string, pathname: string, api: boolean, forward?: { request: { headers: Headers } }) {
  const here = host === PARTNERS_HOST, local = LOCAL_HOSTS.has(host);
  if ((!here && !local) || (!api && /^\/(?:api|mcp)(?:\/|$)/.test(pathname))) return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Strict-Transport-Security": SECURITY_HEADERS["Strict-Transport-Security"] } });
  const refusal = api ? guardApi(request, host, pathname) : null;
  const destination = request.nextUrl.clone(), isFile = /^\/(?:partner-assets|brand)\//.test(pathname) || pathname === "/favicon.svg" || pathname === "/apple-touch-icon.png";
  destination.pathname = `/partner-site${pathname === "/" ? "" : pathname}`;
  const response = refusal || (api || isFile || pathname === "/partner-site" || pathname.startsWith("/partner-site/") ? NextResponse.next(forward) : NextResponse.rewrite(destination, forward));
  for (const [name, value] of Object.entries(PARTNER_SECURITY_HEADERS)) response.headers.set(name, value);
  return response;
}

/** One page: the payment link. Its form posts to the website's payment route. Anything else belongs to the main website. */
function quoteSite(request: NextRequest, host: string, pathname: string, forward?: { request: { headers: Headers } }) {
  const reading = request.method === "GET" || request.method === "HEAD", token = /^\/([A-Za-z0-9_-]{32})$/.exec(pathname)?.[1];
  let response: NextResponse, headers = SITE_PAGE_HEADERS;
  if (reading && token) {
    const destination = request.nextUrl.clone();
    destination.pathname = "/api/site/pay";
    destination.searchParams.set("t", token);
    destination.searchParams.delete("s");
    response = NextResponse.rewrite(destination, forward);
  } else if (request.method === "POST" && pathname === "/api/site/pay") response = guardApi(request, host, pathname) || NextResponse.next(forward);
  else {
    headers = SITE_SECURITY_HEADERS;
    if (reading && (/^\/(?:site-assets|brand)\//.test(pathname) || pathname === "/favicon.svg" || pathname === "/apple-touch-icon.png")) response = NextResponse.next(forward);
    else if (reading && pathname === "/robots.txt") response = new NextResponse("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
    else if (reading && !/^\/(?:api|mcp)(?:\/|$)/.test(pathname)) response = moved(`https://${WEBSITE_HOST}/`);
    else response = new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  return response;
}

const refused = (error: string) => NextResponse.json({ error }, { status: 403, headers: { "Cache-Control": "no-store" } });

/**
 * Every API request that changes something is checked here, before its route runs.
 * 1. A browser says which site sent the request. Another site is refused, so no other website can act with a
 *    visitor's sign-in.
 * 2. A request that carries cookies must also repeat the token our own pages hold. Another site cannot read it.
 * Callers without cookies (Stripe, the schedulers) are not signed in to anything here; their routes check their
 * own secrets. Sign-in has its own token, the website's forms cannot send a header, and /mcp is called by tools
 * rather than pages, so those three rely on 1. So do the partner site's forms; the partner API reads no cookie at all.
 */
function guardApi(request: NextRequest, host: string, pathname: string) {
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") return null;
  const origin = request.headers.get("origin");
  if (origin) {
    let from = "";
    try { from = new URL(origin).hostname.toLowerCase(); } catch { /* "null" and anything unreadable is not ours */ }
    if (from !== host) return refused("This action can only be done from our own pages.");
  }
  if (request.headers.get("sec-fetch-site") === "cross-site") return refused("This action can only be done from our own pages.");
  if (!request.headers.get("cookie") || pathname.startsWith("/api/auth/") || pathname.startsWith("/api/site/") || pathname.startsWith("/api/v1/") || pathname.startsWith("/api/partner-site/") || pathname === "/mcp") return null;
  if (LOCAL_HOSTS.has(host) || Date.now() < TOKEN_REQUIRED_FROM) return null;
  const token = request.cookies.get(TOKEN_COOKIE)?.value || "", sent = request.headers.get(TOKEN_HEADER) || "";
  if (token.length < 32 || sent !== token) return refused("Please reload this page, then try again.");
  return null;
}

function moved(to: string) {
  const response = NextResponse.redirect(to, 302);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

// Baseline headers for every page. Stricter values already set above (or by a route) are kept.
// CSP is report-only first: check the browser console for violations, then switch the
// header name to "Content-Security-Policy" to enforce it.
const CONTENT_SECURITY_POLICY=[
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https:",
  "frame-src 'self' blob:",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com https://www.facebook.com https://checkout.stripe.com https://pay.localalike.com",
].join("; ");
const SECURITY_HEADERS:Record<string,string>={
  "X-Frame-Options":"SAMEORIGIN",
  "X-Content-Type-Options":"nosniff",
  // Every address here is served over https only.
  "Strict-Transport-Security":"max-age=31536000; includeSubDomains",
  "Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=()",
  "Referrer-Policy":"strict-origin-when-cross-origin",
  "Content-Security-Policy-Report-Only":CONTENT_SECURITY_POLICY,
};
// The public website enforces its policy, written in lib/website/csp.ts. The back office stays report-only above.
export const SITE_CONTENT_SECURITY_POLICY=sitePolicy();
const { "Content-Security-Policy-Report-Only": _reportOnly, ...BASE_HEADERS } = SECURITY_HEADERS;
// Google sign-in and Stripe Checkout are full-page moves, not popups, and the website frames nothing from outside, so
// the website can isolate its window. credentialless (not require-corp) keeps outside pictures and Google Fonts loading.
// A page adds its own policy, which names the hosts of its pictures. Two policies on one page would both apply.
const SITE_PAGE_HEADERS:Record<string,string>={...BASE_HEADERS,
  // The full address: some scanners reject a relative one. The older Report-To header is retired.
  "Reporting-Endpoints":'csp="https://www.localalike.com/api/site/csp-report"',
  "Cross-Origin-Opener-Policy":"same-origin","Cross-Origin-Resource-Policy":"same-site","Cross-Origin-Embedder-Policy":"credentialless"};
const SITE_SECURITY_HEADERS:Record<string,string>={...SITE_PAGE_HEADERS,"Content-Security-Policy":SITE_CONTENT_SECURITY_POLICY};

// The partner site shows tokens, so it loads only our own files, sends forms only to us and Google, and is never framed.
const PARTNER_SECURITY_HEADERS: Record<string, string> = { ...BASE_HEADERS, "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin", "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'" };

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.svg).*)"],
};
