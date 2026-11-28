/** Add only after reviewing the matching Marketing writer and shared secret. */
function createRelationshipTicket_(r,user){
 marketing_(user);
 var d=requireRecord_('Deliverables','Deliverable ID',r.deliverableId).data;
 collaboration_(d['Collaboration ID'],user);
 if(Number(d.Quantity||1)!==1)throw Error('Review a quantity split first.');
 var secret=prop_('UGC_RELATIONSHIP_SECRET');if(secret.length<32)throw Error('Relationship signing is not configured.');
 var request={requestId:text_(r.requestId,100),actor:user,intent:r.intent,contentId:text_(r.contentId,100),deliverableId:text_(r.deliverableId,100),creatorId:String(d['Creator ID']),collaborationId:String(d['Collaboration ID']),expectedContentDeliverable:String(r.expectedContentDeliverable||''),expectedDeliverableContent:String(r.expectedDeliverableContent||''),expectedCreatorIds:String(r.expectedCreatorIds||'')};
 if(!/^[A-Za-z0-9_-]{16,100}$/.test(request.requestId)||!['link','unlink'].includes(request.intent)||!request.contentId)throw Error('Invalid relationship request.');
 var payload={request:request,expires:Date.now()+120000};
 return {payload:payload,signature:Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(stable_(payload),secret))};
}
