import type {MasterTable} from './model';
export class MasterError extends Error{constructor(message:string,public status=502){super(message)}}
type Result={ok?:boolean;error?:string;status?:number;spreadsheetId?:string;tables?:Record<string,MasterTable>;[key:string]:unknown};
/** resh skips the short shared read copy: pass it for the read that follows a caller's own save. */
export async function callMaster(body:Record<string,unknown>,options:{fresh?:boolean}={}):Promise<Result>{
 if(process.env.SALES_WRITE_PAUSED==='true'&&!['read','ai.source'].includes(String(body.action)))throw new MasterError('Sales is briefly paused. Your draft is retained; retry the original request shortly.',503);
 if(process.env.SALES_STORAGE_PROVIDER!=='supabase')throw new MasterError('The Local Alike database connection is not configured.',503);
 const {callSalesDatabase}=await import('./database');return callSalesDatabase(body,options);
}
