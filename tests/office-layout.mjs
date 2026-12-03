import assert from 'node:assert/strict';
import {DEFAULT_LAYOUT,copyLayout,parseLayout} from '../app/workforce/office-layout-model.ts';
import {validateOfficeLayout} from '../lib/workforce/office-layout.ts';
import {createOfficeSpace,STATIONS} from '../app/workforce/office-spatial.ts';
assert.deepEqual(validateOfficeLayout(DEFAULT_LAYOUT),DEFAULT_LAYOUT);
assert.equal(DEFAULT_LAYOUT.rooms.length,1);assert.equal(DEFAULT_LAYOUT.rooms[0].name,'Marketing');assert.ok(Object.values(DEFAULT_LAYOUT.membership).every(id=>id==='marketing'));
const grown=copyLayout(DEFAULT_LAYOUT);grown.rooms.push({id:'sales',name:'Sales',color:'#91b7ad',centre:{x:21,z:0},radius:{x:7,z:9}});grown.stations.social={x:21,z:0};grown.membership.social='sales';const valid=validateOfficeLayout(grown),space=createOfficeSpace(valid);assert.ok(space.bounds.right>=29);assert.deepEqual(space.STATIONS.social,{x:21,z:0});assert.deepEqual(STATIONS.social,DEFAULT_LAYOUT.stations.social,'separate offices never mutate shared defaults');
const moved=copyLayout(DEFAULT_LAYOUT);moved.objects['shelf-right'].x=9;moved.rooms[0].radius.x=20;assert.deepEqual(validateOfficeLayout(moved),moved);const movedSpace=createOfficeSpace(moved);assert.equal(movedSpace.OBSTACLES.find(o=>o.id==='shelf-6.6').x,15.6,'collision footprint moves with rendered shelf');
const bad=copyLayout(DEFAULT_LAYOUT);bad.stations.social={...bad.stations.ads};assert.throws(()=>validateOfficeLayout(bad),/walkway/);
const blocked=copyLayout(DEFAULT_LAYOUT);blocked.objects.tea={x:-3.9,z:16.8,roomId:''};assert.throws(()=>validateOfficeLayout(blocked),/entrance/);
for(const change of [x=>x.rooms[0].color='red;invalid',x=>x.stations.social.x=Infinity,x=>x.membership.social='missing',x=>x.rooms.push({...x.rooms[0]}),x=>x.rooms[0].radius.x=200,x=>x.stations.fake={x:1,z:1},x=>x.rooms[0].name='']){const b=copyLayout(DEFAULT_LAYOUT);change(b);assert.throws(()=>parseLayout(b));}
console.log('PASS one Marketing team, future rooms, isolated layouts, moved object collisions, reachable relocated desks, blocked entrance/overlap rejection and untrusted layout limits.');
