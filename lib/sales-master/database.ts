import 'server-only';
import postgres from 'postgres';
import {queuedDatabase} from '../database-queue.mjs';
import {databaseCall} from './database-store.mjs';
import {MasterError} from './server';
let client:ReturnType<typeof postgres>|undefined;
export async function callSalesDatabase(body:Record<string,unknown>){
 const url=process.env.SALES_DATABASE_URL,dataset=process.env.SALES_DATABASE_DATASET;
 if(!url||!dataset)throw new MasterError('Sales database connection is not configured',503);
 if(!client){const parsed=new URL(url);if(!['postgres:','postgresql:'].includes(parsed.protocol)||!(['aws-1-ap-southeast-1.pooler.supabase.com','db.regbofzmeqfwmbpjjjsj.supabase.co'].includes(parsed.hostname)))throw new MasterError('Unexpected sales database destination',503);client=queuedDatabase(postgres(url,{prepare:false,max:2,idle_timeout:5,connect_timeout:10,ssl:'require'}));}
 try{return await databaseCall(client,dataset,body);}catch(e){if(e instanceof Error&&'status' in e)throw new MasterError(e.message,Number(e.status)||503);throw new MasterError('Sales database could not confirm this request. Retry the original request.',503);}
}
