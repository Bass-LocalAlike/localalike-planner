// The identity headers of the original Sites platform count only where the runtime is named "sites".
// With the setting missing or anything else, a caller who sends them is signed out; proxy.ts drops them first.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const transpile=file=>ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});
const forged={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'bass@localalike.com','oai-authenticated-user-full-name':'Owner','oai-authenticated-user-full-name-encoding':'percent-encoded-utf-8'};

(async()=>{
 // 1. app/chatgpt-auth.ts
 const env={};let sent=forged,session=null,configured=false,role='owner';
 const mocks={'next/headers':{headers:async()=>new Headers(sent)},'next/navigation':{redirect:to=>{throw Object.assign(Error('redirect'),{to});}},
  '@/lib/auth/google':{googleAuthConfigured:()=>configured,auth:async()=>session},'@/lib/access':{getRole:async()=>role}};
 const auth={exports:{}};
 new Function('exports','require','module','process',transpile('app/chatgpt-auth.ts'))(auth.exports,n=>{if(!(n in mocks))throw Error('Unexpected import '+n);return mocks[n];},auth,{env});
 const {getChatGPTUser,requireChatGPTUser,sitesIdentityTrusted}=auth.exports;
 const set=values=>{for(const key of Object.keys(env))delete env[key];Object.assign(env,values);};

 // Refused: the setting is missing. Forged headers are not an identity, with or without Google sign-in set up.
 set({});assert.equal(sitesIdentityTrusted(),false);
 assert.equal(await getChatGPTUser(),null,'setting missing, sign-in not set up: signed out');
 configured=true;assert.equal(await getChatGPTUser(),null,'setting missing, no session: signed out');
 await assert.rejects(requireChatGPTUser('/studio'),error=>error.to==='/signin-with-chatgpt?return_to=%2Fstudio','a forged caller is sent to sign in');
 // Refused: every value that is not exactly "sites", and any Vercel deployment.
 for(const values of [{PLANNER_RUNTIME:''},{PLANNER_RUNTIME:'vercel'},{PLANNER_RUNTIME:'Sites'},{PLANNER_RUNTIME:'site'},{PLANNER_RUNTIME:'sites '},{PLANNER_RUNTIME:'cloudflare'},{VERCEL:'1'},{PLANNER_RUNTIME:'sites',VERCEL:'1'}]){
  set(values);assert.equal(sitesIdentityTrusted(),false,JSON.stringify(values));assert.equal(await getChatGPTUser(),null,JSON.stringify(values));
 }
 // The normal path still works without the setting naming Sites: a real session of a member is that member, never the forged one.
 set({PLANNER_RUNTIME:'vercel'});session={user:{id:'google-sub',email:'member@localalike.com',name:'Member'}};
 assert.deepEqual(await getChatGPTUser(),{userId:'google-sub',displayName:'Member',email:'member@localalike.com',fullName:'Member'});
 set({});assert.equal((await getChatGPTUser()).email,'member@localalike.com','the session decides, not the headers');
 role=null;assert.equal(await getChatGPTUser(),null,'a session without a role is signed out');role='owner';session=null;
 // Allowed: the runtime is named "sites".
 set({PLANNER_RUNTIME:'sites'});assert.equal(sitesIdentityTrusted(),true);
 assert.deepEqual(await getChatGPTUser(),{userId:'owner',displayName:'Owner',email:'bass@localalike.com',fullName:'Owner'});
 sent={};assert.equal(await getChatGPTUser(),null,'no headers on Sites: signed out');

 // 2. proxy.ts
 class NextResponse{constructor(body,opts={}){this.body=body;this.status=opts.status||200;this.headers=new Headers(opts.headers);this.cookies={set(){}};}
  static next(opts){const r=new NextResponse(null);r.passed=true;r.request=opts?.request;return r;}
  static rewrite(url,opts){const r=new NextResponse(null);r.rewrite=String(url);r.request=opts?.request;return r;}
  static redirect(url,status){const r=new NextResponse(null,{status});r.location=String(url);return r;}
  static json(body,opts={}){return new NextResponse(body,opts);}}
 const csp={exports:{}};vm.runInNewContext(transpile('lib/website/csp.ts'),csp);
 const penv={},x={exports:{},require:n=>n.endsWith('/csp')?csp.exports:{NextResponse},Date,URL,Headers,Uint8Array,crypto:require('node:crypto').webcrypto,process:{env:penv}};
 vm.runInNewContext(transpile('proxy.ts'),x);
 const ask=(path,{host='office.localalike.com',method='GET',headers=forged}={})=>{const u=new URL(path,'https://'+host);u.clone=()=>new URL(u);
  return x.exports.proxy({method,headers:new Headers({host,...headers}),nextUrl:u,cookies:{get:()=>undefined}});};
 const identity=r=>[...(r.request?.headers.keys()||[])].filter(n=>n.startsWith('oai-authenticated-'));
 // Every way into the application: API, a staff page, the website (page, file, My trips), tracking links, the partner site and API.
 const ways=[['/api/me'],['/api/studio',{method:'POST'}],['/mcp',{method:'POST'}],['/studio'],['/site-assets/site.css'],
  ['/',{host:'www.localalike.com'}],['/robots.txt',{host:'www.localalike.com'}],['/my-trips',{host:'www.localalike.com'}],['/api/site/chat',{host:'www.localalike.com'}],
  ['/abc',{host:'go.localalike.com'}],['/docs',{host:'partners.localalike.com'}],['/partner-assets/partner.css',{host:'partners.localalike.com'}],['/api/v1/products',{host:'partners.localalike.com'}],['/',{host:'localhost'}],['/api/me',{host:'localhost'}]];
 for(const values of [{},{PLANNER_RUNTIME:'vercel'},{PLANNER_RUNTIME:'Sites'},{PLANNER_RUNTIME:'sites',VERCEL:'1'}]){
  for(const key of Object.keys(penv))delete penv[key];Object.assign(penv,values);
  for(const [path,options] of ways){
   const r=ask(path,options);assert.ok(r.passed||r.rewrite,path+' reaches the application');
   assert.ok(r.request,path+' forwards its own copy of the headers');assert.deepEqual(identity(r),[],path+' '+JSON.stringify(values));
   assert.equal(r.request.headers.get('host'),options?.host||'office.localalike.com','other headers are kept');
  }
  // Mixed case and the fourth header are dropped too.
  const mixed=ask('/api/me',{headers:{'OAI-Authenticated-User-Email':'bass@localalike.com','oai-authenticated-anything':'1',cookie:'a=b'}});
  assert.deepEqual(identity(mixed),[]);assert.equal(mixed.request.headers.get('cookie'),'a=b');
 }
 // A request without those headers is passed on exactly as before.
 assert.equal(ask('/api/me',{headers:{}}).request,undefined);
 // Allowed: on the runtime named "sites" the platform's headers pass.
 for(const key of Object.keys(penv))delete penv[key];penv.PLANNER_RUNTIME='sites';
 assert.equal(ask('/api/me').request,undefined,'the request is passed on unchanged');
 assert.equal(ask('/studio').request.headers.get('oai-authenticated-user-email'),'bass@localalike.com');

 // 3. Production names its runtime, and it is not "sites"; the local legacy preview is the only place that opts in.
 const web=fs.readFileSync('cloudflare/wrangler.web.jsonc','utf8');assert.match(web,/"PLANNER_RUNTIME":\s*"vercel"/);assert.doesNotMatch(web,/"sites"/);
 assert.match(JSON.parse(fs.readFileSync('package.json','utf8')).scripts['start:legacy'],/--var PLANNER_RUNTIME:sites/);
 assert.match(fs.readFileSync('vite.config.ts','utf8'),/command === "serve" \? \{ \.\.\.localBindingConfig, vars: \{ PLANNER_RUNTIME: "sites" \} \}/);
 console.log('PASS Sites identity headers: ignored and dropped unless the runtime is named "sites"; sessions unaffected');
})().catch(error=>{console.error(error);process.exitCode=1;});
