import assert from 'node:assert/strict';
import {floorOpen,floorRoute,floorSegmentOpen,STATIONS,stationApproach,LEADER_HOME} from '../app/workforce/office-spatial.ts';
for(const p of [{x:-7.2,z:9.5},{x:0,z:9.4},{x:0,z:11.2},{x:7.2,z:10},{x:6.3,z:8.3},{x:2.6,z:10},{x:6.6,z:-8.2}])assert.equal(floorOpen(p),false,'decor furniture and planters must block movement');
assert.equal(floorOpen(LEADER_HOME),true,'Bass review approach stays clear');
for(const [id,home] of Object.entries(STATIONS)){
 const to=stationApproach(home),route=floorRoute(LEADER_HOME,to);
 assert.ok(route.length>1,'review desk must reach '+id);
 assert.ok(Math.hypot(route.at(-1).x-to.x,route.at(-1).z-to.z)<.4,'route must reach '+id);
 for(let i=1;i<route.length;i++)assert.equal(floorSegmentOpen(route[i-1],route[i]),true,'no new furniture corner cuts');
}
console.log('PASS new office areas block furniture interiors while every agent stays reachable from the review desk.');
