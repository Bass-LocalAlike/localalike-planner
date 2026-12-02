import assert from 'node:assert/strict';
import {officeRoute,conversationForAgent,DESKS,deskApproach} from '../app/workforce/office-model.ts';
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
