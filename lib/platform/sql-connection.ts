import postgres from 'postgres';
import {scoped} from './request-scope';
import {queuedDatabase} from '../database-queue.mjs';
/**
 * One SQL client for the Supabase database.
 * On Cloudflare Workers the connection goes through the Hyperdrive binding `PLANNER_SQL`: a Worker
 * that opens the database address directly hangs on data routes. Elsewhere (Node hosts, tests) it
 * connects to the checked address with TLS as before.
 */
function hyperdrive():string|undefined{
 const context=(globalThis as unknown as Record<symbol,{env?:{PLANNER_SQL?:{connectionString?:string}}}|undefined>)[Symbol.for('__cloudflare-context__')];
 return context?.env?.PLANNER_SQL?.connectionString||undefined;
}
export function sqlConnection(url:string){
 return scoped('supabase',()=>{
  const pooled=hyperdrive();
  return queuedDatabase(pooled?postgres(pooled,{prepare:false,max:2,idle_timeout:5,connect_timeout:10}):postgres(url,{prepare:false,max:2,idle_timeout:5,connect_timeout:10,ssl:'require'}));
 });
}