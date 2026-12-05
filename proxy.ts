import { NextRequest, NextResponse } from "next/server";

const PLANNER_HOST = "planner.localalike.com";
const TRACKING_HOST = "go.localalike.com";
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

  if (host === TRACKING_HOST) {
    if (pathname === "/") {
      return NextResponse.redirect("https://www.localalike.com/", 308);
    }

    const segments = pathname.split("/").filter(Boolean);
    const first = segments[0]?.toLowerCase();

    if (first && DASHBOARD_PATHS.has(first)) {
      return NextResponse.redirect(`https://${PLANNER_HOST}${pathname}${search}`, 308);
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

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-public-project-view", /^(?:\/shared\/|\/ugc\/report\/)[a-f0-9]{64}\/?$/i.test(pathname)||pathname==='/share'||pathname.startsWith('/share/')?"1":"0");
  requestHeaders.set("x-dashboard-return-to", `${pathname}${search}`);
  const response=NextResponse.next({request:{headers:requestHeaders}});
  if(requestHeaders.get("x-public-project-view")==="1"){response.headers.set("Referrer-Policy","no-referrer");response.headers.set("Cache-Control","no-store, private");response.headers.set("X-Robots-Tag","noindex, nofollow, noarchive");}
  return response;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.svg).*)"],
};
