import type {ProfileId} from '../../lib/workforce/model';
export type FloorPoint={x:number;z:number};
export type OfficeAgent=Exclude<ProfileId,'video'>;
/** Shared station coordinates drive desks, avatars, picking and collision routes. */
export const STATIONS:Record<OfficeAgent,FloorPoint>={coordinator:{x:-11,z:-7},quality:{x:-2.55,z:-6},research:{x:2.55,z:-6},ads:{x:10,z:-6},social:{x:10,z:.5},join_tour:{x:10,z:5},marketing_project:{x:5.5,z:6},fund_outreach:{x:-8,z:5},proposal_fund:{x:-6.8,z:0}};
/** Visual departments reflect existing roles; membership does not change work permissions. */
export const DEPARTMENTS:readonly {id:string;name:string;color:string;centre:FloorPoint;radius:FloorPoint;sign:FloorPoint;agents:readonly OfficeAgent[]}[]=[
 {id:'coordination',name:'Coordination',color:'#b2a3c9',centre:{x:-11,z:-6},radius:{x:3.4,z:3.5},sign:{x:-12.8,z:-11.2},agents:['coordinator']},
 {id:'research-quality',name:'Research & Quality',color:'#91b7ad',centre:{x:0,z:-5.5},radius:{x:5,z:3.4},sign:{x:0,z:-11.8},agents:['quality','research']},
 {id:'marketing-growth',name:'Marketing & Growth',color:'#c2a0ae',centre:{x:8.6,z:.4},radius:{x:4.5,z:8},sign:{x:11,z:-11.5},agents:['social','ads','join_tour','marketing_project']},
 {id:'partnerships-funding',name:'Partnerships & Funding',color:'#b9ad8c',centre:{x:-7.6,z:3},radius:{x:4,z:5},sign:{x:-7,z:7.8},agents:['fund_outreach','proposal_fund']},
];

export const MEETING_SEATS:FloorPoint[]=[{x:-1.65,z:-2.25},{x:0,z:-2.25},{x:1.65,z:-2.25},{x:-1.65,z:2.25},{x:0,z:2.25},{x:1.65,z:2.25},{x:-3.25,z:0},{x:3.25,z:0},{x:3.25,z:1.8},{x:-3.25,z:1.8}];
export const LEADER_HOME:FloorPoint={x:0,z:11.3};
export type Footprint={id:string;x:number;z:number;w:number;d:number;radius?:number};
export const OBSTACLES:Footprint[]=[{id:'lounge',x:-10.4,z:10.5,w:5.5,d:3.5},{id:'review-desk',x:0,z:12.9,w:4.8,d:2.3},{id:'review-guests',x:0,z:14.7,w:4,d:2},{id:'coffee',x:10.6,z:11.2,w:4.1,d:2.2},{id:'coffee-lamp',x:12.8,z:11.2,w:1.2,d:1.2},{id:'review-plant',x:2.6,z:13.5,w:1.8,d:1.8},{id:'coffee-stools',x:10.6,z:9.5,w:3.5,d:1.6},...[-6.6,6.6].map(x=>({id:'shelf-'+x,x,z:-10.2,w:4.3,d:1.8})),{id:'table',x:0,z:0,w:6.1,d:3.8},...Object.entries(STATIONS).flatMap(([id,p])=>[{id:'desk-'+id,x:p.x,z:p.z+1.2,w:3.45,d:2.25},{id:'chair-'+id,x:p.x,z:p.z,w:2.02,d:2.02}]),...MEETING_SEATS.map((p,i)=>({id:'seat-'+i,...p,w:2,d:2})),{id:'board',x:0,z:-7.4,w:4,d:1.85},{id:'tea',x:-9.1,z:-1.8,w:2.3,d:2},...[-9.2,9.2].flatMap(x=>[-4,6.6].map(z=>({id:`plant-${x}-${z}`,x,z,w:2.4,d:2.4})))];
export function floorOpen(p:FloorPoint,ignore:readonly string[]=[],extra:readonly Footprint[]=[]){return Math.abs(p.x)<=15&&p.z>=-12&&p.z<=17.5&&![...OBSTACLES,...extra].some(b=>!ignore.includes(b.id)&&(b.radius?Math.hypot(p.x-b.x,p.z-b.z)<b.radius:Math.abs(p.x-b.x)<b.w/2&&Math.abs(p.z-b.z)<b.d/2));}
/** Exact segment/interior intersection avoids corner cuts between sampling points. */
export function floorSegmentOpen(a:FloorPoint,b:FloorPoint,ignore:readonly string[]=[],extra:readonly Footprint[]=[]){
 if(!floorOpen(a,ignore,extra)||!floorOpen(b,ignore,extra))return false;
 const dx=b.x-a.x,dz=b.z-a.z;
 return ![...OBSTACLES,...extra].some(o=>{if(ignore.includes(o.id))return false;
  if(o.radius){const length=dx*dx+dz*dz,t=length?Math.max(0,Math.min(1,((o.x-a.x)*dx+(o.z-a.z)*dz)/length)):0;return Math.hypot(a.x+t*dx-o.x,a.z+t*dz-o.z)<o.radius-1e-7;}
  let lo=0,hi=1;for(const [start,delta,center,half] of [[a.x,dx,o.x,o.w/2-1e-7],[a.z,dz,o.z,o.d/2-1e-7]]){if(Math.abs(delta)<1e-12){if(Math.abs(start-center)>=half)return false;}else{const t1=(center-half-start)/delta,t2=(center+half-start)/delta;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));if(lo>hi)return false;}}return lo<=hi;
 });
}
export function stationApproach(p:FloorPoint):FloorPoint{return{x:p.x+(p.x<-.5?1.85:p.x>.5?-1.85:1.85),z:p.z-.1};}
/** Chairs/desk/table/plant footprints include the actor radius. Only the actor's own seat can be entered. */
export function floorRoute(start:FloorPoint,end:FloorPoint,ignore:readonly string[]=[],extra:readonly Footprint[]=[]):FloorPoint[]{
 const step=.25,cols=121,rows=119,point=(i:number):FloorPoint=>({x:(i%cols)*step-15,z:Math.floor(i/cols)*step-12}),valid=(p:FloorPoint)=>floorOpen(p,ignore,extra),nodes=Array.from({length:cols*rows},(_,i)=>i).filter(i=>valid(point(i)));
 const nearest=(p:FloorPoint)=>nodes.reduce((a,b)=>Math.hypot(point(a).x-p.x,point(a).z-p.z)<Math.hypot(point(b).x-p.x,point(b).z-p.z)?a:b);
 if(!valid(start))return [start];const a=nearest(start),b=nearest(end),open=new Set([a]),cost=new Map([[a,0]]),from=new Map<number,number>();
 while(open.size){let here=-1,best=Infinity;for(const i of open){const p=point(i),q=point(b),score=cost.get(i)!+Math.hypot(p.x-q.x,p.z-q.z);if(score<best){best=score;here=i;}}
  if(here===b){const result=[point(b)];let n=b;while(from.has(n)){n=from.get(n)!;result.unshift(point(n));}const raw=[start,...result],smooth=[start];let at=0;
   while(at<raw.length-1){let far=at+1;for(let j=at+2;j<raw.length;j++){const clear=floorSegmentOpen(raw[at],raw[j],ignore,extra);if(clear)far=j;else break;}smooth.push(raw[far]);at=far;}return smooth;}
  open.delete(here);for(const offset of [-cols,cols,-1,1]){const n=here+offset;if(n<0||n>=cols*rows||Math.abs(n%cols-here%cols)>1||!valid(point(n)))continue;const next=cost.get(here)!+step;if(next<(cost.get(n)??Infinity)){from.set(n,here);cost.set(n,next);open.add(n);}}
 }
 return [start];
}
