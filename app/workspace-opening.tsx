import {useId,type ReactNode} from 'react';
import './workspace-opening.css';

function HikingBoot(){
 return <g className="hiker-boot"><path d="M-6-6 5-7 8-1l7 2q4 1 3 6H-7Z"/><path className="hiker-sole" d="M-7 4h25v3H-7Z"/><path className="hiker-detail" d="m3-3 4-1m-3 4 5-1"/></g>;
}
function HikingLeg({side}:{side:'near'|'far'}){
 return <g className={`hiker-leg hiker-leg-${side}`}>
  <path className="hiker-trousers" d="M-7-3q7-4 14 1L6 27q-6 5-12 0Z"/>
  <g transform="translate(0 27)"><g className={`hiker-knee hiker-knee-${side}`}>
   <path className="hiker-trousers" d="M-6-3Q0-6 6-2L5 24q-5 4-10 0Z"/>
   <path className="hiker-cuff" d="M-5 20H5v5H-5Z"/>
   <g transform="translate(0 27)"><g className={`hiker-ankle hiker-ankle-${side}`}><HikingBoot/></g></g>
  </g></g>
 </g>;
}
function HikingArm({side}:{side:'near'|'far'}){
 return <g className={`hiker-arm hiker-arm-${side}`}>
  <path className="hiker-jacket" d="M-6 0Q0-6 6 0l1 19q-5 5-11 2L-8 7Z"/>
  <g transform="translate(1 20)"><g className={`hiker-elbow hiker-elbow-${side}`}>
   <path className="hiker-skin" d="M-4-2Q0-5 4-1l1 13q5 1 4 5-1 5-6 5-5 0-6-5L-5 3Z"/>
   <path className="hiker-cuff" d="M-5-2h10v6H-5Z"/>
   <path className="hiker-detail" d="m3 14 2 1"/>
  </g></g>
 </g>;
}

/** Public artwork only: authentication, readiness and retry are owned by the existing callers. */
export default function WorkspaceOpening({failed=false,action,variant='access'}:{failed?:boolean;action?:ReactNode;variant?:'access'|'content'}){
 const clipId=useId(),Container=variant==='content'?'section':'main';
 return <Container className={'workspace-opening workspace-opening--'+variant+(failed?' is-still':'')} aria-busy={!failed} data-startup-state={failed?'failed':'loading'}>
  {variant==='access'&&<span className="workspace-opening-brand">Local Alike</span>}
  <div className="workspace-opening-center">
   {variant==='content'&&<svg className="workspace-hiker" viewBox="0 0 260 240" fill="none" aria-hidden="true" focusable="false">
    <defs><clipPath id={clipId}><rect x="32" y="180" width="196" height="42" rx="20"/></clipPath></defs>
    <g clipPath={`url(#${clipId})`}>
     <path className="hiker-ground" d="M25 218 236 186v35H25Z"/>
     <path className="hiker-trail" d="m25 218 211-32"/>
     <g className="hiker-terrain">
      {[-1,0,1,2,3,4].map(tile=><g key={tile} transform={`translate(${tile*64} ${tile*(-32/211)*64})`}>
       <path className="hiker-rock" d="m40 215.72 4-5 7-1 3 3.88"/>
       <path className="hiker-grass" d="m72 210.87-2-5m2 5 3-4"/>
      </g>)}
     </g>
    </g>
    <g className="hiker-body-bob">
     <g transform="translate(125 148)"><HikingLeg side="far"/></g>
     <g transform="translate(121 107)"><HikingArm side="far"/></g>
     <g className="hiker-backpack">
      <path className="hiker-pack" d="M111 99q-8-7-16 0-7 8-5 20l4 25q2 8 12 7l13-4-2-36Z"/>
      <path className="hiker-pack-flap" d="M95 99q8-7 15 0l5 10q-10 7-24 3Z"/>
      <path className="hiker-detail" d="m99 121 2 15q5 3 10 0m-9-30 3 4m-10 36 9-1"/>
      <path className="hiker-pack-roll" d="m91 143 19-3q4-1 5 4l1 4q1 4-3 5l-19 3q-4 0-5-4l-1-4q-1-4 3-5Z"/>
      <path className="hiker-detail" d="m95 143 2 11m10-13 2 11"/>
     </g>
     <g transform="translate(133 148)"><HikingLeg side="near"/></g>
     <path className="hiker-skin" d="m127 86-1 14q9 8 18-1l-4-16Z"/>
     <path className="hiker-jacket" d="M123 97q-9 2-11 13l1 27-3 12q19 7 39-1l-2-16 2-20q-1-11-13-15l-6 6Z"/>
     <path className="hiker-jacket-panel" d="m137 102 6 8-1 24 5 12-13 3-3-43Z"/>
     <path className="hiker-collar" d="m123 96 7 7 6-7 7 6-11 10-14-10Z"/>
     <path className="hiker-detail" d="m132 112 2 33m5-24 6-1m-29 15 7 1"/>
     <path className="hiker-strap" d="M119 103q-5 12-2 27"/>
     <path className="hiker-buckle" d="m114 122 7-1 1 5-7 1Z"/>
     <g className="hiker-head">
      <path className="hiker-skin" d="M119 47q8-11 24-10 20 0 25 19l1 13q5 2 2 6l-3 2q-1 16-17 20-16 4-28-8l-7-16Z"/>
      <path className="hiker-hair" d="M117 73q-9-6-7-20 1-15 15-20 14-6 29 1l8-4-1 8q13 10 7 26l-7-10q-15 5-28-5-1 10-9 14l-1 13Z"/>
      <path className="hiker-hair-shine" d="M120 46q10-9 23-5"/>
      <path className="hiker-skin" d="M122 72q-7-6-10 0-2 7 7 10l5-1"/>
      <path className="hiker-detail" d="m118 74 2 3m18-14 5-1m13-1 5 1"/>
      <ellipse className="hiker-eye" cx="141" cy="70" rx="2" ry="2.8"/><ellipse className="hiker-eye" cx="159" cy="69" rx="1.8" ry="2.6"/>
      <path className="hiker-nose" d="m151 70 2 5-3 1"/>
      <path className="hiker-mouth" d="M140 80q9 5 17-1-1 10-8 10-6 0-9-9Z"/>
      <path className="hiker-cheek" d="m133 77 3 1"/>
     </g>
     <g transform="translate(145 110)"><HikingArm side="near"/></g>
    </g>
   </svg>}
   <div role={failed?'alert':'status'} aria-live="polite"><p>{failed?'Couldn’t open your workspace.':variant==='content'?'Loading records…':'Opening workspace…'}</p></div>
   {action&&<div className="workspace-opening-action">{action}</div>}
  </div>
 </Container>;
}
