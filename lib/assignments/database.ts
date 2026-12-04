import 'server-only';
import type {WorkDatabase} from './database-types';
import postgres from 'postgres';
import {workDatabase} from './postgres-bridge.mjs';
let client:ReturnType<typeof postgres>|undefined;
export async function assignmentDatabase(){
 const url=process.env.SALES_DATABASE_URL;if(!url)throw Error('Work database is not configured');const parsed=new URL(url);
 if(!['postgres:','postgresql:'].includes(parsed.protocol)||!['aws-1-ap-southeast-1.pooler.supabase.com','db.regbofzmeqfwmbpjjjsj.supabase.co'].includes(parsed.hostname))throw Error('Unexpected work database destination');
 client??=postgres(url,{prepare:false,max:2,idle_timeout:20,connect_timeout:10,ssl:'require'});
 const [control]=await client`select requests_ready from work_runtime.control where id='live'`;if(!control?.requests_ready)throw Error('Work migration has not been reconciled');
 return workDatabase(client) as unknown as WorkDatabase;
}
