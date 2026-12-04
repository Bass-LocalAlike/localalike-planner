import type {ReactNode} from 'react';
import {CircleAlert,LoaderCircle} from 'lucide-react';
import './workspace-opening.css';

/** Presentation only: authentication, readiness and retry stay with existing callers. */
export default function WorkspaceOpening({failed=false,action,variant='access'}:{failed?:boolean;action?:ReactNode;variant?:'access'|'content'}){
 const Container=variant==='content'?'section':'main';
 return <Container className={'workspace-opening workspace-opening--'+variant+(failed?' is-still':'')} aria-busy={!failed} data-startup-state={failed?'failed':'loading'}>
  {variant==='access'&&<span className="workspace-opening-brand">Local Alike</span>}
  <div className="workspace-opening-center">
   {variant==='content'&&<span className="workspace-loading-icon" aria-hidden="true">{failed?<CircleAlert size={24} strokeWidth={1.75}/>:<LoaderCircle className="workspace-loading-ring" size={24} strokeWidth={1.75}/>}</span>}
   <div role={failed?'alert':'status'} aria-live="polite"><p>{failed?'Couldn’t open your workspace.':variant==='content'?'Loading records…':'Opening workspace…'}</p></div>
   {action&&<div className="workspace-opening-action">{action}</div>}
  </div>
 </Container>;
}
