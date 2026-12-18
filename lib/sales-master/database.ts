import 'server-only';
import postgres from 'postgres';
import {scoped,databaseOptions} from '../platform/request-scope';
import {queuedDatabase} from '../database-queue.mjs';
import {databaseCall} from './database-store.mjs';
import {MasterError} from './server';
export async function callSalesDatabase(body:Record<string,unknown>,options:{fresh?:boolean}={}){
 const url=process.env.SALES_DATABASE_URL,dataset=process.env.SALES_DATABASE_DATASET;
 if(!url||!dataset)throw new MasterError('Sales database connection is not configured',503);
 {const parsed=new URL(url);if(!['postgres:','postgresql:'].includes(parsed.protocol)||!(['aws-1-ap-southeast-1.pooler.supabase.com','db.regbofzmeqfwmbpjjjsj.supabase.co'].includes(parsed.hostname)))throw new MasterError('Unexpected sales database destination',503);}
 const client=scoped('supabase',()=>queuedDatabase(postgres(...databaseOptions(url))));
 try{return await databaseCall(client,dataset,body,options);}catch(e){if(e instanceof Error&&'status' in e)throw new MasterError(e.message,Number(e.status)||503);throw new MasterError('Sales database could not confirm this request. Retry the original request.',503);}
}
