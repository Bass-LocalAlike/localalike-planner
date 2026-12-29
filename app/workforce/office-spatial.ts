import type {ProfileId} from '../../lib/workforce/model';
export type FloorPoint={x:number;z:number};
export type OfficeAgent=Exclude<ProfileId,'video'|import('../../lib/workforce/model').SpecialistId>;
import {DEFAULT_LAYOUT,type OfficeLayout} from './office-layout-model';
export const STATIONS=DEFAULT_LAYOUT.stations;
export const DEPARTMENTS=DEFAULT_LAYOUT.rooms.map(r=>({...r,sign:{x:r.centre.x,z:r.centre.z-r.radius.z},agents:Object.keys(DEFAULT_LAYOUT.membership).filter(id=>DEFAULT_LAYOUT.membership[id as OfficeAgent]===r.id) as OfficeAgent[]}));
export const MEETING_SEATS:FloorPoint[]=[{x:-1.65,z:-2.25},{x:0,z:-2.25},{x:1.65,z:-2.25},{x:-1.65,z:2.25},{x:0,z:2.25},{x:1.65,z:2.25},{x:-3.25,z:0},{x:3.25,z:0},{x:3.25,z:1.8},{x:-3.25,z:1.8}];
export const LEADER_HOME:FloorPoint={x:0,z:11.3};
export type Footprint={id:string;x:number;z:number;w:number;d:number;radius?:number};
const BASE_OBSTACLES:Footprint[]=[{id:'lounge',x:-10.4,z:10.5,w:5.5,d:3.5},{id:'review-desk',x:0,z:12.9,w:4.8,d:2.3},{id:'review-guests',x:0,z:14.7,w:4,d:2},{id:'coffee',x:10.6,z:11.2,w:4.1,d:2.2},{id:'coffee-lamp',x:12.8,z:11.2,w:1.2,d:1.2},{id:'review-plant',x:2.6,z:13.5,w:1.8,d:1.8},{id:'coffee-stools',x:10.6,z:9.5,w:3.5,d:1.6},...[-6.6,6.6].map(x=>({id:'shelf-'+x,x,z:-10.2,w:4.3,d:1.8})),{id:'table',x:0,z:0,w:6.1,d:3.8},...Object.entries(STATIONS).flatMap(([id,p])=>[{id:'desk-'+id,x:p.x,z:p.z+1.2,w:3.45,d:2.25},{id:'chair-'+id,x:p.x,z:p.z,w:2.02,d:2.02}]),...MEETING_SEATS.map((p,i)=>({id:'seat-'+i,...p,w:2,d:2})),{id:'board',x:0,z:-7.4,w:4,d:1.85},{id:'tea',x:-9.1,z:-1.8,w:2.3,d:2},...[-9.2,9.2].flatMap(x=>[-4,6.6].map(z=>({id:`plant-${x}-${z}`,x,z,w:2.4,d:2.4})))];
export function createOfficeSpace(layout:OfficeLayout=DEFAULT_LAYOUT){
 const shifted=(p:FloorPoint,id:string)=>({x:p.x+layout.objects[id].x,z:p.z+layout.objects[id].z});
 const stations=layout.stations,meetingSeats=MEETING_SEATS.map(p=>shifted(p,'meeting')),leaderHome=shifted(LEADER_HOME,'review');
 const group=(id:string)=>id.startsWith('seat-')||id==='table'?'meeting':id.startsWith('review-')?'review':id.startsWith('coffee')?'coffee':id==='shelf--6.6'?'shelf-left':id==='shelf-6.6'?'shelf-right':id;
 const OBSTACLES:Footprint[]=BASE_OBSTACLES.filter(o=>!o.id.startsWith('desk-')&&!o.id.startsWith('chair-')).map(o=>({...o,...shifted(o,group(o.id))}));
 for(const [id,p] of Object.entries(stations))OBSTACLES.push({id:'desk-'+id,x:p.x,z:p.z+1.2,w:3.45,d:2.25},{id:'chair-'+id,...p,w:2.02,d:2.02});
 const bounds={left:Math.min(-15,...layout.rooms.map(r=>r.centre.x-r.radius.x-1)),right:Math.max(15,...layout.rooms.map(r=>r.centre.x+r.radius.x+1)),back:Math.min(-12,...layout.rooms.map(r=>r.centre.z-r.radius.z-1)),front:Math.max(17.5,...layout.rooms.map(r=>r.centre.z+r.radius.z+1))};
 for(const o of OBSTACLES){bounds.left=Math.min(bounds.left,o.x-o.w/2-1);bounds.right=Math.max(bounds.right,o.x+o.w/2+1);bounds.back=Math.min(bounds.back,o.z-o.d/2-1);bounds.front=Math.max(bounds.front,o.z+o.d/2+1);}
function floorOpen(p:FloorPoint,ignore:readonly string[]=[],extra:readonly Footprint[]=[]){return p.x>=bounds.left&&p.x<=bounds.right&&p.z>=bounds.back&&p.z<=bounds.front&&![...OBSTACLES,...extra].some(b=>!ignore.includes(b.id)&&(b.radius?Math.hypot(p.x-b.x,p.z-b.z)<b.radius:Math.abs(p.x-b.x)<b.w/2&&Math.abs(p.z-b.z)<b.d/2));}
/** Exact segment/interior intersection avoids corner cuts between sampling points. */
function floorSegmentOpen(a:FloorPoint,b:FloorPoint,ignore:readonly string[]=[],extra:readonly Footprint[]=[]){
 if(!floorOpen(a,ignore,extra)||!floorOpen(b,ignore,extra))return false;
 const dx=b.x-a.x,dz=b.z-a.z;
 return ![...OBSTACLES,...extra].some(o=>{if(ignore.includes(o.id))return false;
  if(o.radius){const length=dx*dx+dz*dz,t=length?Math.max(0,Math.min(1,((o.x-a.x)*dx+(o.z-a.z)*dz)/length)):0;return Math.hypot(a.x+t*dx-o.x,a.z+t*dz-o.z)<o.radius-1e-7;}
  let lo=0,hi=1;for(const [start,delta,center,half] of [[a.x,dx,o.x,o.w/2-1e-7],[a.z,dz,o.z,o.d/2-1e-7]]){if(Math.abs(delta)<1e-12){if(Math.abs(start-center)>=half)return false;}else{const t1=(center-half-start)/delta,t2=(center+half-start)/delta;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));if(lo>hi)return false;}}return lo<=hi;
 });
}
function stationApproach(p:FloorPoint):FloorPoint{return{x:p.x+(p.x<-.5?1.85:p.x>.5?-1.85:1.85),z:p.z-.1};}
/** Chairs/desk/table/plant footprints include the actor radius. Only the actor's own seat can be entered. */
function floorRoute(start:FloorPoint,end:FloorPoint,ignore:readonly string[]=[],extra:readonly Footprint[]=[]):FloorPoint[]{
 const step=.25,cols=Math.ceil((bounds.right-bounds.left)/step)+1,rows=Math.ceil((bounds.front-bounds.back)/step)+1,point=(i:number):FloorPoint=>({x:(i%cols)*step+bounds.left,z:Math.floor(i/cols)*step+bounds.back}),valid=(p:FloorPoint)=>floorOpen(p,ignore,extra),nodes=Array.from({length:cols*rows},(_,i)=>i).filter(i=>valid(point(i)));
 const nearest=(p:FloorPoint)=>nodes.reduce((a,b)=>Math.hypot(point(a).x-p.x,point(a).z-p.z)<Math.hypot(point(b).x-p.x,point(b).z-p.z)?a:b);
 if(!valid(start))return [start];const a=nearest(start),b=nearest(end),open=new Set([a]),cost=new Map([[a,0]]),from=new Map<number,number>();
 while(open.size){let here=-1,best=Infinity;for(const i of open){const p=point(i),q=point(b),score=cost.get(i)!+Math.hypot(p.x-q.x,p.z-q.z);if(score<best){best=score;here=i;}}
  if(here===b){const result=[point(b)];let n=b;while(from.has(n)){n=from.get(n)!;result.unshift(point(n));}const raw=[start,...result],smooth=[start];let at=0;
   while(at<raw.length-1){let far=at+1;for(let j=at+2;j<raw.length;j++){const clear=floorSegmentOpen(raw[at],raw[j],ignore,extra);if(clear)far=j;else break;}smooth.push(raw[far]);at=far;}return smooth;}
  open.delete(here);for(const offset of [-cols,cols,-1,1]){const n=here+offset;if(n<0||n>=cols*rows||Math.abs(n%cols-here%cols)>1||!valid(point(n)))continue;const next=cost.get(here)!+step;if(next<(cost.get(n)??Infinity)){from.set(n,here);cost.set(n,next);open.add(n);}}
 }
 return [start];
}

 return {STATIONS:stations,MEETING_SEATS:meetingSeats,LEADER_HOME:leaderHome,OBSTACLES,bounds,floorOpen,floorSegmentOpen,floorRoute,stationApproach,shifted};
}
const defaultSpace=createOfficeSpace();
export const {OBSTACLES,floorOpen,floorSegmentOpen,floorRoute,stationApproach}=defaultSpace;
