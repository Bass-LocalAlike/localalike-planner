import type { NextConfig } from "next";
import vercelCandidate from "./next.vercel.config";

const nextConfig: NextConfig = {
  /* config options here */
};

const chosen = process.env.PLANNER_RUNTIME === "vercel" ? vercelCandidate : nextConfig;
// proxy.ts now also checks /api. A local server would otherwise cut request bodies at 10 MB once a proxy sees them;
// the Cloudflare build reads the whole body itself and is not affected.
// A build file that no longer exists is answered by the app and not by the file store, so public/_headers does not reach it.
const missingFile = { source: "/_next/static/:path*", headers: [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }, { key: "X-Content-Type-Options", value: "nosniff" }, { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }] };
export default { ...chosen, poweredByHeader: false, headers: async () => [...(await chosen.headers?.() || []), missingFile], experimental: { ...chosen.experimental, proxyClientMaxBodySize: "200mb" } } satisfies NextConfig;
