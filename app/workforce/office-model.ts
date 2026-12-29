import {historical,oldTest} from '../../lib/workforce/work-status';
import type {ProfileId} from '@/lib/workforce/model';
import {isRoutineTask} from '../../lib/workforce/review';
export type Point={x:number;y:number};
export const DESKS:Record<Exclude<ProfileId,'video'|import('../../lib/workforce/model').SpecialistId>,Point>={coordinator:{x:17,y:25},social:{x:14,y:49},quality:{x:37,y:20},research:{x:60,y:20},ads:{x:80,y:26},join_tour:{x:87,y:44},marketing_project:{x:87,y:64},fund_outreach:{x:48,y:81},proposal_fund:{x:72,y:80}};
/** Route around the meeting table instead of walking through its centre. Coordinates are room percentages. */
export function officeRoute(start:Point,end:Point):Point[]{
 const safe={x:Math.max(5,Math.min(95,end.x)),y:Math.max(12,Math.min(94,end.y))};
 if(safe.x>28&&safe.x<75&&safe.y>34&&safe.y<66)safe.y=70;
 const startSide=start.x<50?23:78,endSide=safe.x<50?23:78;
 const route=[start];
 if(start.y<66){route.push({x:startSide,y:start.y});if(safe.y>=66||startSide!==endSide)route.push({x:startSide,y:70});}
 if(safe.y<66){if(start.y>=66||startSide!==endSide)route.push({x:endSide,y:Math.max(70,start.y)});route.push({x:endSide,y:safe.y});}
 route.push(safe);return route.filter((p,i,a)=>!i||Math.hypot(p.x-a[i-1].x,p.y-a[i-1].y)>.5);
}

export function conversationForAgent<T extends {id:string;title:string;assignment:import('@/lib/workforce/model').Assignment}>(tasks:T[],profile:ProfileId,controlTaskId?:string,target=''){
 const available=tasks.filter(t=>t.assignment.profile===profile);
 const defaultTask=(profile==='coordinator'?available.find(t=>t.id===controlTaskId):undefined)||available.find(t=>t.assignment.state!=='approved'&&!isRoutineTask(t))||available.find(t=>t.assignment.state!=='approved')||available[0];
 return {available,task:available.find(t=>t.id===(target||defaultTask?.id))};
}

export function deskApproach(p:Point):Point{return{x:p.x>=75?Math.max(78,p.x-6):p.x<=28?Math.min(23,p.x+6):p.x+(p.x<50?6:-6),y:Math.min(92,p.y+10)};}

/** Separate saved work without deleting records or treating review as completion. */
export function agentTaskSections<T extends {id:string;title:string;taskStatus?:string;assignment:import('@/lib/workforce/model').Assignment}>(tasks:T[], profile:ProfileId, controlTaskId?:string){
 const available=tasks.filter(t=>t.assignment.profile===profile);
 const chat=available.find(t=>t.id===controlTaskId)||available.find(t=>/^Standing (?:charter|duty)\b/i.test(t.title));
 const history=available.filter(t=>t!==chat&&!t.assignment.conversationRootId&&(oldTest(t)||historical(t)));
 const active=available.filter(t=>t!==chat&&!t.assignment.conversationRootId&&!history.includes(t)&&!/^Standing (?:charter|duty)\b/i.test(t.title));
 const messages=available.filter(t=>t===chat||t.assignment.conversationRootId===chat?.id&&!!chat).flatMap(t=>(t.assignment.events||[]).map(event=>({...event,taskId:t.id}))).sort((a,b)=>a.at.localeCompare(b.at));
 return {chat,active,history,messages};
}
