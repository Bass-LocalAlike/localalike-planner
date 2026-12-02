import {floorRoute,type FloorPoint} from './office-spatial';
import type {OfficeStatus} from './office-status';
/** Decorative life never changes source task status or simulates productive work. */
export const TEA_BREAK_SPOT:FloorPoint={x:-7.2,z:-2.1};
export function canTakeAmbientBreak(enabled:boolean,kind:OfficeStatus['kind']|undefined,quiet:boolean,meeting:boolean,talking:boolean){return enabled&&!quiet&&!meeting&&!talking&&(kind==='idle'||kind==='waiting');}
export function breakRoute(start:FloorPoint,end:FloorPoint,ownChair:string){return floorRoute(start,end,[ownChair]);}
