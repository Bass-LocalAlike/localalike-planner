/** Reviewed business capabilities, never inferred from an entity existing in the database. */
export function reviewPolicy(type,adapter){
 if(!adapter?.capabilities?.includes('review'))return null;
 const approval=/^(marketing\.(Planner|Tracker|Project(?:\.(Exhibitions|Join-Tour))?|Ideas|KPI Track|KPI Records|KPI Updates|UGC:Collaborations|UGC:Deliverables)|studio\.creative|ideas\.board|work\.task|sales\.(ITINERARY BOARD|TOUR OPERATIONS|TASKS & FOLLOWUPS)|company\.(partnerships|ads|bookings|partners|policies|documents|reports|campaign|outsource))$/.test(type);
 return {goal:approval?'approve':'acknowledge',actions:approval?['approve','request-changes','reject']:['acknowledge'],comments:true,attachments:true,pins:type==='studio.creative',timestamps:false};
}
export function reviewState(review,round,decisions,sourceVersion,time=Date.now(),grant){
 if(review.withdrawn||grant?.revoked_at)return 'withdrawn';
 if(sourceVersion!==round.version)return 'needs-resubmission';
 const actual=decisions.filter(d=>d.round_id===round.id&&review.reviewers.includes(d.actor));
 if(actual.some(d=>d.decision==='reject'))return 'rejected';
 const passed=actual.filter(d=>d.decision===review.goal).length;
 // A decision received on time does not expire merely because its response deadline passes.
 if((review.rule==='any'&&passed>0)||(review.rule!=='any'&&passed===review.reviewers.length))return review.goal==='acknowledge'?'acknowledged':'approved';
 if(Date.parse(review.deadline)<=time||grant&&Date.parse(grant.expires_at)<=time)return 'expired';
 if(grant&&(!grant.capabilities.includes('review')||review.reviewers.some(r=>!grant.recipients.includes(r))))return 'access-changed';
 if(actual.some(d=>d.decision==='request-changes'))return 'changes-requested';
 return actual.length?'under-review':round.number>1?'resubmitted':'awaiting-review';
}
export const finalReviewState=s=>['approved','acknowledged','withdrawn'].includes(s);
