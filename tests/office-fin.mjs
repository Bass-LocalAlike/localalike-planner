import assert from 'node:assert/strict';
import * as T from 'three';
import {FIN_SHOULDER,FIN_CLEAR_RADIUS,finSurfacePoint,DESK_FIN_TARGETS} from '../app/workforce/office-fin.ts';
const profile=[new T.Vector2(0,-.5),new T.Vector2(.055,-.43),new T.Vector2(.1,-.28),new T.Vector2(.115,-.12),new T.Vector2(.075,0),new T.Vector2(0,.025)];
let tested=0;
for(const side of [-1,1]){
 const shoulder=new T.Vector3(side*FIN_SHOULDER.x,FIN_SHOULDER.y,FIN_SHOULDER.z);
 const target=DESK_FIN_TARGETS[side<0?0:1],tip=new T.Vector3(target.x/1.2,.985/1.2-.18,target.z/1.2),delta=tip.clone().sub(shoulder);
 const goal=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,-1,0),delta.clone().normalize());
 for(let frame=0;frame<=20;frame++){
  const q=new T.Quaternion().setFromEuler(new T.Euler(-.2,0,side*.28)).slerp(goal,frame/20),matrix=new T.Matrix4().compose(shoulder,q,new T.Vector3(1,T.MathUtils.lerp(1,delta.length()/.5,frame/20),.48));
  const geometry=new T.LatheGeometry(profile,24),positions=geometry.getAttribute('position'),safe=[];
  for(let i=0;i<positions.count;i++){const p=new T.Vector3().fromBufferAttribute(positions,i).applyMatrix4(matrix),r=finSurfacePoint(p.x,p.y,p.z,side);if(r.y>=.28&&r.y<=1.13)assert.ok(Math.hypot(r.x,r.z)>=FIN_CLEAR_RADIUS-1e-7,'fin surface stays outside torso envelope');safe.push(new T.Vector3(r.x,r.y,r.z));tested++;}
  const index=geometry.getIndex();for(let i=0;i<index.count;i+=3){const p=safe[index.getX(i)].clone().add(safe[index.getX(i+1)]).add(safe[index.getX(i+2)]).divideScalar(3);if(p.y>.3&&p.y<1.1)assert.ok(Math.hypot(p.x,p.z)>.35,'triangle faces stay clear of the widest torso throughout the reach');}
  geometry.dispose();
 }
 const contact=finSurfacePoint(tip.x,tip.y,tip.z,side);assert.ok(new T.Vector3(contact.x,contact.y,contact.z).distanceTo(tip)<1e-9,'keyboard contact tips remain at their real target');
}
assert.equal(finSurfacePoint(.01,1.4,.01,1).y,1.4,'overhead pointing is not restricted by a torso envelope');
assert.ok(Number.isFinite(finSurfacePoint(0,.8,0,1).x),'degenerate inward reach stays finite');
console.log('PASS '+tested+' fin vertices and reach-transition faces stay outside the torso while actual keyboard tips remain on target.');
