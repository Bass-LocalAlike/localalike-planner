import type {ProfileId} from '../../lib/workforce/model';
export type FloorPoint={x:number;z:number};
export type OfficeAgent=Exclude<ProfileId,'video'>;
export const STATIONS:Record<OfficeAgent,FloorPoint>={coordinator:{x:-4.8,z:-3.5},quality:{x:-1.6,z:-3.5},research:{x:1.6,z:-3.5},ads:{x:4.8,z:-3.5},social:{x:-5.3,z:0},join_tour:{x:5.3,z:0},fund_outreach:{x:-5.3,z:3.5},marketing_project:{x:5.3,z:3.5},proposal_fund:{x:0,z:4}};
export const MEETING_SEATS:FloorPoint[]=[{x:-1.4,z:-1.6},{x:0,z:-1.6},{x:1.4,z:-1.6},{x:-1.4,z:1.6},{x:0,z:1.6},{x:1.4,z:1.6},{x:-2.5,z:0},{x:2.5,z:0},{x:2.5,z:1.5}];
/** Real scene footprints, expanded by the leader's radius for collision clearance. */
export const OBSTACLES=[{x:0,z:0,w:4.8,d:2.8},...Object.values(STATIONS).map(p=>({x:p.x,z:p.z+.9,w:2.35,d:1.35}))];
export function floorOpen(p:FloorPoint){return Math.abs(p.x)<=6.45&&p.z>=-4.8&&p.z<=5.05&&!OBSTACLES.some(b=>Math.abs(p.x-b.x)<b.w/2&&Math.abs(p.z-b.z)<b.d/2);}
export function stationApproach(p:FloorPoint):FloorPoint{return{x:p.x+(p.x<-.5?1.15:p.x>.5?-1.15:1.35),z:p.z-.15};}
/** Bounded A* on the room floor. No diagonal corner cutting through furniture. */
export function floorRoute(start:FloorPoint,end:FloorPoint):FloorPoint[]{
 const step=.25,point=(i:number):FloorPoint=>({x:(i%53)*step-6.5,z:Math.floor(i/53)*step-5}),nodes=Array.from({length:53*41},(_,i)=>i).filter(i=>floorOpen(point(i)));
 const nearest=(p:FloorPoint)=>nodes.reduce((a,b)=>Math.hypot(point(a).x-p.x,point(a).z-p.z)<Math.hypot(point(b).x-p.x,point(b).z-p.z)?a:b);
 const a=nearest(start),b=nearest(end),open=new Set([a]),cost=new Map([[a,0]]),from=new Map<number,number>();
 while(open.size){let here=-1,best=Infinity;for(const i of open){const p=point(i),q=point(b),score=cost.get(i)!+Math.hypot(p.x-q.x,p.z-q.z);if(score<best){best=score;here=i;}}
  if(here===b){const result=[point(b)];let n=b;while(from.has(n)){n=from.get(n)!;result.unshift(point(n));}const raw=[start,...result],smooth=[start];let at=0;
   while(at<raw.length-1){let far=at+1;for(let j=at+2;j<raw.length;j++){const distance=Math.hypot(raw[j].x-raw[at].x,raw[j].z-raw[at].z),samples=Math.ceil(distance/.05);let clear=true;for(let k=1;k<=samples;k++){const t=k/samples;if(!floorOpen({x:raw[at].x+(raw[j].x-raw[at].x)*t,z:raw[at].z+(raw[j].z-raw[at].z)*t})){clear=false;break;}}if(clear)far=j;else break;}smooth.push(raw[far]);at=far;}return smooth;}
  open.delete(here);for(const offset of [-53,53,-1,1]){const n=here+offset;if(n<0||n>=53*41||Math.abs(n%53-here%53)>1||!floorOpen(point(n)))continue;const next=cost.get(here)!+step;if(next<(cost.get(n)??Infinity)){from.set(n,here);cost.set(n,next);open.add(n);}}
 }
 return [start];
}
