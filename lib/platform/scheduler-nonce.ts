import {env} from 'cloudflare:workers';
import {oncePerDatabase} from '@/lib/once-per-database';
import type {SchedulerGuard} from '@/lib/platform/scheduler-security';

type Store=Pick<D1Database,'prepare'>;
/**
 * Records the random value of a signed scheduler call. True the first time, false for a copy of the same call, and
 * false when it cannot be recorded, so a call that cannot be checked is refused. The table is made on first use;
 * rows are removed once their call's timestamp is too old to be accepted anyway.
 */
export async function recordSchedulerNonce(nonce:string,expires:number,db:Store|undefined=env.DB as Store|undefined){
 if(!db)return false;
 await oncePerDatabase(db,'portable_scheduler_nonces_v1',()=>db.prepare('CREATE TABLE IF NOT EXISTS portable_scheduler_nonces (nonce TEXT PRIMARY KEY NOT NULL, expires INTEGER NOT NULL)').run());
 const first=await db.prepare('INSERT INTO portable_scheduler_nonces (nonce,expires) VALUES (?,?) ON CONFLICT(nonce) DO NOTHING RETURNING nonce').bind(nonce,expires).first();
 if(!first)return false;
 await db.prepare('DELETE FROM portable_scheduler_nonces WHERE expires<?').bind(Date.now()).run().catch(()=>null);
 return true;
}

/**
 * How the three scheduler routes check a call. A call that carries a single-use value is accepted once.
 * Until PLANNER_SCHEDULER_NONCE is "required", a call in the first format (no such value) is still accepted, so the
 * scheduler Worker and this application can be released in either order. Set it once the scheduler Worker
 * (cloudflare/wrangler.database-bridge.jsonc) sends the value; from then on a captured call cannot be sent again.
 */
export function schedulerGuard():SchedulerGuard{
 return {once:(nonce,expires)=>recordSchedulerNonce(nonce,expires),required:process.env.PLANNER_SCHEDULER_NONCE==='required'};
}
