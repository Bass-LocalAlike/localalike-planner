import assert from 'node:assert/strict';
import {nextRoutine,outingDelay,breakDuration,contactStep,RoutineReservations,DESTINATIONS} from '../app/workforce/office-routines.ts';
import {floorOpen,floorRoute,STATIONS} from '../app/workforce/office-spatial.ts';
assert.equal(outingDelay(()=>0),45);assert.equal(outingDelay(()=>1),120);assert.equal(breakDuration(()=>0),10);assert.equal(breakDuration(()=>1),25);
for(const id of Object.keys(STATIONS))for(let i=0;i<100;i++)assert.notEqual(nextRoutine(id,'coffee',()=>i/100),'coffee','cooldown excludes immediate repeats');
const slots=new RoutineReservations();assert.equal(slots.claim('coffee','a'),true);assert.equal(slots.claim('coffee','b'),false);assert.equal(slots.claim('board','b'),true);assert.equal(slots.claim('lounge','c'),false);slots.release('a');assert.equal(slots.claim('lounge','c'),true);
let c={stage:'reach',age:0,held:false};c=contactStep(c,2,false);assert.equal(c.stage,'reach');c=contactStep(c,.1,true);assert.equal(c.held,true);c=contactStep(c,.1,false,true);assert.equal(c.stage,'lower');assert.equal(c.held,true);c=contactStep(c,2,false,true);assert.equal(c.held,true,'cannot drop a cup before reaching its dock');c=contactStep(c,.1,true,true);assert.equal(c.held,false);c=contactStep(c,.4,true);assert.equal(c.stage,'done');
for(const [kind,destination] of Object.entries(DESTINATIONS)){assert.equal(floorOpen(destination.point),true,kind+' has a clear reserved approach');for(const [id,start] of Object.entries(STATIONS))assert.ok(floorRoute(start,destination.point,['chair-'+id]).length>1,id+' reaches '+kind);}
console.log('PASS weighted cooldowns, normal timing, two-outing/prop reservations, interrupted held-object release and reachable interaction destinations.');
