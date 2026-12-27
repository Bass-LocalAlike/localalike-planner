import type { NextConfig } from "next";
import vercelCandidate from "./next.vercel.config";

const nextConfig: NextConfig = {
  /* config options here */
};

const chosen = process.env.PLANNER_RUNTIME === "vercel" ? vercelCandidate : nextConfig;
// proxy.ts now also checks /api. A local server would otherwise cut request bodies at 10 MB once a proxy sees them;
// the Cloudflare build reads the whole body itself and is not affected.
export default { ...chosen, poweredByHeader: false, experimental: { ...chosen.experimental, proxyClientMaxBodySize: "200mb" } } satisfies NextConfig;
