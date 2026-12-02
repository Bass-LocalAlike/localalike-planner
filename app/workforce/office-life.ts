import {floorRoute,STATIONS,stationApproach,type OfficeAgent,type FloorPoint} from './office-spatial';
import type {OfficeStatus} from './office-status';
/** Decorative life never changes source task status or simulates productive work. */
export const TEA_BREAK_SPOT:FloorPoint={x:-7.2,z:-2.1};
export type AmbientPlan={kind:'tea'|'plant'|'stretch'|'view';point:FloorPoint;lookAt:FloorPoint};
export function ambientPlan(id:OfficeAgent):AmbientPlan{
 if(id==='quality'||id==='proposal_fund'){const side=id==='quality'?-1:1;return {kind:'plant',point:{x:side*7.7,z:-3.3},lookAt:{x:side*9.2,z:-4}};}
 if(id==='research'||id==='join_tour')return {kind:'view',point:{x:0,z:-5.5},lookAt:{x:0,z:-7.4}};
 if(id==='social'||id==='ads'||id==='marketing_project'){const point=stationApproach(STATIONS[id]);return {kind:'stretch',point,lookAt:{x:point.x,z:point.z+2}};}
 return {kind:'tea',point:TEA_BREAK_SPOT,lookAt:{x:-9.1,z:-1.8}};
}
export function canTakeAmbientBreak(enabled:boolean,kind:OfficeStatus['kind']|undefined,quiet:boolean,meeting:boolean,talking:boolean){return enabled&&!quiet&&!meeting&&!talking&&(kind==='idle'||kind==='waiting');}
export function breakRoute(start:FloorPoint,end:FloorPoint,ownChair:string){return floorRoute(start,end,[ownChair]);}
