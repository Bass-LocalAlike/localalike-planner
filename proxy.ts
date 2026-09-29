import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const trackingHost = (() => { try { return new URL(process.env.TRACKING_BASE_URL || "https://go.localalike.com").host; } catch { return "go.localalike.com"; } })();
  if (request.nextUrl.host !== trackingHost) return NextResponse.next();
  const slug = request.nextUrl.pathname.replace(/^\/+|\/+$/g, "");
  if (!slug || slug.startsWith("api/") || slug.startsWith("go/")) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = `/go/${slug}`;
  return NextResponse.rewrite(url);
}

export const config = { matcher: ["/((?!_next/|favicon.svg).*)"] };
