export type SaveReceipt={hash:string;status:string;result:string|null;createdAt?:string};
export type ReceiptStore={claim:(key:string,hash:string)=>Promise<boolean>;read:(key:string)=>Promise<SaveReceipt|null>;complete:(key:string,result:string)=>Promise<void>};
export type ReceiptRecovery={confirmed?:()=>Promise<Record<string,unknown>|null>;preflight?:()=>Promise<void>;recover?:()=>Promise<Record<string,unknown>|null>;resumeIdempotentUpdate?:()=>Promise<Record<string,unknown>|null>};
/** Ambiguous creates never replay. A narrowly guarded update may resume using source idempotency. */
export async function receiptWrite(store:ReceiptStore,key:string,hash:string,execute:()=>Promise<Record<string,unknown>>,encode:(value:string)=>Promise<string>,decode:(value:string)=>Promise<string>,recovery:ReceiptRecovery={}){
 const initial=await store.read(key);
 if(initial&&initial.hash!==hash)throw Error('This request ID already belongs to different changes.');
 // Reject known invalid changes before creating a durable processing receipt.
 if(!initial)await recovery.preflight?.();
 if(!await store.claim(key,hash)){
  const existing=await store.read(key);if(!existing||existing.hash!==hash)throw Error('This request ID already belongs to different changes.');
  if(existing.status==='saved'&&existing.result)return JSON.parse(await decode(existing.result)) as Record<string,unknown>;
  // A matching transactional receipt proves commit even if the HTTP response was interrupted.
  if(recovery.confirmed){
   const proof=await recovery.confirmed();
   if(proof){await store.complete(key,await encode(JSON.stringify(proof)));return proof;}
  }
  // A fresh claim may still be executing. Only reconcile old claims, without replaying their write.
  if(existing.createdAt&&Date.now()-Date.parse(existing.createdAt)>=10*60*1000&&recovery.recover){const result=await recovery.recover();if(result){await store.complete(key,await encode(JSON.stringify(result)));return result;}}
  // Surface a concrete source validation error instead of hiding it forever behind "processing".
  await recovery.preflight?.();
  if(existing.createdAt&&Date.now()-Date.parse(existing.createdAt)>=10*60*1000&&recovery.resumeIdempotentUpdate){const result=await recovery.resumeIdempotentUpdate();if(result){await store.complete(key,await encode(JSON.stringify(result)));return result;}}
  throw Error('The original save is still processing or its outcome is uncertain. Check the record, then retry this same request later.');
 }
 const result=await execute();await store.complete(key,await encode(JSON.stringify(result)));return result;
}
