import {spawnSync} from 'node:child_process';
// Builds the Next.js application as a Cloudflare Worker into .open-next/. Uploads nothing.
const result=spawnSync('npx',['opennextjs-cloudflare','build','-c','cloudflare/wrangler.web.jsonc'],{stdio:'inherit',shell:true,env:{...process.env,PLANNER_HOST:'cloudflare'}});
if(result.error)throw result.error;if(result.status!==0)process.exit(result.status||1);
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
// Workers require precompiled wasm modules. Fail closed if the bundler changes.
const server='.open-next/server-functions/default/';
const bundle=readFileSync(server+'handler.mjs','utf8');
// The one place that compiles the parser. The one-letter names are the bundler's and change between versions.
const wasm=/new WebAssembly\.Module\(\w+\.readFileSync\(new URL\("\.\/llhttp\/llhttp\.wasm",\w+\)\)\)/g;
if(bundle.match(wasm)?.length!==1||bundle.split('new WebAssembly.Module(').length!==2)throw Error('Review llhttp bundling');
copyFileSync('node_modules/next/dist/compiled/@mswjs/interceptors/ClientRequest/llhttp/llhttp.wasm',server+'http-parser.wasm');
writeFileSync(server+'handler.mjs',"import plannerHttpParser from './http-parser.wasm';\n"+bundle.replace(wasm,'plannerHttpParser'));
// Finish JSON responses within the request scope before returning the stream.
const entry='.open-next/worker.js';
const source=readFileSync(entry,'utf8');
const call='return handler(reqOrResp, env, ctx, request.signal);';
if(source.split(call).length!==2)throw Error('Review OpenNext request handler');
writeFileSync(entry,source.replace(call,`
if(!['/api/assignments','/api/me','/api/work/responsibilities','/api/company','/api/tasks','/api/task-notifications','/api/roles'].includes(url.pathname)) ${call}
try {
 const res=await handler(reqOrResp,env,ctx,request.signal);
 if(!res.body || request.method==='HEAD' || !res.headers.get('content-type')?.includes('application/json'))return res;
 const data=await res.text();
 JSON.parse(data);
 const headers=new Headers(res.headers);
 for(const key of ['content-length','content-encoding','transfer-encoding'])headers.delete(key);
 headers.set('Cache-Control','private, no-store');
 return new Response(data,{status:res.status,headers});
} catch {
 return Response.json({error:request.method==='GET'?'Loading interrupted. Refresh to retry.':'Save unconfirmed. Refresh before retrying.'},{status:503});
}`));
