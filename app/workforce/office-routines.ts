import type {OfficeAgent,FloorPoint} from './office-spatial';
export type Routine='greeting'|'typing'|'reading'|'thinking'|'stretch'|'coffee'|'lounge'|'board'|'look';
export const DESTINATIONS:Partial<Record<Routine,{point:FloorPoint;lookAt:FloorPoint}>>={coffee:{point:{x:8.3,z:11.2},lookAt:{x:10.6,z:11.2}},lounge:{point:{x:-10.4,z:8.1},lookAt:{x:-10.4,z:10.5}},board:{point:{x:-.15,z:-6.4},lookAt:{x:-.15,z:-7.4}}};
export const outing=(r:Routine)=>!!DESTINATIONS[r];
export function nextRoutine(id:OfficeAgent,last:Routine,random:()=>number=Math.random):Routine{
 const quiet=id==='fund_outreach'||id==='proposal_fund'||id==='ads';
 const choices:Array<[Routine,number]>=[['look',quiet?35:23],['typing',18],['reading',22],['thinking',12],['stretch',8],['coffee',5],['lounge',quiet?5:2],['board',id==='research'||id==='marketing_project'?8:3]];
 const filtered=choices.filter(([r])=>r!==last),sum=filtered.reduce((n,[,w])=>n+w,0);let value=random()*sum;for(const [r,w] of filtered){value-=w;if(value<=0)return r;}return 'look';
}
/** Stagger first visits; a due visit is scheduled independently of random desk poses. */
export const firstOuting=(index:number)=>10+Math.max(0,index)*4;
export const outingDelay=(random:()=>number=Math.random)=>35+random()*35;
export function outingChoices(id:OfficeAgent,last:Routine):Routine[]{const preferred:Routine[]=id==='research'||id==='marketing_project'?['board','coffee','lounge']:id==='fund_outreach'||id==='proposal_fund'?['lounge','coffee','board']:['coffee','board','lounge'];return [...preferred.filter(r=>r!==last),...preferred.filter(r=>r===last)];}
export const breakDuration=(random:()=>number=Math.random)=>10+random()*15;
export type ContactStage='reach'|'lift'|'hold'|'lower'|'release'|'done';
export type Contact={stage:ContactStage;age:number;held:boolean};
export function contactStep(c:Contact,dt:number,touching:boolean,interrupted=false):Contact{
 let next={...c,age:c.age+dt};
 if(interrupted){if(c.held&&c.stage!=='lower'&&c.stage!=='release')return {stage:'lower',age:0,held:true};if(!c.held&&c.stage!=='release')return {stage:'done',age:0,held:false};}
 if(c.stage==='reach'&&touching)return {stage:'lift',age:0,held:true};
 if(c.stage==='lift'&&next.age>=1)return {stage:'hold',age:0,held:true};
 if(c.stage==='hold'&&next.age>=1.4)return {stage:'lower',age:0,held:true};
 if(c.stage==='lower'&&touching)return {stage:'release',age:0,held:false};
 if(c.stage==='release'&&next.age>=.3)return {stage:'done',age:0,held:false};
 return next;
}
/** Visual-only reservations; these never write task/meeting/business state. */
export class RoutineReservations{
 private owners=new Map<Routine,string>();
 claim(kind:Routine,id:string){if(!outing(kind))return true;if(this.owners.has(kind)&&this.owners.get(kind)!==id)return false;if(!this.owners.has(kind)&&this.owners.size>=2)return false;this.owners.set(kind,id);return true;}
 release(id:string){for(const [kind,owner] of this.owners)if(owner===id)this.owners.delete(kind);}
 count(){return this.owners.size;}
}
