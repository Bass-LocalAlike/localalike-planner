import type { NextConfig } from "next";
import vercelCandidate from "./next.vercel.config";

const nextConfig: NextConfig = {
  /* config options here */
};

export default process.env.PLANNER_RUNTIME === "vercel" ? vercelCandidate : nextConfig;
