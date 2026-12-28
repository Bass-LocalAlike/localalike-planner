const norm=(s:string)=>s.trim().toLowerCase();
/** The person who sent a request, or the person it was sent on behalf of. They never receive, decide or start it themselves. */
export const isOwnRequest=(request:{origin:{submittedBy:string;originalRequester?:string}},actorEmail:string)=>{const me=norm(actorEmail);return !!me&&(norm(request.origin.submittedBy)===me||norm(request.origin.originalRequester||'')===me);};
export const OWN_REQUEST_REFUSAL='You cannot receive, accept or decline your own request. Another head of the receiving department, or an Admin acting as one, must decide it.';
