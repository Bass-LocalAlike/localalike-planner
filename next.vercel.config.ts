import type {NextConfig} from 'next';
import path from 'node:path';
// PLANNER_HOST=cloudflare builds the same application for Cloudflare Workers (see cloudflare/wrangler.web.jsonc).
const bindings=process.env.PLANNER_HOST==='cloudflare'?'lib/platform/cloudflare-bindings.ts':'lib/platform/vercel-bindings.ts';
const cloudflare=process.env.PLANNER_HOST==='cloudflare';
const nextConfig:NextConfig={
 // Left unbundled on Cloudflare so the adapter resolves the driver's Workers build (cloudflare:sockets) instead of node:tls.
 ...(cloudflare?{serverExternalPackages:['postgres']}:{}),
 webpack(config,{webpack}){
  config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^cloudflare:workers$/,path.resolve(process.cwd(),bindings)));
  // The Blob client's Node HTTP library compiles WebAssembly at runtime, which Workers forbid; use the platform fetch instead.
  if(cloudflare)config.resolve.alias={...config.resolve.alias,undici$:path.resolve(process.cwd(),'node_modules/@vercel/blob/dist/undici-browser.js')};
  // Resolve before Next's server aliases redirect the SDK to bundled Node undici.
  if(cloudflare)config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^undici$/, (resource:{context:string;request:string})=>{
   if(resource.context.includes('@vercel/blob/'))resource.request=path.resolve(process.cwd(),'node_modules/@vercel/blob/dist/undici-browser.js');
  }));
  return config;
 },
};
export default nextConfig;
