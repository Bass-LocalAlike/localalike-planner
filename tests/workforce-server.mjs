// Real production server auth boundary; no live database or Planner credentials.
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {createServer as httpServer} from 'node:http';
import {encode} from 'next-auth/jwt';
const taskFields=['Task Description','Task Brief','Assigned To','Related Record Type','Content Reference / Planner Row','Remarks','Deadline','Status'];
const table={sheet:'Tracker',schema:{headers:taskFields,fields:taskFields.map(name=>({name,editable:true,options:name==='Status'?['Not Started']:undefined}))},rows:[]};
let sourceWrites=0,sourceUnavailable=false;
const source=httpServer(async(req,res)=>{let raw='';for await(const part of req)raw+=part;const b=JSON.parse(raw);let result;
 if(b.action==='v4.studio'&&sourceUnavailable){res.statusCode=503;res.end(JSON.stringify({error:'Synthetic outage'}));return;}
 if(b.action==='v4.studio')result={ok:true,tables:Object.fromEntries(b.sheets.map(name=>[name,name==='Tracker'?table:{sheet:name,schema:{headers:['Project Name','Project Type'],fields:[]},rows:name==='Project'?[{id:'TEST-P1',row:2,values:['TEST ONLY','Project']}]:[]}]))};
 else if(b.action==='v4.teamDirectory')result={ok:true,people:[{id:'TEST-M1',row:2,name:'Test member',email:'bass@localalike.com',status:'Active'}]};
 else if(b.action==='v3.readRecords')result={ok:true,headers:['Display Name'],rows:[{values:['Test member']}]};
 else if(b.action==='v4.writeRecord'){sourceWrites++;const row={id:'TEST-T1',row:2,values:taskFields.map(name=>b.changes[name]||'')};table.rows.push(row);req.socket.destroy();return;}
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));});
source.listen(0,'127.0.0.1');await once(source,'listening');
const sourceUrl='http://127.0.0.1:'+source.address().port,secret=randomBytes(48).toString('base64url');
const allocation=createServer();allocation.listen(0,'127.0.0.1');await once(allocation,'listening');const port=allocation.address().port;await new Promise(r=>allocation.close(r));
const origin=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(port)],{env:{...process.env,PLANNER_RUNTIME:'vercel',AUTH_URL:origin.replace('http:','https:'),PLANNER_WRITE_URL:sourceUrl,PLANNER_WRITE_SECRET:'test-only',AUTH_SECRET:secret,AUTH_GOOGLE_ID:'test-only',AUTH_GOOGLE_SECRET:'test-only'},stdio:'ignore'});
const exited=once(child,'exit');
try{
 let ready=false;for(let i=0;i<100;i++){try{await fetch(origin+'/api/auth/providers');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
 for(const headers of [{},{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'bass@localalike.com'}]){
 assert.equal((await fetch(origin+'/api/company?module=expenses',{headers})).status,401);
 const companyMcp=await (await fetch(origin+'/mcp',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({id:99,method:'tools/call',params:{name:'read_company_workspace',arguments:{module:'expenses'}}})})).json();assert.equal(companyMcp.result.isError,true);assert.match(companyMcp.result.content[0].text,/Sign in/);
 assert.equal((await fetch(origin+'/api/workforce',{headers})).status,401);assert.equal((await fetch(origin+'/api/workforce?activity=1',{headers})).status,401);
 assert.equal((await fetch(origin+'/api/task-notifications',{headers})).status,401);assert.equal((await fetch(origin+'/api/workforce/help?q=TEST',{headers})).status,401);
 assert.equal((await fetch(origin+'/api/workforce',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({action:'approve',id:'invented'})})).status,401);
 const mcp=await (await fetch(origin+'/mcp',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'read_ai_workforce',arguments:{}}})})).json();assert.equal(mcp.result.isError,true);assert.match(mcp.result.content[0].text,/Sign in/);
 }
 const listed=await (await fetch(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:2,method:'tools/list'})})).json();assert.deepEqual(listed.result.tools.map(t=>t.name),['read_company_workspace','read_ai_workforce','return_ai_workforce_work','sync_approved_meta_kpis']);
 const denied=await (await fetch(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:3,method:'tools/call',params:{name:'return_ai_workforce_work',arguments:{action:'approve'}}})})).json();assert.equal(denied.result.isError,true);assert.match(denied.result.content[0].text,/cannot approve/);
 const cookieName='__Secure-authjs.session-token',cookie=cookieName+'='+await encode({token:{email:'bass@localalike.com',sub:'test-owner',name:'TEST ONLY'},secret,salt:cookieName,maxAge:60});
 const assignment={action:'assign',requestId:'test-lost-confirmation',profile:'social',title:'TEST ONLY caption',brief:'Return copy, do not publish.',parentSource:'Project',parentId:'TEST-P1',assignee:'Test member'};
 const signedHeaders={cookie,'Content-Type':'application/json'};
 assert.equal((await fetch(origin+'/api/workforce',{method:'POST',headers:{...signedHeaders,origin:'https://other.invalid'},body:JSON.stringify(assignment)})).status,403);
 const uncertain=await fetch(origin+'/api/workforce',{method:'POST',headers:signedHeaders,body:JSON.stringify(assignment)});assert.equal(uncertain.status,502,'unconfirmed writes must remain retryable');
 const retry=await fetch(origin+'/api/workforce',{method:'POST',headers:signedHeaders,body:JSON.stringify(assignment)});assert.equal(retry.status,200);assert.equal((await retry.json()).id,'TEST-T1');assert.equal(sourceWrites,1,'same request after lost acknowledgement cannot recreate the task');
 const readback=await fetch(origin+'/api/workforce',{headers:{cookie}});assert.equal(readback.status,200);assert.equal((await readback.json()).tasks.length,1);
 const help=await fetch(origin+'/api/workforce/help?q=TEST',{headers:{cookie}});assert.equal(help.status,200);assert.equal(help.headers.get('cache-control'),'no-store');const found=await help.json();assert.equal(found.sourceAvailable,true);assert.ok(found.records.some(r=>r.id==='TEST-P1'));assert.equal(found.records.some(r=>'raw' in r||'assignment' in r||'brief' in r),false);assert.equal((await fetch(origin+'/api/workforce/help?q='+encodeURIComponent('x'.repeat(101)),{headers:{cookie}})).status,400);
 sourceUnavailable=true;const unavailable=await fetch(origin+'/api/workforce/help?q=publish',{headers:{cookie}});assert.equal(unavailable.status,200);const unavailableHelp=await unavailable.json();assert.equal(unavailableHelp.sourceAvailable,false);assert.deepEqual(unavailableHelp.records,[]);assert.ok(unavailableHelp.guides.length>0);sourceUnavailable=false;
 const snapshot=await fetch(origin+'/api/workforce?activity=1',{headers:{cookie}});assert.equal(snapshot.status,200);assert.equal(snapshot.headers.get('cache-control'),'no-store');const compact=await snapshot.json();assert.equal(compact.tasks.length,1);assert.equal(compact.contacts,undefined);assert.equal(compact.parents,undefined);assert.ok(compact.observedAt);
 const notices=await fetch(origin+'/api/task-notifications?email=another@example.invalid',{headers:{cookie}});assert.equal(notices.status,200);assert.equal(notices.headers.get('cache-control'),'no-store');assert.deepEqual((await notices.json()).notices.map(n=>n.taskId),['TEST-T1'],'recipient comes from authenticated identity, not query input');
 console.log('PASS real-server lost-acknowledgement recovery, source readback and cross-origin rejection. Synthetic backend only.');
 console.log('PASS real-server workforce GET/POST and MCP reject missing/forged identity; existing KPI tool retained; agent tool cannot approve.');
}finally{if(child.exitCode===null)child.kill('SIGTERM');await exited;await new Promise(r=>source.close(r));}
