// Real production server auth boundary; no live database or Planner credentials.
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {once} from 'node:events';
const allocation=createServer();allocation.listen(0,'127.0.0.1');await once(allocation,'listening');const port=allocation.address().port;await new Promise(r=>allocation.close(r));
const origin=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(port)],{env:{...process.env,PLANNER_RUNTIME:'vercel',AUTH_URL:origin.replace('http:','https:'),AUTH_SECRET:randomBytes(48).toString('base64url'),AUTH_GOOGLE_ID:'test-only',AUTH_GOOGLE_SECRET:'test-only'},stdio:'ignore'});
const exited=once(child,'exit');
try{
 let ready=false;for(let i=0;i<100;i++){try{await fetch(origin+'/api/auth/providers');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
 for(const headers of [{},{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'bass@localalike.com'}]){
 assert.equal((await fetch(origin+'/api/workforce',{headers})).status,401);
 assert.equal((await fetch(origin+'/api/workforce',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({action:'approve',id:'invented'})})).status,401);
 const mcp=await (await fetch(origin+'/mcp',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'read_ai_workforce',arguments:{}}})})).json();assert.equal(mcp.result.isError,true);assert.match(mcp.result.content[0].text,/Sign in/);
 }
 const listed=await (await fetch(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:2,method:'tools/list'})})).json();assert.deepEqual(listed.result.tools.map(t=>t.name),['read_ai_workforce','return_ai_workforce_work','sync_approved_meta_kpis']);
 const denied=await (await fetch(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:3,method:'tools/call',params:{name:'return_ai_workforce_work',arguments:{action:'approve'}}})})).json();assert.equal(denied.result.isError,true);assert.match(denied.result.content[0].text,/cannot approve/);
 console.log('PASS real-server workforce GET/POST and MCP reject missing/forged identity; existing KPI tool retained; agent tool cannot approve.');
}finally{if(child.exitCode===null)child.kill('SIGTERM');await exited;}
