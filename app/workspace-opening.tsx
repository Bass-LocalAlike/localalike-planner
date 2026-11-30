import type {ReactNode} from 'react';
import './workspace-opening.css';

/** Shared server-stream and client-bootstrap fallback; no image request or artificial delay. */
export default function WorkspaceOpening({failed=false,action}:{failed?:boolean;action?:ReactNode}){
 return <main className={'workspace-opening'+(failed?' is-still':'')} aria-busy={!failed} data-startup-state={failed?'failed':'loading'}>
  <span className="workspace-opening-brand">Local Alike</span>
  <div className="workspace-opening-center">
   <svg className="workspace-hiker" viewBox="0 0 180 160" fill="none" aria-hidden="true" focusable="false">
    <defs><clipPath id="workspace-hiker-trail-clip"><rect x="14" y="114" width="152" height="30" rx="15"/></clipPath></defs>
    <g clipPath="url(#workspace-hiker-trail-clip)">
     <g className="hiker-terrain"><path className="hiker-trail" d="M-112 151c32-10 64-2 96-12s64-2 96-12 64-2 96-12 64-2 96-12 64-2 96-12"/></g>
    </g>
    <g className="hiker-walk">
     <g className="hiker-arm-far"><path className="hiker-sleeve" d="M73 75Q54 72 56 92"/><circle className="hiker-skin" cx="56" cy="94" r="4"/></g>
     <g className="hiker-leg-far"><path className="hiker-trousers" d="m77 96-13 14-2 13 10 2"/></g>
     <path className="hiker-pack" d="M66 72 53 75Q48 77 49 84l2 19 16-2Z"/>
     <path className="hiker-body" d="m69 69 23-3 6 30-27 5Z"/>
     <path className="hiker-strap" d="m73 72-3 21"/>
     <g className="hiker-leg-near"><path className="hiker-trousers" d="m86 97 14 10 8 14 8-5"/></g>
     <g className="hiker-head">
      <path className="hiker-skin" d="m65 35 35-4 4 33-35 5Z"/>
      <path className="hiker-hair" d="M63 48 59 36Q58 18 75 18q16-3 25 9l2-6q8 14 0 26l-5-13-29 3Z"/>
      <path className="hiker-brows" d="m83 43 3-.4m10-1.2 3-.4"/>
      <ellipse className="hiker-eye" cx="85" cy="48" rx="1.5" ry="2"/><ellipse className="hiker-eye" cx="98" cy="46.5" rx="1.5" ry="2"/>
      <path className="hiker-smile" d="m88 54 7-1q0 9-5 6Z"/>
     </g>
     <g className="hiker-arm-near"><path className="hiker-sleeve" d="M91 72q5 20 18 9"/><circle className="hiker-skin" cx="111" cy="79" r="4"/></g>
    </g>
   </svg>
   <div role={failed?'alert':'status'} aria-live="polite"><p>{failed?'Couldn’t open your workspace.':'Opening workspace…'}</p></div>
   {action&&<div className="workspace-opening-action">{action}</div>}
  </div>
 </main>;
}
