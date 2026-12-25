// "Approve & schedule" records a final approval of one destination's exact package (studio_publish_approvals). Older
// screens read two earlier records instead: the creative's media approval (CreativeState.approvals, by manifest) and a
// destination's approvedRevision. These rules let every screen recognise a valid final approval of the current package,
// without granting approval to anything that approval did not cover. Pure: no database, no network.
import {creativeApproved,openCreativeComments,type CreativeState} from '../creative-model';
import type {Destination} from '../destinations';
import {changedFields,packageSnapshot,type PlanApproval} from './plan';

export type FinalApproval={by:string;at:string};

/**
 * Destinations whose valid final approval still matches the saved package now: the same media versions and order,
 * caption, account, format, time, links and rights. The CTA is compared by the scheduler's own evaluation, which
 * invalidates the approval when it changes; it is not media, so it is left as approved here.
 */
export function finalApprovals(approvals:Pick<PlanApproval,'destinationId'|'state'|'snapshot'|'approvedBy'|'approvedAt'>[],versions:Destination[],creative:CreativeState):Record<string,FinalApproval>{
 const out:Record<string,FinalApproval>={};
 for(const d of versions){
  const approval=approvals.find(a=>a.destinationId===d.id&&a.state==='valid');
  if(!approval)continue;
  let cta='';try{cta=String((JSON.parse(approval.snapshot) as {cta?:unknown}).cta??'');}catch{continue;}
  if(!d.assets?.length||changedFields(approval.snapshot,packageSnapshot(d,creative,cta)).length)continue;
  out[d.id]={by:approval.approvedBy,at:approval.approvedAt};
 }
 return out;
}

/**
 * The creative's media counts as approved by a final approval only when every uploaded asset, at its current version,
 * is in a destination whose final approval still matches, and no review comment is open. Media nobody approved keeps
 * its Approve media button.
 */
export function mediaFinalApproval(creative:CreativeState,versions:Destination[],covered:Record<string,FinalApproval>):FinalApproval|null{
 if(!creative.assets.length||openCreativeComments(creative).length)return null;
 const approved=versions.filter(d=>covered[d.id]);
 if(!approved.length||!creative.assets.every(asset=>approved.some(d=>d.assets.includes(asset.id))))return null;
 const latest=approved.map(d=>covered[d.id]).sort((a,b)=>b.at.localeCompare(a.at))[0];
 return latest;
}

/** Media approved by either record: the creative's own approval of this manifest, or a covering final approval. */
export const mediaApproved=(creative:CreativeState,finalApproval?:FinalApproval|null)=>creativeApproved(creative)||!!finalApproval;
