// Real Next production server; generated test-only key, no Google network login.
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {encode} from 'next-auth/jwt';
import {createServer} from 'node:net';
import {once} from 'node:events';
const allocation=createServer();allocation.listen(0,'127.0.0.1');await once(allocation,'listening');const port=allocation.address().port;await new Promise(r=>allocation.close(r));
const origin=`http://127.0.0.1:${port}`,secret=randomBytes(48).toString('base64url');
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(port)],{env:{...process.env,PLANNER_RUNTIME:'vercel',AUTH_URL:origin.replace('http:','https:'),AUTH_SECRET:secret,AUTH_GOOGLE_ID:'test-only',AUTH_GOOGLE_SECRET:'test-only'},stdio:'ignore'});
const exited=once(child,'exit');
try {
 let ready=false;
 for(let i=0;i<100;i++){try {await fetch(origin+'/api/auth/providers');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}
 assert.ok(ready,'test server starts');
 const providers=await (await fetch(origin+'/api/auth/providers')).json();
 assert.deepEqual(Object.keys(providers),['google']);
 const forged={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'bass@localalike.com'};
 assert.equal((await fetch(origin+'/api/me',{headers:forged})).status,401);
 const cookieName='__Secure-authjs.session-token';
 async function session(email){return `${cookieName}=${await encode({token:{email,sub:'google-test-sub',name:'Test'},secret,salt:cookieName,maxAge:60})}`;}
 const owner=await fetch(origin+'/api/me',{headers:{cookie:await session('bass@localalike.com')}});
 assert.equal(owner.status,200);
 assert.equal((await owner.json()).role,'owner');
 assert.equal((await fetch(origin+'/api/me',{headers:{cookie:await session('unknown@gmail.com')}})).status,401);
 assert.equal((await fetch(origin+'/api/me',{headers:{cookie:`${cookieName}=tampered`}})).status,401);
 const redirect=await fetch(origin+'/signin-with-chatgpt?return_to=https://evil.example',{redirect:'manual'});
 assert.equal(redirect.status,303);
 assert.equal(new URL(redirect.headers.get('location')).searchParams.get('callbackUrl'),'/');
 const logout=await fetch(origin+'/signout-with-chatgpt',{redirect:'manual'});
 assert.equal(logout.status,303);
 assert.equal(new URL(logout.headers.get('location')).pathname,'/api/auth/signout');
 // Without a valid CSRF token a POST cannot start Google authorization.
 const csrf=await fetch(origin+'/api/auth/signin/google',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'callbackUrl=/',redirect:'manual'});
 assert.ok(!csrf.headers.get('location')?.startsWith('https://accounts.google.com'));
 console.log('PASS real-server provider setup, encrypted owner session, unknown/tampered session denial, forged identity denial, safe redirects and CSRF rejection');
} finally {if(child.exitCode===null)child.kill('SIGTERM');await exited;}
