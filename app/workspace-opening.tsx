import type {ReactNode} from 'react';
import './workspace-opening.css';

/** Shared server-stream and client-bootstrap fallback; no image request or artificial delay. */
export default function WorkspaceOpening({failed=false,action}:{failed?:boolean;action?:ReactNode}){
 return <main className={'workspace-opening'+(failed?' is-still':'')} aria-busy={!failed} data-startup-state={failed?'failed':'loading'}>
  <span className="workspace-opening-brand">Local Alike</span>
  <div className="workspace-opening-center">
   <svg className="workspace-hiker" viewBox="0 0 180 160" fill="none" aria-hidden="true" focusable="false">
    <svg x="14" y="101" width="152" height="49" viewBox="14 101 152 49" overflow="hidden">
     <g className="hiker-terrain">
      <path className="hiker-mountain" d="M-56 160-42 147-28 152-14 145 0 146 14 133 28 138 42 131 56 132 70 119 84 124 98 117 112 118 126 105 140 110 154 103 168 104 182 91 196 96 210 89 224 90 238 77 252 82 266 75 280 76V220H-56Z"/>
      <path className="hiker-trail" d="m-56 160 14-13 14 5 14-7 14 1 14-13 14 5 14-7 14 1 14-13 14 5 14-7 14 1 14-13 14 5 14-7 14 1 14-13 14 5 14-7 14 1 14-13 14 5 14-7 14 1"/>
     </g>
    </svg>
    <g className="hiker-walk">
     <g className="hiker-arm-far"><path className="hiker-skin" d="m71 78-12 11c-4 5 3 12 8 10l4-4-6-5 12-8Z"/></g>
     <g className="hiker-leg-far"><path className="hiker-trousers" d="m77 94-12 15-4 13 11 5 6-4-8-5 13-17Z"/></g>
     <path className="hiker-pack" d="M65 73c-10-3-13 0-15 10l-2 11c-1 8 5 10 13 10l9-25Z"/>
     <g className="hiker-leg-near"><path className="hiker-trousers" d="m83 95 11 14 2 9h9c4 0 5 5 1 6H91l-5-13-12-10Z"/></g>
     <path className="hiker-body" d="M71 72c-5 6-8 16-6 23 6 7 17 9 25 3l-2-19Z"/>
     <path className="hiker-strap" d="m72 75-6 18"/>
     <g className="hiker-head">
      <path className="hiker-skin" d="M70 29c8-7 20-9 29-3 10 6 14 18 10 29-3 11-14 18-26 17-15-1-26-12-25-25 0-7 4-13 12-18Z"/>
      <path className="hiker-hair" d="M59 49c10-1 14-8 18-14 10 7 20 9 31 9-2-14-11-22-25-21l5-7c2 4 2 6 0 8-14-5-29 7-29 25Z"/>
      <path className="hiker-skin" d="M64 53c-6-3-9 2-5 6l6 1"/>
      <circle className="hiker-eye" cx="88" cy="49" r="1.8"/><circle className="hiker-eye" cx="101" cy="47" r="1.8"/>
      <path className="hiker-smile" d="M90 57c3 3 6 3 9-1"/>
     </g>
     <g className="hiker-arm-near"><path className="hiker-skin" d="m79 78 7 8 9-3c5-2 8 4 4 6l-12 5c-5 1-10-4-13-8Z"/></g>
    </g>
   </svg>
   <div role={failed?'alert':'status'} aria-live="polite"><p>{failed?'Couldn’t open your workspace.':'Opening workspace…'}</p></div>
   {action&&<div className="workspace-opening-action">{action}</div>}
  </div>
 </main>;
}
