import 'server-only';
import postgres from 'postgres';
import {createHmac} from 'node:crypto';
import {marketingCall} from './store.mjs';
import {calculateWorkspace} from '../kpi/calculate';
let client:ReturnType<typeof postgres>|undefined;
export function marketingDatabase(){
 const url=process.env.SALES_DATABASE_URL;if(!url)throw Error('Local Alike database is not configured');const parsed=new URL(url);
 if(!['postgres:','postgresql:'].includes(parsed.protocol)||!['aws-1-ap-southeast-1.pooler.supabase.com','db.regbofzmeqfwmbpjjjsj.supabase.co'].includes(parsed.hostname))throw Error('Unexpected marketing database destination');
 client??=postgres(url,{prepare:false,max:2,idle_timeout:20,connect_timeout:10,ssl:'require'});return client;
}
export async function callMarketingDatabase(body:Record<string,unknown>){if(['v4.reminderPreview','v4.sendReminder'].includes(String(body.action))){const {marketingReminder}=await import('./reminders');return marketingReminder(body);}const key=process.env.AUTH_SECRET;const relationshipSecret=key?createHmac('sha256',key).update('localalike/supabase/ugc-relationship/v1').digest('hex'):undefined;return marketingCall(marketingDatabase(),body,{calculateKpis:calculateWorkspace,relationshipSecret});}
