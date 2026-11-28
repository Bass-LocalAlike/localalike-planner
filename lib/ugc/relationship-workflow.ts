/** Backend-independent coordinator. Not wired to production until durable storage and
 * compare-and-set adapters are installed and accepted for both spreadsheets. */
export type RelationshipSnapshot={contentId:string;deliverableId:string;creatorId:string;quantity:number;contentDeliverable:string;deliverableContent:string;creatorIds:string[];otherContentIds:string[];otherDeliverableIds:string[]};
export type RelationshipRequest={requestId:string;actor:string;intent:'link'|'unlink';contentId:string;deliverableId:string};
export type RelationshipReceipt={request:RelationshipRequest;state:'pending'|'complete'|'conflict';message?:string};
export interface RelationshipPort {
 /** Must atomically create-or-read by requestId and reject a different request payload. */
 claim(request:RelationshipRequest):Promise<RelationshipReceipt>;
 read(request:RelationshipRequest):Promise<RelationshipSnapshot>;
 /** Must compare the relationship AND creator list at commit, preserving unrelated fields. */
 writeContent(before:RelationshipSnapshot,deliverableId:string,creatorIds:string[]):Promise<void>;
 /** Must compare Content ID at commit and revalidate uniqueness. */
 writeDeliverable(before:RelationshipSnapshot,contentId:string):Promise<void>;
 save(receipt:RelationshipReceipt):Promise<void>;
 /** Serializes the same pair across attempts; adapters must also protect competing pairs. */
 lock<T>(request:RelationshipRequest,work:()=>Promise<T>):Promise<T>;
}
export function relationshipConflict(s:RelationshipSnapshot,r:RelationshipRequest):string|undefined {
 if(s.contentId!==r.contentId||s.deliverableId!==r.deliverableId)return 'Record identity changed.';
 if(s.quantity!==1)return 'Split quantity requires a separate reviewed action.';
 if(!s.creatorId)return 'Deliverable creator is missing.';
 if(s.contentDeliverable&&s.contentDeliverable!==r.deliverableId)return 'Content belongs to another deliverable.';
 if(s.deliverableContent&&s.deliverableContent!==r.contentId)return 'Deliverable belongs to another content record.';
 if(s.otherContentIds.length||s.otherDeliverableIds.length)return 'Another record claims this relationship.';
}
export async function reconcileRelationship(port:RelationshipPort,request:RelationshipRequest):Promise<RelationshipReceipt>{
 if(!request.requestId||!request.actor||!request.contentId||!request.deliverableId||!['link','unlink'].includes(request.intent))throw Error('A complete relationship request is required.');
 return port.lock(request,async()=>{
  const receipt=await port.claim(request);
  if(JSON.stringify(receipt.request)!==JSON.stringify(request))throw Error('Request ID was already used for another operation.');
  if(receipt.state==='complete'||receipt.state==='conflict')return receipt;
  const conflict=async(message:string)=>{const result:RelationshipReceipt={request,state:'conflict',message};await port.save(result);return result;};
  let snapshot=await port.read(request),problem=relationshipConflict(snapshot,request);
  if(problem)return conflict(problem);
  const contentTarget=request.intent==='link'?request.deliverableId:'',deliverableTarget=request.intent==='link'?request.contentId:'';
  // Planner first. A crash leaves an observable half-link that this same request can resume.
  if(snapshot.contentDeliverable!==contentTarget||(request.intent==='link'&&!snapshot.creatorIds.includes(snapshot.creatorId))){
   const creators=request.intent==='link'?Array.from(new Set([...snapshot.creatorIds,snapshot.creatorId])):snapshot.creatorIds;
   await port.writeContent(snapshot,contentTarget,creators);
  }
  snapshot=await port.read(request);problem=relationshipConflict(snapshot,request);
  if(problem)return conflict(problem);
  if(snapshot.contentDeliverable!==contentTarget||(request.intent==='link'&&!snapshot.creatorIds.includes(snapshot.creatorId)))return conflict('Planner changed during reconciliation.');
  if(snapshot.deliverableContent!==deliverableTarget)await port.writeDeliverable(snapshot,deliverableTarget);
  snapshot=await port.read(request);problem=relationshipConflict(snapshot,request);
  if(problem)return conflict(problem);
  if(snapshot.contentDeliverable!==contentTarget||snapshot.deliverableContent!==deliverableTarget||(request.intent==='link'&&!snapshot.creatorIds.includes(snapshot.creatorId)))return conflict('Relationship changed before verification.');
  const result:RelationshipReceipt={request,state:'complete'};await port.save(result);return result;
 });
}
