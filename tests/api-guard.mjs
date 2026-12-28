// proxy.ts checks every API request that changes something before its route runs.
import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import ts from 'typescript';import {webcrypto} from 'node:crypto';
let now=Date.UTC(2026,11,25);
class Clock extends Date{static now(){return now}}
class NextResponse{constructor(body,opts={}){this.body=body;this.status=opts.status||200;this.headers=new Headers(opts.headers);this.cookies={set:c=>{this.cookie=c}}}
  static next(opts={}){const r=new NextResponse(null);r.passed=true;r.request=opts.request;return r}
  static rewrite(url,opts={}){const r=new NextResponse(null);r.rewrite=String(url);r.request=opts.request;return r}
  static redirect(url,status){const r=new NextResponse(null,{status});r.location=String(url);return r}
  static json(body,opts={}){return new NextResponse(body,opts)}}
const transpile=file=>ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),csp={exports:{}};vm.runInNewContext(transpile('lib/website/csp.ts'),csp);
const x={exports:{},require:n=>n.endsWith('/csp')?csp.exports:{NextResponse},Date:Clock,URL,Headers,Uint8Array,crypto:webcrypto,process:{env:{}}};
vm.runInNewContext(ts.transpile(fs.readFileSync('proxy.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),x);
const token='t'.repeat(48),office='office.localalike.com';
const ask=(path,{host=office,method='POST',origin='https://'+host,cookie='__Secure-authjs.session-token=s; __Host-la-token='+token,sent=token,headers={}}={})=>{
  const h=new Headers({host,...(origin?{origin}:{}),...(cookie?{cookie}:{}),...(sent?{'x-la-token':sent}:{}),...headers}),u=new URL(path,'https://'+host);u.clone=()=>new URL(u);
  const jar=new Map((cookie||'').split('; ').filter(Boolean).map(p=>[p.slice(0,p.indexOf('=')),{value:p.slice(p.indexOf('=')+1)}]));
  return x.exports.proxy({method,headers:h,nextUrl:u,cookies:{get:n=>jar.get(n)}})};
const passes=r=>assert.ok(r.passed,'expected to reach the route, got '+r.status+' '+JSON.stringify(r.body)),refusedAs=(r,status=403)=>{assert.ok(!r.passed);assert.equal(r.status,status)};

// My trips has a plain address on the website: it is handed to the API route, and the old address opened in a tab goes to the plain one.
{const w='www.localalike.com',get=(path,headers={})=>ask(path,{host:w,method:'GET',origin:'',cookie:'',sent:'',headers});
 assert.match(get('/my-trips?view=details').rewrite,/\/api\/site\/requests\?view=details$/);assert.match(get('/my-trips/travellers?order=LA-1').rewrite,/\/api\/site\/travellers\?order=LA-1$/);
 assert.match(get('/api/site/requests?lang=th',{'sec-fetch-dest':'document'}).location,/www\.localalike\.com\/my-trips\?lang=th$/);
 passes(get('/api/site/requests?contact=1',{'sec-fetch-dest':'empty'}));passes(get('/api/site/requests?contact=1',{'sec-fetch-dest':'document'}));
 assert.ok(!ask('/my-trips',{host:w,origin:'https://'+w,cookie:'',sent:''}).rewrite?.includes('/api/'),'a POST is never handed to the API route');
 assert.ok(!ask('/my-trips',{method:'GET',cookie:'',sent:'',origin:''}).rewrite,'the back office has no such page');}
// Our own page, with the token: through. Every API answer carries the baseline headers.
const ok=ask('/api/studio');passes(ok);assert.equal(ok.headers.get('x-content-type-options'),'nosniff');assert.ok(ok.headers.get('strict-transport-security'));
// Another website, a sibling address, an unreadable origin, or a browser that says the request crossed sites.
for(const origin of ['https://evil.example','https://www.localalike.com','https://www2.localalike.com','null','https://office.localalike.com.evil.example'])refusedAs(ask('/api/studio',{origin}));
refusedAs(ask('/api/studio',{headers:{'sec-fetch-site':'cross-site'}}));
for(const method of ['PUT','PATCH','DELETE'])refusedAs(ask('/api/roles',{method,origin:'https://evil.example'}));
// Signed in but without the token, or with someone else's.
refusedAs(ask('/api/studio',{sent:''}));refusedAs(ask('/api/studio',{sent:'u'.repeat(48)}));
refusedAs(ask('/api/studio',{cookie:'__Secure-authjs.session-token=s'}));refusedAs(ask('/api/studio',{cookie:'__Secure-authjs.session-token=s; __Host-la-token=short',sent:'short'}));
refusedAs(ask('/api/studio',{origin:'',sent:''}),403); // no Origin does not excuse a signed-in browser
// Reading is never blocked, and neither are callers that are not signed in to anything: Stripe and the schedulers.
passes(ask('/api/studio',{method:'GET',origin:'',sent:''}));
passes(ask('/api/stripe/webhook',{origin:'',cookie:'',sent:''}));passes(ask('/api/internal/studio-publish',{origin:'',cookie:'',sent:''}));
// Sign-in, the website's forms and /mcp rely on the origin alone.
passes(ask('/api/auth/signin/google',{sent:''}));refusedAs(ask('/api/auth/signin/google',{origin:'https://evil.example'}));
passes(ask('/api/site/requests',{host:'www2.localalike.com',cookie:'__Host-la-traveller=a',sent:''}));refusedAs(ask('/api/site/checkout',{host:'www2.localalike.com',origin:'https://evil.example'}));
passes(ask('/mcp',{sent:''}));passes(ask('/mcp',{origin:'',cookie:'',sent:''}));refusedAs(ask('/mcp',{origin:'https://www.localalike.com'}));
// The website's API is not served on the staff addresses, apart from the one Google return path on the old address.
refusedAs(ask('/api/site/requests',{method:'GET'}),404);refusedAs(ask('/api/site/travellers',{host:'planner.localalike.com',method:'GET'}),404);
passes(ask('/api/site/google',{host:'planner.localalike.com',method:'GET'}));passes(ask('/api/site/chat',{host:'www2.localalike.com',method:'GET'}));
// Pages that were open before the release get until the stated moment.
now=Date.UTC(2026,11,23,16,59);passes(ask('/api/studio',{sent:''}));refusedAs(ask('/api/studio',{sent:'',origin:'https://evil.example'}));
now=Date.UTC(2026,11,23,17);refusedAs(ask('/api/studio',{sent:''}));

// A staff page hands out the token once; a caller cannot declare a page public or set where sign-in returns.
const page=ask('/studio',{method:'GET',cookie:'',sent:'',headers:{'x-public-project-view':'1','x-dashboard-return-to':'https://evil.example'}});
passes(page);assert.match(page.cookie.value,/^[a-f0-9]{48}$/);assert.equal(page.cookie.name,'__Host-la-token');assert.ok(page.cookie.secure&&page.cookie.path==='/'&&!page.cookie.domain);
assert.equal(page.request.headers.get('x-public-project-view'),'0');assert.equal(page.request.headers.get('x-dashboard-return-to'),'/studio');
assert.equal(ask('/studio',{method:'GET'}).cookie,undefined,'an existing token is kept');
const site=ask('/nothing.php',{host:'www.localalike.com',method:'GET',cookie:'',sent:'',headers:{'x-public-project-view':'1'}});
assert.ok(site.rewrite.endsWith('/site/nothing.php'),'a wrong address on the website gets the website\'s own page');assert.equal(site.request.headers.get('x-public-project-view'),null);assert.equal(site.cookie,undefined);
assert.ok(ask('/robots.txt',{host:'www.localalike.com',method:'GET',cookie:'',sent:''}).passed);
// The earlier addresses send every page to the same page on www for good; the API, our files and a customer's own sign-in stay.
for(const host of ['www2.localalike.com','localalike.com']){const get=(path,cookie='',method='GET')=>ask(path,{host,method,origin:'',cookie,sent:''}),own='__Host-la-traveller='+'a'.repeat(32);
 for(const path of ['/','/trips?lang=th&utm_source=x','/robots.txt','/sitemap.xml','/survey/abc','/my-trips','/pay/'+'a'.repeat(32),'/nothing.php'])for(const method of ['GET','HEAD']){const r=get(path,'',method);assert.equal(r.status,301,path);assert.equal(r.location,'https://www.localalike.com'+path)}
 assert.equal(get('/trips',own).status,301);
 assert.match(get('/my-trips?view=details',own).rewrite,/\/api\/site\/requests\?view=details$/);assert.match(get('/pay/'+'a'.repeat(32),own).rewrite,/\/api\/site\/pay/);
 passes(get('/api/site/google?code=1'));passes(get('/site-assets/site.css'));passes(get('/_next/image'));passes(ask('/api/site/checkout',{host,cookie:own,sent:''}));}
assert.ok(!ask('/',{host:'www.localalike.com',method:'GET',cookie:'',sent:''}).location,'www never redirects to itself');
assert.match(ask('/site/trips?a=1',{method:'GET'}).location,/^https:\/\/www\.localalike\.com\/trips\?a=1$/);
// The partner site: only the partner API, its own pages and files, on its own address and nowhere else.
{const p='partners.localalike.com',get=(path,o={})=>ask(path,{host:p,method:'GET',origin:'',cookie:'',sent:'',...o}),bearer={authorization:'Bearer la_test_x'};
 for(const path of ['/','/docs','/account','/nothing.php'])assert.ok(get(path).rewrite.endsWith('/partner-site'+(path==='/'?'':path)),path);
 assert.match(get('/docs').headers.get('content-security-policy'),/script-src 'self';/);assert.equal(get('/docs').cookie,undefined);
 passes(get('/partner-assets/partner.css'));passes(get('/api/v1/products',{headers:bearer}));passes(get('/api/v1/bookings',{method:'POST',headers:bearer}));
 refusedAs(get('/api/v1/bookings',{method:'POST',origin:'https://shop.example',headers:bearer}));
 passes(get('/api/partner-site/token',{method:'POST',origin:'https://'+p,cookie:'__Host-la-partner=a'}));refusedAs(get('/api/partner-site/token',{method:'POST',origin:'https://www.localalike.com',cookie:'__Host-la-partner=a'}));
 for(const path of ['/api/studio','/api/site/requests','/api/auth/session','/api/stripe/webhook','/mcp','/api'])refusedAs(get(path),404);
 for(const host of [office,'www.localalike.com','planner.localalike.com'])for(const path of ['/api/v1/products','/api/partner-site/start','/partner-site','/partner-site/account'])refusedAs(ask(path,{host,method:'GET',origin:'',cookie:'',sent:''}),404);}
// The gateway forwards every address the app answers.
{const gateway=fs.readFileSync('cloudflare/gateway/public/_worker.js','utf8');for(const h of ['planner.','office.','www.','www2.','','partners.'])assert.ok(gateway.includes('"'+h+'localalike.com"'),h);}
console.log('API guard checks passed');
