import assert from 'node:assert/strict';
import {floorOpen,floorRoute,floorSegmentOpen,STATIONS,stationApproach,LEADER_HOME} from '../app/workforce/office-spatial.ts';
for(const p of [{x:-10.4,z:10.5},{x:0,z:12.9},{x:0,z:14.7},{x:10.6,z:11.2},{x:9.7,z:9.5},{x:2.6,z:13.5},{x:6.6,z:-10.2}])assert.equal(floorOpen(p),false,'decor furniture and planters must block movement');
assert.equal(floorOpen(LEADER_HOME),true,'Bass review approach stays clear');
for(const [id,home] of Object.entries(STATIONS)){
 const to=stationApproach(home),route=floorRoute(LEADER_HOME,to);
 assert.ok(route.length>1,'review desk must reach '+id);
 assert.ok(Math.hypot(route.at(-1).x-to.x,route.at(-1).z-to.z)<.4,'route must reach '+id);
 for(let i=1;i<route.length;i++)assert.equal(floorSegmentOpen(route[i-1],route[i]),true,'no new furniture corner cuts');
}
console.log('PASS new office areas block furniture interiors while every agent stays reachable from the review desk.');

const {OFFICE_ENTRY}=await import('../lib/workforce/presence.ts');
const visitorStops=[OFFICE_ENTRY,{x:-10.4,z:8.1},{x:-3,z:11.3},OFFICE_ENTRY];
for(let i=1;i<visitorStops.length;i++){const route=floorRoute(visitorStops[i-1],visitorStops[i]);assert.ok(route.length>1,'visitor activity areas remain reachable');assert.ok(Math.hypot(route.at(-1).x-visitorStops[i].x,route.at(-1).z-visitorStops[i].z)<.5,'visitor reaches the actual activity area');}
console.log('PASS human entrance and customer visit route reach the lounge, review space and exit around existing furniture.');

const {DEPARTMENTS}=await import('../app/workforce/office-spatial.ts');
const members=DEPARTMENTS.flatMap(d=>d.agents);
assert.deepEqual([...members].sort(),Object.keys(STATIONS).sort(),'every existing agent belongs to exactly one visual department');
for(const department of DEPARTMENTS)for(const id of department.agents){const p=STATIONS[id];assert.ok(Math.hypot((p.x-department.centre.x)/department.radius.x,(p.z-department.centre.z)/department.radius.z)<1.05,id+' stays within its department floor');}
for(const [id,home] of Object.entries(STATIONS)){assert.ok(floorOpen(home,['chair-'+id]),id+' home never overlaps other furniture');for(const d of DEPARTMENTS)for(const other of d.agents)if(other!==id)assert.ok(Math.hypot(home.x-STATIONS[other].x,home.z-STATIONS[other].z)>=4.5,'desks preserve circulation space');}
console.log('PASS visual departments cover existing agents once, retain station clearance and keep every desk within its blended floor.');
