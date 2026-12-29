import 'server-only';
import {applyProjectPolicy,type SourceProjectPolicy} from '@/lib/projects/visibility-policy';
import {createdProjectSettings} from '@/lib/projects/created-settings';
import postgres from 'postgres';
import {scoped,databaseOptions} from '../platform/request-scope';
import {queuedDatabase} from '../database-queue.mjs';
import {createHmac} from 'node:crypto';
import {marketingCall} from './store.mjs';
import {calculateWorkspace} from '../kpi/calculate';
export function marketingDatabase(){
 const url=process.env.SALES_DATABASE_URL;if(!url)throw Error('Local Alike database is not configured');const parsed=new URL(url);
 if(!['postgres:','postgresql:'].includes(parsed.protocol)||!['aws-1-ap-southeast-1.pooler.supabase.com','db.regbofzmeqfwmbpjjjsj.supabase.co'].includes(parsed.hostname))throw Error('Unexpected marketing database destination');
 return scoped('supabase',()=>queuedDatabase(postgres(...databaseOptions(url))));
}
export async function callMarketingDatabase(body:Record<string,unknown>,policy?:SourceProjectPolicy|null){if(['v4.reminderPreview','v4.sendReminder'].includes(String(body.action))){const {marketingReminder}=await import('./reminders');return marketingReminder(body);}const key=process.env.AUTH_SECRET;const relationshipSecret=key?createHmac('sha256',key).update('localalike/supabase/ugc-relationship/v1').digest('hex'):undefined;const ownerKpi=String(body.action).startsWith('kpi.')&&typeof body.actorEmail==='string'&&typeof body.projectId==='string'
 ? (await (await import('../access')).ownedProjects(body.actorEmail)).includes(body.projectId):false;
 // The signed-in person's role in People & Access, never anything the request says about itself.
 const siteAdmin=/^(kpi|ugc)\./.test(String(body.action))&&['owner','admin'].includes(String(await (await import('../access')).getRole(String(body.userEmail||body.actorEmail||''))));
 return marketingCall(marketingDatabase(),body,{ownerKpi,siteAdmin,calculateKpis:calculateWorkspace,relationshipSecret,createdProjectSettings,applyProjectPolicy:policy?(state:any,properties:any,request:any,read:boolean)=>applyProjectPolicy(state,properties,request,policy,read):undefined});}
