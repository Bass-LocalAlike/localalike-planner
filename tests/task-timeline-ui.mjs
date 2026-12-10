import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {executeMarketingAction} from '../lib/marketing/engine.mjs';
import {fixture} from './task-cascade.mjs';
const folder=await fs.mkdtemp(path.join(os.tmpdir(),'task-timeline-'));
const screens='/tmp/localalike-task-timeline';await fs.mkdir(screens,{recursive:true});
let state=fixture(),properties={};state.Tracker.rows[0][11]='Completed';state.Tracker.rows.slice(0,3).forEach(r=>r[2]='');state['Team Directory'].rows.push(['MKT002','Second Person','second@example.com','Second Person','Active']);
const read=()=>({...executeMarketingAction(state,{action:'v4.studio',sheets:['Project','Tracker','Planner']},{properties}).result,permissions:{Project:{view:true,edit:true},Tracker:{view:true,edit:true},Planner:{view:true,edit:true}},currentUser:{email:'example@example.com'},assigneeNames:['Example Person']});
await build({entryPoints:['tests/task-timeline-entry.tsx'],bundle:true,outfile:path.join(folder,'ui.js'),format:'iife',platform:'browser',jsx:'automatic',tsconfig:'tsconfig.json',define:{'process.env.NODE_ENV':'"production"'}});
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://test');
 if(url.pathname==='/api/studio'){res.setHeader('Content-Type','application/json');if(req.method==='POST'){let raw='';for await(const c of req)raw+=c;const b=JSON.parse(raw),out=executeMarketingAction(state,{...b,action:b.order?'v4.moveWorkflowTask':b.placement?'v4.insertWorkflowTask':/completed/i.test(b.changes?.Status||'')?'v4.completeWorkflow':'v4.writeRecord',actorEmail:'example@example.com',taskCompletionAllowed:true},{properties});state=out.state;properties=out.properties;res.end(JSON.stringify(out.result));}else res.end(JSON.stringify(read()));return;}
 if(url.pathname==='/api/work/responsibilities'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({actorEmail:'example@example.com',followup:null}));return;}
 if(url.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{}');return;}
 if(url.pathname==='/ui.js'||url.pathname==='/ui.css'){res.setHeader('Content-Type',url.pathname.endsWith('js')?'text/javascript':'text/css');res.end(await fs.readFile(path.join(folder,url.pathname.slice(1))));return;}
 if(url.pathname.startsWith('/css/')){res.setHeader('Content-Type','text/css');res.end(await fs.readFile(path.join('.next/static/css',url.pathname.slice(5))));return;}
 const css=(await fs.readdir('.next/static/css')).filter(f=>f.endsWith('.css')).map(f=>`<link rel="stylesheet" href="/css/${f}">`).join('');res.end(`<!doctype html><html><head>${css}<link rel="stylesheet" href="/ui.css"></head><body><div id="root"></div><script src="/ui.js"></script></body></html>`);
 }catch(e){res.statusCode=500;res.end(JSON.stringify({error:e.message}));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1080}}),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());const root=`http://127.0.0.1:${server.address().port}`;
 await page.goto(root);await page.getByRole('article',{name:'Task T003',exact:true}).waitFor();
 assert.equal(await page.locator('[data-flow=done]').count(),1);assert.equal(await page.locator('[data-flow=blocked]').count(),1);
 await page.getByRole('navigation',{name:'Task sections',exact:true}).getByRole('button',{name:'My follow-up',exact:true}).click();await page.getByText('Your schedule is private to your account. Following up does not complete the original work.',{exact:true}).waitFor();assert.equal(await page.getByRole('article',{name:'Task T003',exact:true}).isVisible(),false);await page.getByRole('navigation',{name:'Task sections',exact:true}).getByRole('button',{name:'Linked tasks',exact:true}).click();
 assert.equal(await page.getByText('Set workflow order',{exact:true}).count(),0);assert.equal(await page.locator('[aria-label="Task T003"] .task-timeline-number').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(0, 102, 204)');
 const gap=page.locator('.content-task-insert').nth(1),button=page.getByRole('button',{name:'Insert task at position 2',exact:true});
 assert.equal(await button.evaluate(e=>getComputedStyle(e).opacity),'0');await gap.hover();await page.waitForTimeout(200);assert.equal(await button.evaluate(e=>getComputedStyle(e).opacity),'1');
 await button.focus();await page.mouse.move(0,0);assert.equal(await button.evaluate(e=>getComputedStyle(e).opacity),'1');await button.click();
 const dialog=page.getByRole('dialog').last();await dialog.getByLabel('Task Description',{exact:true}).fill('Inserted between completed and ready');
 await dialog.getByLabel(/^Assigned To/).selectOption('Example Person');
 await dialog.getByRole('button',{name:'Save Changes',exact:true}).click();
 await page.locator('.task-timeline-title').filter({hasText:'Inserted between completed and ready'}).waitFor();assert.equal(await page.getByRole('dialog').count(),1);
 const tasks=state.Tracker.rows.filter(r=>r[1]==='PRJ001').sort((a,b)=>Number(a[2])-Number(b[2]));assert.deepEqual(tasks.map(r=>r[4]),['Task T001','Inserted between completed and ready','Task T002','Task T003']);
 await page.getByLabel('Assigned to for T002',{exact:true}).selectOption('Second Person');await page.waitForFunction(()=>document.querySelector('[aria-label="Assigned to for T002"]')?.value==='Second Person');
 await page.getByLabel('Deadline for T002',{exact:true}).fill('2026-12-31');await page.getByLabel('Deadline for T002',{exact:true}).press('Enter');await page.waitForFunction(()=>document.querySelector('[aria-label="Deadline for T002"]')?.value==='2026-12-31');
 await page.getByRole('article',{name:'Task T002',exact:true}).locator('.task-timeline-title').dragTo(page.getByRole('article',{name:'Task T001',exact:true}).locator('.task-timeline-title'));await page.waitForFunction(()=>document.querySelector('.task-timeline-card')?.getAttribute('aria-label')==='Task T002');
 await page.getByRole('article',{name:'Task T002',exact:true}).press('Alt+ArrowDown');await page.waitForFunction(()=>document.querySelector('.task-timeline-card')?.getAttribute('aria-label')==='Task T001');
 assert.equal(state.Tracker.rows.find(r=>r[0]==='T002')[7],'Second Person');assert.equal(state.Tracker.rows.find(r=>r[0]==='T002')[10].$date.slice(0,10),'2026-12-31');
 assert.equal(await page.getByRole('button',{name:/Move earlier|Move later/}).count(),0);
 const controlBoxes=await Promise.all(['Assigned to for T002','Deadline for T002','Status for T002'].map(name=>page.getByLabel(name,{exact:true}).boundingBox()));assert.ok(controlBoxes.every(b=>Math.abs(b.y+b.height-controlBoxes[0].y-controlBoxes[0].height)<2),'assignee, date and status share one bottom edge');const completedOwner=await page.getByLabel('Assigned to for T001',{exact:true}).boundingBox();assert.ok(Math.abs(completedOwner.x-controlBoxes[0].x)<2,'completed and unfinished columns align');
 await page.screenshot({path:path.join(screens,'desktop.png')});
 await page.getByRole('button',{name:'Complete task T003',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('[data-flow=done]').length===4);assert.equal(state.Tracker.rows.find(r=>r[0]==='T004')[11],'Not Started');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await button.evaluate(e=>getComputedStyle(e).opacity),'1');await page.screenshot({path:path.join(screens,'mobile.png')});
 await page.evaluate(()=>document.documentElement.classList.add('dark'));await page.screenshot({path:path.join(screens,'dark.png')});
 await page.goto(root+'/?guest');await page.getByRole('article',{name:'Task T003',exact:true}).waitFor();assert.equal(await page.locator('.content-task-insert').count(),0);assert.equal(await page.getByRole('button',{name:'Complete task T003',exact:true}).isDisabled(),true);assert.equal(await page.getByLabel('Status for T003').isDisabled(),true);assert.equal(await page.getByLabel('Assigned to for T003').count(),0);assert.equal(await page.getByRole('article',{name:'Task T003',exact:true}).getAttribute('draggable'),'false');assert.equal(await page.getByRole('navigation',{name:'Task sections',exact:true}).count(),0);assert.equal(await page.locator('.work-followup-panel').count(),0);assert.deepEqual(errors,[]);
 state=fixture();state.Planner.rows.push(['2026-12-10','CONTENT-TEST','','Not Started','','','Instagram','Video','Content test','','','','','','','','','','','','']);for(const row of state.Tracker.rows.slice(0,3)){row[1]='CONTENT-TEST';row[6]='Content';row[2]='';}
 await page.setViewportSize({width:1440,height:1080});await page.goto(root+'/?content');await page.getByRole('tab',{name:/Tasks/}).click();await page.getByRole('article',{name:'Task T003',exact:true}).waitFor();assert.equal(await page.getByText('Set workflow order',{exact:true}).count(),0);assert.equal(await page.locator('[aria-label="Task T003"] .task-timeline-number').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(0, 102, 204)');await page.getByRole('navigation',{name:'Task sections',exact:true}).getByRole('button',{name:'My follow-up',exact:true}).click();await page.getByText('Your schedule is private to your account. Following up does not complete the original work.',{exact:true}).waitFor();await page.getByRole('navigation',{name:'Task sections',exact:true}).getByRole('button',{name:'Linked tasks',exact:true}).click();await page.screenshot({path:path.join(screens,'content-desktop.png')});assert.deepEqual(errors,[]);
 console.log('PASS real-browser task timeline: hover, keyboard, exact-position save, cascade, unrelated tasks, mobile, dark and shared read-only. Screenshots: '+screens);
}finally{await browser.close();await new Promise(r=>server.close(r));await fs.rm(folder,{recursive:true,force:true});}
