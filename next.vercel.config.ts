import type {NextConfig} from 'next';
import path from 'node:path';
// PLANNER_HOST=cloudflare builds the same application for Cloudflare Workers (see cloudflare/wrangler.web.jsonc).
const bindings=process.env.PLANNER_HOST==='cloudflare'?'lib/platform/cloudflare-bindings.ts':'lib/platform/vercel-bindings.ts';
const nextConfig:NextConfig={
 webpack(config,{webpack}){
  config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^cloudflare:workers$/,path.resolve(process.cwd(),bindings)));
  return config;
 },
};
export default nextConfig;
