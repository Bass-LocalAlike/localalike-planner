import {MASTER_ID,type MasterTable} from './model';
export class MasterError extends Error{constructor(message:string,public status=502){super(message)}}
type Result={ok?:boolean;error?:string;status?:number;spreadsheetId?:string;tables?:Record<string,MasterTable>;[key:string]:unknown};
const reads=new Map<string,{until:number;promise:Promise<Result>}>();let revision=0;
export async function callMaster(body:Record<string,unknown>):Promise<Result>{
 if(process.env.SALES_WRITE_PAUSED==='true'&&!['read','ai.source'].includes(String(body.action)))throw new MasterError('Sales is briefly paused for migration. Your draft is retained; retry the original request shortly.',503);
 if(process.env.SALES_STORAGE_PROVIDER==='supabase'){const {callSalesDatabase}=await import('./database');return callSalesDatabase(body);}
 if(process.env.SALES_STORAGE_PROVIDER&&process.env.SALES_STORAGE_PROVIDER!=='sheets')throw new MasterError('Unknown sales storage provider',503);
 const url=process.env.SALES_MASTER_URL,secret=process.env.SALES_MASTER_SECRET;if(!url||!secret)throw new MasterError('The Sales master connection is not configured.',503);
 const read=body.action==='read',key=JSON.stringify([url,body.module,body.actor,body.role,body.sheets]),existing=reads.get(key);if(read&&existing&&existing.until>Date.now())return existing.promise;
 if(!read){revision++;reads.clear();}const generation=revision;
 const promise=(async()=>{try{const response=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...body,secret,spreadsheetId:MASTER_ID}),cache:'no-store',redirect:'follow',signal:AbortSignal.timeout(40000)});let result:Result;try{result=await response.json() as Result;}catch{throw new MasterError('The spreadsheet service returned an invalid response. Please retry.',502);}if(!response.ok||!result.ok){const message=result.error||'The spreadsheet service could not confirm this request.';throw new MasterError(/lock|vergrendeling|time.?out/i.test(message)?'The spreadsheet is busy. Please retry shortly.':message,result.status||503);}if(result.spreadsheetId!==MASTER_ID)throw new MasterError('Sales connector returned a different database. Request blocked.');return result;}catch(e){if(e instanceof MasterError)throw e;throw new MasterError('The spreadsheet service did not respond in time. Please retry.',503);}})();
 if(read){if(reads.size>200)reads.clear();reads.set(key,{until:Date.now()+15000,promise});promise.catch(()=>{if(reads.get(key)?.promise===promise)reads.delete(key);});}const result=await promise;if(!read||revision!==generation)reads.delete(key);return result;
}
