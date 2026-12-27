import {signScheduler} from '../lib/platform/scheduler-security';
import {UNPAID_SWEEP,UNPAID_WHERE,unpaidSince} from '../lib/website/unpaid-rule';
import type {SchedulerEnv} from './meta-scheduler';

/** Every minute: when a website booking was not paid in time, ask the website to close its payment page and cancel it.
 * Reads the database first, so nothing is sent while there is nothing to do. */
export async function runUnpaidOrders(env:SchedulerEnv&{DB:D1Database},send:typeof fetch=fetch){
 if(!await env.DB.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='website_orders'").first())return;
 if(!await env.DB.prepare(`SELECT 1 AS ok FROM website_orders WHERE ${UNPAID_WHERE} LIMIT 1`).bind(unpaidSince()).first())return;
 const signed=await signScheduler(UNPAID_SWEEP,env.PLANNER_PUBLISH_SIGNING_KEY||env.PLANNER_META_SCHEDULER_SECRET||'');
 const response=await send('https://planner.localalike.com/api/internal/unpaid-orders',{method:'POST',redirect:'manual',body:UNPAID_SWEEP,signal:AbortSignal.timeout(55000),
  headers:{'Content-Type':'text/plain','X-Planner-Timestamp':signed.timestamp,'X-Planner-Signature':signed.signature}});
 if(!response.ok)throw Error('Unpaid bookings response '+response.status);
}
