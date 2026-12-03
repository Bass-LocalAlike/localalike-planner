import {parseLayout,OFFICE_OBJECTS,type OfficeLayout} from '../../app/workforce/office-layout-model';
import {createOfficeSpace,type OfficeAgent} from '../../app/workforce/office-spatial';
import {DESTINATIONS} from '../../app/workforce/office-routines';
import {OFFICE_ENTRY} from './presence';
/** Validate the same footprints/routes used by the 3D engine, independently on the server. */
export function validateOfficeLayout(value:unknown):OfficeLayout{
 const layout=parseLayout(value),space=createOfficeSpace(layout);
 if(!space.floorOpen(OFFICE_ENTRY)||!space.floorOpen(space.LEADER_HOME))throw Error('Leave the entrance and reception approach clear.');
 const reaches=(from:{x:number;z:number},to:{x:number;z:number},ignore:string[]=[])=>{if(!space.floorOpen(to,ignore))return false;const path=space.floorRoute(from,to,ignore);return path.length>1&&Math.hypot(path.at(-1)!.x-to.x,path.at(-1)!.z-to.z)<.4;};
 if(!reaches(OFFICE_ENTRY,space.LEADER_HOME))throw Error('Keep a walkway between the entrance and reception.');
 for(const [id,p] of Object.entries(layout.stations) as [OfficeAgent,{x:number;z:number}][]){const approach=space.stationApproach(p);if(!space.floorOpen(p,['chair-'+id])||!reaches(space.LEADER_HOME,approach)||!reaches(p,approach,['chair-'+id]))throw Error('Leave a clear approach and walkway to every agent’s desk.');}
 for(const [kind,spot] of Object.entries(DESTINATIONS)){const to=space.shifted(spot!.point,kind==='coffee'?'coffee':kind==='lounge'?'lounge':'board');if(!reaches(space.LEADER_HOME,to))throw Error('Leave an open approach to the '+kind+' area.');}
 for(const [i,seat] of space.MEETING_SEATS.entries())if(!reaches(space.LEADER_HOME,seat,['seat-'+i]))throw Error('Keep the meeting chairs accessible.');
 for(const object of OFFICE_OBJECTS){const p=layout.objects[object.id],centre={x:object.x+p.x,z:object.z+p.z},own=space.OBSTACLES.filter(o=>object.id==='meeting'?o.id==='table'||o.id.startsWith('seat-'):object.id==='review'?o.id.startsWith('review-'):object.id==='coffee'?o.id.startsWith('coffee'):object.id==='shelf-left'?o.id==='shelf--6.6':object.id==='shelf-right'?o.id==='shelf-6.6':o.id===object.id).map(o=>o.id);if(space.OBSTACLES.some(o=>!own.includes(o.id)&&Math.abs(centre.x-o.x)<o.w*.32&&Math.abs(centre.z-o.z)<o.d*.32))throw Error('Move overlapping furniture apart: '+object.name+'.');}
 return layout;
}
