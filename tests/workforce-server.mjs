// Real production server auth boundary; no live database or Planner credentials.
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {createServer as httpServer} from 'node:http';
import {encode} from 'next-auth/jwt';
let sourceRequests=0;
// A canary endpoint: retired connection settings must never be contacted.
const source=httpServer((_req,res)=>{sourceRequests++;res.statusCode=500;res.end('Retired source must not be contacted');});
source.listen(0,'127.0.0.1');await once(source,'listening');
const sourceUrl='http://127.0.0.1:'+source.address().port,secret=randomBytes(48).toString('base64url');
const allocation=createServer();allocation.listen(0,'127.0.0.1');await once(allocation,'listening');const port=allocation.address().port;await new Promise(r=>allocation.close(r));
const origin=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(port)],{env:{...process.env,PLANNER_RUNTIME:'vercel',AUTH_URL:origin.replace('http:','https:'),PLANNER_WRITE_URL:sourceUrl,PLANNER_WRITE_SECRET:'test-only',MARKETING_STORAGE_PROVIDER:'supabase',SALES_DATABASE_URL:'',AUTH_SECRET:secret,AUTH_GOOGLE_ID:'test-only',AUTH_GOOGLE_SECRET:'test-only'},stdio:'ignore'});
const exited=once(child,'exit');
try{
 let ready=false;for(let i=0;i<100;i++){try{await fetch(origin+'/api/auth/providers');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
 for(const headers of [{},{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'bass@localalike.com'}]){
 assert.equal((await fetch(origin+'/api/company?module=expenses',{headers})).status,401);
 const companyMcp=await (await fetch(origin+'/mcp',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({id:99,method:'tools/call',params:{name:'read_company_workspace',arguments:{module:'expenses'}}})})).json();assert.equal(companyMcp.result.isError,true);assert.match(companyMcp.result.content[0].text,/Sign in/);
 assert.equal((await fetch(origin+'/api/workforce/questions',{headers})).status,401);assert.equal((await fetch(origin+'/api/workforce/questions',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({action:'answer'})})).status,401);assert.equal((await fetch(origin+'/api/workforce',{headers})).status,401);assert.equal((await fetch(origin+'/api/workforce?activity=1',{headers})).status,401);
 assert.equal((await fetch(origin+'/api/task-notifications',{headers})).status,401);assert.equal((await fetch(origin+'/api/workforce/help?q=TEST',{headers})).status,401);
 assert.equal((await fetch(origin+'/api/workforce',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({action:'approve',id:'invented'})})).status,401);
 const mcp=await (await fetch(origin+'/mcp',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'read_ai_workforce',arguments:{}}})})).json();assert.equal(mcp.result.isError,true);assert.match(mcp.result.content[0].text,/Sign in/);
 }
 const listed=await (await fetch(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:2,method:'tools/list'})})).json();assert.deepEqual(listed.result.tools.map(t=>t.name),['read_company_workspace','read_ai_workforce','return_ai_workforce_work','read_delegated_work','remind_delegated_work','sync_approved_meta_kpis']);
 for(const name of ['read_delegated_work','remind_delegated_work']){const response=await fetch(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:20,method:'tools/call',params:{name,arguments:{id:'TASK-synthetic',action:'approve',expectedRevision:1,mutationId:'synthetic-untrusted'}}})});const body=await response.json();assert.equal(body.result.isError,true);assert.match(body.result.content[0].text,/Sign in|access|unavailable/i);}
 const denied=await (await fetch(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:3,method:'tools/call',params:{name:'return_ai_workforce_work',arguments:{action:'approve'}}})})).json();assert.equal(denied.result.isError,true);assert.match(denied.result.content[0].text,/cannot approve/);
 const cookieName='__Secure-authjs.session-token',cookie=cookieName+'='+await encode({token:{email:'bass@localalike.com',sub:'test-owner',name:'TEST ONLY'},secret,salt:cookieName,maxAge:60});
 const assignment={action:'assign',requestId:'test-lost-confirmation',profile:'social',title:'TEST ONLY caption',brief:'Return copy, do not publish.',parentSource:'Project',parentId:'TEST-P1',assignee:'Test member'};
 const signedHeaders={cookie,'Content-Type':'application/json'};
 assert.equal((await fetch(origin+'/api/workforce',{method:'POST',headers:{...signedHeaders,origin:'https://other.invalid'},body:JSON.stringify(assignment)})).status,403);
 const uncertain=await fetch(origin+'/api/workforce',{method:'POST',headers:signedHeaders,body:JSON.stringify(assignment)});assert.equal(uncertain.status,502,'unconfirmed writes must remain retryable');
 const retry=await fetch(origin+'/api/workforce',{method:'POST',headers:signedHeaders,body:JSON.stringify(assignment)});assert.equal(retry.status,502,'Unavailable database stays unavailable on retry, without reconnecting the retired source');
 const readback=await fetch(origin+'/api/workforce',{headers:{cookie}});assert.equal(readback.status,502);assert.equal((await readback.json()).tasks,undefined);
 const help=await fetch(origin+'/api/workforce/help?q=publish',{headers:{cookie}});assert.equal(help.status,200);assert.equal(help.headers.get('cache-control'),'no-store');const found=await help.json();assert.equal(found.sourceAvailable,false);assert.deepEqual(found.records,[]);assert.ok(found.guides.length>0);assert.equal((await fetch(origin+'/api/workforce/help?q='+encodeURIComponent('x'.repeat(101)),{headers:{cookie}})).status,400);
 const snapshot=await fetch(origin+'/api/workforce?activity=1',{headers:{cookie}});assert.equal(snapshot.status,502);const compact=await snapshot.json();assert.equal(compact.tasks,undefined);assert.equal(compact.contacts,undefined);assert.equal(compact.parents,undefined);
 const notices=await fetch(origin+'/api/task-notifications?email=another@example.invalid',{headers:{cookie}});assert.equal(notices.status,502);assert.equal((await notices.json()).notices,undefined);

 assert.equal(sourceRequests,0,'Retired Sheet credentials/URL cannot reactivate the old connection');
 console.log('PASS production HTTP database outages fail closed for retries, reads, help and notifications; retired connection canary received no requests. Native lifecycle/replay remains covered by the database and journal suites.');
 console.log('PASS real-server workforce GET/POST and MCP reject missing/forged identity; existing KPI tool retained; agent tool cannot approve.');
}finally{if(child.exitCode===null)child.kill('SIGTERM');await exited;await new Promise(r=>source.close(r));}
