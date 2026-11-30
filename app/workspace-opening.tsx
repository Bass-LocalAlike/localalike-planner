import type {ReactNode} from 'react';
import './workspace-opening.css';

/** Shared server-stream and client-bootstrap fallback; no image request or artificial delay. */
export default function WorkspaceOpening({failed=false,action}:{failed?:boolean;action?:ReactNode}){
 return <main className={'workspace-opening'+(failed?' is-still':'')} aria-busy={!failed} data-startup-state={failed?'failed':'loading'}>
  <span className="workspace-opening-brand">Local Alike</span>
  <div className="workspace-opening-center">
   <svg className="workspace-hiker" viewBox="0 0 180 160" fill="none" aria-hidden="true" focusable="false">
    <path className="hiker-trail" d="M20 143 49 123 69 128 99 113 116 117 146 96 162 107"/>
    <g className="hiker-walk">
     <g className="hiker-arm-far"><path d="m71 78-10 12 7 7"/></g>
     <g className="hiker-leg-far"><path d="m79 98-12 13-4 12 11 5 4-4-7-5 9-13"/></g>
     <path className="hiker-pack" d="M65 73c-10-3-13 0-15 10l-2 11c-1 8 5 10 13 10l9-25"/>
     <path className="hiker-body" d="M71 72c-5 6-8 16-6 23 6 7 17 9 25 3l-2-19"/>
     <path className="hiker-strap" d="m72 74-8 20"/>
     <g className="hiker-leg-near"><path d="m85 98 9 11 2 9h9c4 0 5 5 1 6H91l-5-13-9-6"/></g>
     <g className="hiker-head">
      <path d="M70 29c8-7 20-9 29-3 10 6 14 18 10 29-3 11-14 18-26 17-15-1-26-12-25-25 0-7 4-13 12-18Z"/>
      <path d="M59 49c10-1 14-8 18-14 10 7 20 9 31 9M83 23l5-7c2 4 2 6 0 8"/>
      <path d="M64 53c-6-3-9 2-5 6l6 1"/>
      <circle className="hiker-eye" cx="88" cy="49" r="1.8"/><circle className="hiker-eye" cx="101" cy="47" r="1.8"/>
      <path d="M90 57c3 3 6 3 9-1"/>
     </g>
     <g className="hiker-arm-near"><path d="m79 78 7 8 9-3c5-2 8 4 4 6l-12 5c-5 1-10-4-13-8"/></g>
    </g>
   </svg>
   <div role={failed?'alert':'status'} aria-live="polite"><p>{failed?'Couldn’t open your workspace.':'Opening workspace…'}</p></div>
   {action&&<div className="workspace-opening-action">{action}</div>}
  </div>
 </main>;
}
