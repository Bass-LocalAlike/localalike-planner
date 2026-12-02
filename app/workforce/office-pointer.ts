/** A drag, cancelled contact or multi-touch gesture must never become a floor tap. */
export function createOfficeTap(threshold=6){
 const starts=new Map<number,{x:number;y:number}>();let blocked=false;
 function move(id:number,x:number,y:number){const start=starts.get(id);if(start&&Math.hypot(x-start.x,y-start.y)>threshold)blocked=true;}
 return {down(id:number,x:number,y:number){if(!starts.size)blocked=false;starts.set(id,{x,y});if(starts.size>1)blocked=true;},move,up(id:number,x:number,y:number){move(id,x,y);const tap=starts.has(id)&&!blocked;starts.delete(id);if(!starts.size)blocked=false;return tap;},cancel(id:number){starts.delete(id);blocked=starts.size>0;}};
}
