/** Keep the fin surface outside the torso while preserving its contact tip.
 * This conservative envelope includes the widest part of the tapered body.
 * A gap also keeps triangle faces, rather than just their vertices, clear. */
export const FIN_SHOULDER={x:.38,y:1.02,z:.16};
export const FIN_CLEAR_RADIUS=.41;
export function finSurfacePoint(x:number,y:number,z:number,side:number){
 if(y<.28||y>1.13)return {x,y,z};
 const radius=Math.hypot(x,z);if(radius>=FIN_CLEAR_RADIUS)return {x,y,z};
 if(radius<1e-6)return {x:side*FIN_CLEAR_RADIUS,y,z:0};
 return {x:x*FIN_CLEAR_RADIUS/radius,y,z:z*FIN_CLEAR_RADIUS/radius};
}
export const DESK_FIN_TARGETS=[{x:-.25,z:.57},{x:.25,z:.57}] as const;
