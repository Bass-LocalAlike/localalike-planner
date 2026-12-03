import assert from 'node:assert/strict';
import {officeRoute,conversationForAgent,agentTaskSections,DESKS,deskApproach} from '../app/workforce/office-model.ts';
for(const a of Object.values(DESKS))for(const b of Object.values(DESKS)){
 const start=deskApproach(a),end=deskApproach(b);
 const route=officeRoute(start,end);assert.deepEqual(route[0],start);
 for(let i=1;i<route.length;i++)for(let j=0;j<=50;j++){const t=j/50,x=route[i-1].x+(route[i].x-route[i-1].x)*t,y=route[i-1].y+(route[i].y-route[i-1].y)*t;assert.ok(!(x>28&&x<75&&y>34&&y<66),'walk must stay around meeting table');}
}
assert.equal(officeRoute({x:20,y:80},{x:50,y:50}).at(-1).y,70);
const tasks=[{id:'A',title:'Standing charter — Ari',assignment:{profile:'coordinator',state:'queued'}},{id:'B',title:'Standing charter — Milo',assignment:{profile:'social',state:'queued'}},{id:'C',title:'Actual social work',assignment:{profile:'social',state:'revision'}},{id:'D',title:'Actual research',assignment:{profile:'research',state:'working'}}];
assert.equal(conversationForAgent(tasks,'social','A').task.id,'C');
assert.deepEqual(conversationForAgent(tasks,'social','A').available.map(t=>t.id),['B','C']);
assert.equal(conversationForAgent(tasks,'social','A','D').task,undefined,'another agent task cannot be selected through a stale target');
assert.equal(conversationForAgent(tasks,'coordinator','A').task.id,'A');
assert.equal(conversationForAgent(tasks,'quality','A').task,undefined,'no task must not silently route to Ari');
console.log('PASS office paths avoid table; agent conversation selection cannot cross-route roles or invent tasks.');

const {STATIONS,stationApproach,floorRoute,floorOpen}=await import('../app/workforce/office-spatial.ts');
for(const a of Object.values(STATIONS))for(const b of Object.values(STATIONS)){
 const from=stationApproach(a),to=stationApproach(b),route=floorRoute(from,to);
 assert.ok(floorOpen(from)&&floorOpen(to),'agent approach must be outside furniture');
 assert.ok(route.length>1,'each workstation must be reachable');
 assert.ok(Math.hypot(route.at(-1).x-to.x,route.at(-1).z-to.z)<.4,'route reaches requested agent');
 for(let i=1;i<route.length;i++)for(let j=0;j<=10;j++){const t=j/10;assert.ok(floorOpen({x:route[i-1].x+(route[i].x-route[i-1].x)*t,z:route[i-1].z+(route[i].z-route[i-1].z)*t}),'3D path must not cross furniture');}
}
const tableRoute=floorRoute({x:-2.8,z:3.3},{x:0,z:0});assert.ok(floorOpen(tableRoute.at(-1)),'clicking the table footprint lands on a walkable edge');
console.log('PASS real 3D workstation paths, bounded floor clicks and table/desk clearance.');

const {MEETING_SEATS,LEADER_HOME}=await import('../app/workforce/office-spatial.ts');
for(const [id,home] of Object.entries(STATIONS))for(let i=0;i<9;i++){
 const ignore=['chair-'+id,'seat-'+i],route=floorRoute(home,MEETING_SEATS[i],ignore);
 assert.ok(route.length>1&&Math.hypot(route.at(-1).x-MEETING_SEATS[i].x,route.at(-1).z-MEETING_SEATS[i].z)<.3,'every agent reaches each assigned meeting seat');
 for(let j=1;j<route.length;j++)for(let n=0;n<=80;n++){const t=n/80;assert.ok(floorOpen({x:route[j-1].x+(route[j].x-route[j-1].x)*t,z:route[j-1].z+(route[j].z-route[j-1].z)*t},ignore),'seating route clears all furniture except its own seat');}
 const back=floorRoute(route.at(-1),home,ignore);assert.ok(Math.hypot(back.at(-1).x-home.x,back.at(-1).z-home.z)<.3,'agent can return to its workstation');
}
assert.ok(floorOpen(LEADER_HOME));
const {officeStatus}=await import('../app/workforce/office-status.ts');
const a={version:1,profile:'social',state:'working',events:[]};
assert.equal(officeStatus([{id:'S',title:'Social task',assignment:a}],true).kind,'idle','historical working is not live execution');
assert.equal(officeStatus([],false).kind,'offline');assert.equal(officeStatus([],true,true).kind,'saving');
const r={id:'R',title:'Review real draft',deadline:'2026-01-01',assignment:{...a,state:'review',deliverable:{at:'2026-01-01T00:00:00Z',text:'Draft',actor:'Test',url:''}}};
const status=officeStatus([r],true,false,Date.parse('2026-01-03T00:00:00Z'));assert.equal(status.kind,'waiting');assert.equal(status.count,1);assert.equal(status.taskId,'R');assert.equal(status.urgent,true);
assert.equal(officeStatus([{id:'B',title:'Blocked',assignment:{...a,state:'blocked',events:[{action:'block',at:'2026-01-01',text:'Missing source',actor:'Test'}]}}],true).detail,'Missing source');
console.log('PASS all assigned meeting seats/returns, chair/plant clearance and evidence-backed office status.');

const {TEA_BREAK_SPOT,canTakeAmbientBreak,breakRoute}=await import('../app/workforce/office-life.ts');
assert.ok(floorOpen(TEA_BREAK_SPOT));
for(const [id,home] of Object.entries(STATIONS)){for(const [start,end] of [[home,TEA_BREAK_SPOT],[TEA_BREAK_SPOT,home]]){const route=breakRoute(start,end,'chair-'+id);assert.ok(route.length>1,id+' has a tea/return path');assert.ok(Math.hypot(route.at(-1).x-end.x,route.at(-1).z-end.z)<.4);for(let i=1;i<route.length;i++)for(let t=0;t<=1;t+=.01)assert.ok(floorOpen({x:route[i-1].x+(route[i].x-route[i-1].x)*t,z:route[i-1].z+(route[i].z-route[i-1].z)*t},['chair-'+id]),id+' tea path clears furniture');}}
for(const state of ['working','thinking','blocked','unknown','offline','meeting','saving','error'])assert.equal(canTakeAmbientBreak(true,state,false,false,false),false);
assert.equal(canTakeAmbientBreak(true,'waiting',false,false,false),true);assert.equal(canTakeAmbientBreak(true,'idle',true,false,false),false);assert.equal(canTakeAmbientBreak(true,'idle',false,true,false),false);assert.equal(canTakeAmbientBreak(true,'idle',false,false,true),false);assert.equal(canTakeAmbientBreak(false,'idle',false,false,false),false);
console.log('PASS decorative tea routes/returns clear all furniture and cannot override live work, quiet mode, meetings or direct conversation.');

const {ambientPlan}=await import('../app/workforce/office-life.ts');
const kinds=new Set();for(const [id,home] of Object.entries(STATIONS)){const plan=ambientPlan(id);kinds.add(plan.kind);assert.ok(floorOpen(plan.point),id+' ambient destination is clear');for(const [a,b] of [[home,plan.point],[plan.point,home]]){const path=breakRoute(a,b,'chair-'+id);assert.ok(path.length>1,id+' ambient route exists');assert.ok(Math.hypot(path.at(-1).x-b.x,path.at(-1).z-b.z)<.4);for(let i=1;i<path.length;i++)for(let t=0;t<=1;t+=.01)assert.ok(floorOpen({x:path[i-1].x+(path[i].x-path[i-1].x)*t,z:path[i-1].z+(path[i].z-path[i-1].z)*t},['chair-'+id]),id+' ambient route clears furniture');}}
assert.deepEqual([...kinds].sort(),['plant','stretch','tea','view']);console.log('PASS four role-specific decorative break plans have clear destinations and sampled outbound/return paths.');

const {floorSegmentOpen}=await import('../app/workforce/office-spatial.ts');
assert.equal(floorSegmentOpen({x:0,z:-5.5},{x:1,z:-6},['chair-research']),false,'a thin research desk corner cannot be skipped');
assert.equal(floorSegmentOpen({x:0,z:-7},{x:0,z:-5.5}),false,'board interior blocks a segment');
assert.equal(floorSegmentOpen({x:-5,z:-2},{x:-5,z:2}),true,'clear aisle remains traversable');
assert.equal(floorSegmentOpen({x:-5,z:-2},{x:-5,z:2},[],[{id:'person',x:-5,z:0,w:2,d:2,radius:1}]),false,'occupied actor circle blocks smoothing');
console.log('PASS exact rectangle/circle segment tests reject the previously missed thin desk corner.');

const {createOfficeTap}=await import('../app/workforce/office-pointer.ts');
const tap=createOfficeTap();tap.down(1,0,0);assert.equal(tap.up(1,2,2),true);tap.down(1,0,0);tap.move(1,20,0);assert.equal(tap.up(1,0,0),false);tap.down(1,0,0);tap.down(2,1,1);assert.equal(tap.up(2,1,1),false);assert.equal(tap.up(1,0,0),false);tap.down(1,0,0);tap.cancel(1);assert.equal(tap.up(1,0,0),false);tap.down(3,4,4);assert.equal(tap.up(3,4,4),true);assert.equal(tap.up(99,0,0),false);console.log('PASS floor tap rejects multi-touch, cancelled contacts, unstarted releases and out-and-back drags; next clean tap recovers.');

const sections=agentTaskSections([...tasks,{id:'E',title:'TEST ONLY — retained',assignment:{profile:'coordinator',state:'queued'}},{id:'F',title:'Approved report',assignment:{profile:'coordinator',state:'approved'}},{id:'G',title:'Group research',assignment:{profile:'coordinator',state:'queued'}},{id:'H',title:'Awaiting approval',assignment:{profile:'coordinator',state:'review'}},{id:'I',title:'Completed task',taskStatus:'Completed',assignment:{profile:'coordinator',state:'working'}}],'coordinator','A');
assert.equal(sections.chat.id,'A');
assert.deepEqual(sections.active.map(t=>t.id),['G','H'],'review is still active work, tests are never active');
assert.deepEqual(sections.history.map(t=>t.id),['E','F','I']);
assert.equal(agentTaskSections(tasks,'quality','A').chat,undefined,'missing charter never routes messages to another role');
console.log('PASS simple chat keeps the charter, separates active/review work, and retains tests/completed records in history.');
const continued=agentTaskSections([{id:'T1',title:'Standing charter — Ari',assignment:{profile:'coordinator',state:'queued',events:[{at:'2026-12-01',text:'First'}]}},{id:'T2',title:'Chat continuation',assignment:{profile:'coordinator',state:'queued',conversationRootId:'T1',events:[{at:'2026-12-02',text:'Second'}]}}],'coordinator','T1');
assert.equal(continued.active.length,0);assert.equal(continued.history.length,0);assert.deepEqual(continued.messages.map(e=>e.text),['First','Second']);

const attentionStatus=officeStatus([r,{id:'Q',title:'Standing charter — Ari',assignment:{...a,events:[{action:'ask',at:'2026-01-01',text:'Confirm the date',actor:'Test',requestId:'Q1'},{action:'ask',at:'2026-01-02',text:'Confirm the owner',actor:'Test',requestId:'Q2'},{action:'answer',at:'2026-01-03',text:'Owner confirmed',actor:'Test',questionRef:'Q2'}]}}],true);
assert.equal(attentionStatus.questionCount,1,'answered questions are absent from question badges');
assert.equal(attentionStatus.reviewCount,1,'review and question badges count independently');
assert.equal(attentionStatus.questionTaskId,'Q','question badge targets the actual saved question task, including charters');
assert.equal(attentionStatus.reviewTaskId,'R','review badge targets the returned report');
console.log('PASS independent office attention counts retain exact question/review targets and exclude resolved questions.');
