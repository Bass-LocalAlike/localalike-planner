import { NextRequest, NextResponse } from "next/server";

// The old address. Its pages now live on the back office and on the website address; see lib/website/hosts.ts.
const PLANNER_HOST = "planner.localalike.com";
const OFFICE_HOST = "office.localalike.com";
const WEBSITE_HOST = "www2.localalike.com";
const TRACKING_HOST = "go.localalike.com";
// Hosts that show the public website (app/site) at their root. Keep in step with lib/website/hosts.ts.
const SITE_HOSTS = new Set(["www2.localalike.com", "www.localalike.com", "localalike.com"]);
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
  "privacy",
  "terms",
  "data-deletion",
]);

export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  const { pathname, search } = request.nextUrl;

  if (SITE_HOSTS.has(host)) {
    // Static files are served as they are; every other path is a page of the public website.
    const isFile = pathname.startsWith("/site-assets/") || /\.[a-z0-9]{2,5}$/i.test(pathname);
    const destination = request.nextUrl.clone();
    if (!isFile && pathname !== "/site" && !pathname.startsWith("/site/")) destination.pathname = `/site${pathname === "/" ? "" : pathname}`;
    const response = isFile ? NextResponse.next() : NextResponse.rewrite(destination);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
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
      return NextResponse.rewrite(destination);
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
  // Every other page of the old address is the same page on the back office. /api is not matched here, so
  // sign-in answers, payment notices and schedules that still call the old address keep working.
  if (host === PLANNER_HOST && !isFile) return moved(`https://${OFFICE_HOST}${pathname}${search}`);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-public-project-view", /^(?:\/shared\/|\/ugc\/report\/)[a-f0-9]{64}\/?$/i.test(pathname)||pathname==='/share'||pathname.startsWith('/share/')||pathname==='/sign-in'?"1":"0");
  requestHeaders.set("x-dashboard-return-to", `${pathname}${search}`);
  const response=NextResponse.next({request:{headers:requestHeaders}});
  if(requestHeaders.get("x-public-project-view")==="1"){response.headers.set("Referrer-Policy","no-referrer");response.headers.set("Cache-Control","no-store, private");response.headers.set("X-Robots-Tag","noindex, nofollow, noarchive");}
  for(const [name,value] of Object.entries(SECURITY_HEADERS)){if(!response.headers.has(name))response.headers.set(name,value);}
  return response;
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
  "form-action 'self' https://accounts.google.com https://www.facebook.com https://checkout.stripe.com",
].join("; ");
const SECURITY_HEADERS:Record<string,string>={
  "X-Frame-Options":"SAMEORIGIN",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"strict-origin-when-cross-origin",
  "Content-Security-Policy-Report-Only":CONTENT_SECURITY_POLICY,
};

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.svg).*)"],
};
