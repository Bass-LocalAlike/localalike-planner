// Local-only visual preview of the REAL application (app/page.tsx) with synthetic data.
//   node scripts/preview-app.cjs      ->  http://127.0.0.1:4330   (add ?theme=dark or ?theme=light)
// No database, no sign-in, no remote calls. Every write request is refused.
// The bundle is rebuilt and the stylesheet reassembled on each request, so a browser reload shows source edits.
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),esbuild=require('esbuild');
const root=process.cwd(),PORT=Number(process.env.PREVIEW_PORT||4330);
const outdir=path.join(os.tmpdir(),'localalike-preview-app-'+PORT);
const shims=require('./preview-fixtures/shims.cjs');
const fixtures=require('./preview-fixtures/index.cjs');
const THEME_KEY='local-alike-appearance'; // storageKey in app/appearance.tsx

const shimPlugin={name:'preview-shims',setup(build){
 const names=Object.keys(shims).map(n=>n.replace(/[/\-]/g,'\\$&')).join('|');
 build.onResolve({filter:new RegExp('^('+names+')$')},args=>({path:args.path,namespace:'preview-shim'}));
 build.onLoad({filter:/.*/,namespace:'preview-shim'},args=>({contents:shims[args.path],loader:'jsx',resolveDir:root}));
 // Site-absolute asset URLs in stylesheets (/brand/x.png) are served from public/ at runtime.
 build.onResolve({filter:/^\//},args=>args.kind==='url-token'?{path:args.path,external:true}:null);
 // Node built-ins reached through server-only helpers are never executed in the browser.
 build.onResolve({filter:/^(node:.*|fs|path|os|crypto|stream|net|tls|http|https|zlib|child_process|async_hooks|buffer|util|events|url|dns|worker_threads|perf_hooks|cloudflare:.*)$/},args=>({path:args.path,namespace:'preview-empty'}));
 build.onLoad({filter:/.*/,namespace:'preview-empty'},()=>({contents:'module.exports={};',loader:'js'}));
}};

let context,lastBuild={ok:false,error:'Not built yet'};
async function rebuild(){
 if(!context)context=await esbuild.context({entryPoints:{bundle:path.join(__dirname,'preview-fixtures/entry.tsx')},bundle:true,jsx:'automatic',format:'iife',platform:'browser',target:'es2022',outdir,sourcemap:'inline',
  alias:{'@':root,'react':path.join(root,'node_modules/react'),'react-dom':path.join(root,'node_modules/react-dom')},
  define:{'process.env.NODE_ENV':'"development"','process.env':'{}','global':'globalThis'},
  loader:{'.png':'dataurl','.jpg':'dataurl','.jpeg':'dataurl','.gif':'dataurl','.webp':'dataurl','.svg':'dataurl','.woff':'dataurl','.woff2':'dataurl','.ttf':'dataurl','.glb':'dataurl','.mp3':'dataurl'},
  plugins:[shimPlugin],logLevel:'silent'});
 try{const result=await context.rebuild();lastBuild={ok:true,warnings:result.warnings.length};}
 catch(error){const text=error.errors?(await esbuild.formatMessages(error.errors,{kind:'error',color:false})).join('\n'):String(error&&error.stack||error);lastBuild={ok:false,error:text};}
 return lastBuild;
}
const errorScript=text=>`console.error(${JSON.stringify('[preview] build failed\n'+text)});document.getElementById('root').innerHTML='<pre style="margin:24px;padding:16px;white-space:pre-wrap;font:12px/1.5 ui-monospace,monospace;color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;border-radius:8px"></pre>';document.querySelector('#root pre').textContent=${JSON.stringify('Preview build failed\n\n'+text)};`;

// ---- stylesheet -------------------------------------------------------------------------------------------------
// Order: Tailwind-compiled app/globals.css, CSS imported by components (esbuild), then the other stylesheets that
// app/layout.tsx imports, in its order, with app/design-system.css moved last.
let tailwindCache={key:'',css:''};
function newestSource(){let newest=0;const walk=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){if(entry.name==='node_modules'||entry.name.startsWith('.'))continue;const full=path.join(dir,entry.name);if(entry.isDirectory())walk(full);else if(/\.(tsx?|jsx?|css|mdx?)$/.test(entry.name)){const m=fs.statSync(full).mtimeMs;if(m>newest)newest=m;}}};for(const dir of ['app','components','lib','hooks','vendor'])if(fs.existsSync(path.join(root,dir)))walk(path.join(root,dir));return newest;}
async function tailwindCss(){
 const key=String(newestSource());if(tailwindCache.key===key)return tailwindCache.css;
 const file=path.join(root,'app/globals.css');
 try{const postcss=require('postcss'),tailwind=require('@tailwindcss/postcss');const result=await postcss([tailwind()]).process(fs.readFileSync(file,'utf8'),{from:file,to:path.join(outdir,'tailwind.css'),map:false});tailwindCache={key,css:result.css};}
 catch(error){console.error('[preview] Tailwind failed:',error.message);tailwindCache={key,css:`/* Tailwind compile failed: ${String(error.message).replace(/\*\//g,'* /')} */\nbody::before{content:${JSON.stringify('Preview: Tailwind failed — '+error.message)};display:block;padding:12px;color:#b91c1c;background:#fef2f2;font:12px monospace;white-space:pre-wrap}`};}
 return tailwindCache.css;
}
function layoutStylesheets(){
 const layout=fs.readFileSync(path.join(root,'app/layout.tsx'),'utf8');
 const files=[...layout.matchAll(/^\s*import\s+["']([^"']+\.css)["']/gm)].map(m=>path.normalize(path.join('app',m[1])).replace(/\\/g,'/')).filter(f=>f!=='app/globals.css');
 const last='app/design-system.css';return [...files.filter(f=>f!==last),...(files.includes(last)?[last]:[])];
}
async function styleCss(){
 if(!lastBuild.ok)await rebuild();
 const built=path.join(outdir,'bundle.css');
 const parts=['/* ==== tailwind: app/globals.css (compiled) ==== */\n'+await tailwindCss(),'/* ==== component-imported css (esbuild) ==== */\n'+(fs.existsSync(built)?fs.readFileSync(built,'utf8').replace(/\/\*# sourceMappingURL=[^*]*\*\//g,''):'')];
 for(const file of layoutStylesheets()){const full=path.join(root,file);parts.push(`/* ==== ${file} (raw) ==== */\n`+(fs.existsSync(full)?fs.readFileSync(full,'utf8'):'/* missing */'));}
 return parts.join('\n');
}

// ---- server -----------------------------------------------------------------------------------------------------
const TYPES={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.gif':'image/gif','.ico':'image/x-icon','.json':'application/json','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.glb':'model/gltf-binary','.mp4':'video/mp4','.webm':'video/webm','.txt':'text/plain','.html':'text/html','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg'};
function html(theme){
 const cls=theme==='dark'?' class="dark" style="color-scheme:dark"':theme==='light'?' class="light" style="color-scheme:light"':'';
 const boot=theme?`try{localStorage.setItem(${JSON.stringify(THEME_KEY)},${JSON.stringify(theme)})}catch(e){}`:`try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)})||'system';if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.classList.add(t);document.documentElement.style.colorScheme=t}catch(e){}`;
 return `<!doctype html><html lang="en"${cls}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>LA's Dashboard · synthetic preview</title><link rel="icon" href="/brand/back-office-rounded.svg"><script>${boot}</script><link rel="stylesheet" href="/style.css"></head><body class="antialiased"><div id="root"></div><script src="/bundle.js"></script></body></html>`;
}
const send=(res,status,type,body)=>{res.writeHead(status,{'Content-Type':type+(/^text|json|javascript/.test(type)?'; charset=utf-8':''),'Cache-Control':'no-store'});res.end(body);};
const json=(res,status,body)=>send(res,status,'application/json',JSON.stringify(body));
http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1');const pathname=decodeURIComponent(url.pathname);
  if(pathname.startsWith('/api/')){
   // The Marketing Direction workspace runs its real engine in memory, so editing can be tried. Nothing leaves this process.
   if(/^\/api\/marketing-direction\/(workspace|media)$/.test(pathname)){const r=await require('./preview-fixtures/marketing-workspace.cjs').serve(req,url);res.writeHead(r.status,Object.fromEntries(r.headers));return res.end(Buffer.from(await r.arrayBuffer()));}
   if(req.method==='POST'&&fixtures.accepts(pathname)){let raw='';for await(const part of req)raw+=part;const answer=await fixtures.write(pathname,JSON.parse(raw||'{}'));return json(res,answer.__status||200,answer.__status?answer.body:answer);}
   if(req.method!=='GET'&&req.method!=='HEAD'){req.resume();return json(res,403,{error:'Preview: writes are disabled'});}
   const result=await fixtures.handle(pathname,url.searchParams);
   if(result===undefined)return json(res,404,{error:'Preview: no synthetic data for this page'});
   if(result&&result.__file){const file=path.join(root,'public',result.__file);if(file.startsWith(path.join(root,'public'))&&fs.existsSync(file))return send(res,200,TYPES[path.extname(file).toLowerCase()]||'application/octet-stream',fs.readFileSync(file));return send(res,404,'text/plain','Not found');}
   return json(res,result&&result.__status||200,result&&result.__status?result.body:result);
  }
  if(pathname==='/bundle.js'){const build=await rebuild();return send(res,200,'text/javascript',build.ok?fs.readFileSync(path.join(outdir,'bundle.js')):errorScript(build.error));}
  if(pathname==='/style.css')return send(res,200,'text/css',await styleCss());
  if(pathname==='/__preview/status')return json(res,200,{pid:process.pid,root,build:lastBuild,stylesheets:['app/globals.css (tailwind)','bundle.css (esbuild)',...layoutStylesheets()]});
  if(pathname.startsWith('/_next/')||pathname==='/favicon.ico')return send(res,404,'text/plain','Not in preview');
  const file=path.join(root,'public',pathname);
  if(pathname!=='/'&&file.startsWith(path.join(root,'public'))&&fs.existsSync(file)&&fs.statSync(file).isFile())return send(res,200,TYPES[path.extname(file).toLowerCase()]||'application/octet-stream',fs.readFileSync(file));
  if(path.extname(pathname)&&!/\.(html?)$/.test(pathname))return send(res,404,'text/plain','Not found');
  const theme=url.searchParams.get('theme');
  return send(res,200,'text/html',html(theme==='dark'||theme==='light'?theme:''));
 }catch(error){console.error('[preview]',error);try{json(res,500,{error:'Preview server error: '+error.message});}catch{}}
}).on('error',error=>{console.error('[preview] cannot listen on '+PORT+': '+error.message);process.exit(1);}).listen(PORT,'127.0.0.1',()=>{console.log(`Full-app synthetic preview http://127.0.0.1:${PORT}  (pid ${process.pid})`);void rebuild().then(build=>console.log(build.ok?'Bundle ready':'Bundle failed:\n'+build.error));});
process.on('unhandledRejection',error=>console.error('[preview] unhandled',error));
process.on('uncaughtException',error=>console.error('[preview] uncaught',error));
