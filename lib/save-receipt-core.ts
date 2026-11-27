export type SaveReceipt={hash:string;status:string;result:string|null};
export type ReceiptStore={claim:(key:string,hash:string)=>Promise<boolean>;read:(key:string)=>Promise<SaveReceipt|null>;complete:(key:string,result:string)=>Promise<void>};
/** Never execute a claimed request twice, including after a response is lost. */
export async function receiptWrite(store:ReceiptStore,key:string,hash:string,execute:()=>Promise<Record<string,unknown>>,encode:(value:string)=>Promise<string>,decode:(value:string)=>Promise<string>){
 if(!await store.claim(key,hash)){const existing=await store.read(key);if(!existing||existing.hash!==hash)throw Error('This request ID already belongs to different changes.');if(existing.status==='saved'&&existing.result)return JSON.parse(await decode(existing.result)) as Record<string,unknown>;throw Error('The original save is still processing or its outcome is uncertain. Check the record, then retry this same request later.');}
 const result=await execute();await store.complete(key,await encode(JSON.stringify(result)));return result;
}
