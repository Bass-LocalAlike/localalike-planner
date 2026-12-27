export async function signScheduler(body:string,secret:string,timestamp=String(Date.now())){
 if(secret.length<32)throw Error('Scheduler is not configured.');
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const signature=[...new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(timestamp+'.'+body)))].map(v=>v.toString(16).padStart(2,'0')).join('');return {timestamp,signature};
}
export async function verifyScheduler(request:Request,body:string,secret:string){
 if(secret.length<32||request.headers.has('origin')||request.method!=='POST')return false;
 const timestamp=request.headers.get('x-planner-timestamp')||'',sig=request.headers.get('x-planner-signature')||'';
 if(!/^\d{13}$/.test(timestamp)||Math.abs(Date.now()-Number(timestamp))>30000||!/^[a-f0-9]{64}$/.test(sig))return false;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('HMAC',key,Uint8Array.from(sig.match(/../g)!,v=>parseInt(v,16)),new TextEncoder().encode(timestamp+'.'+body));
}

/** A key of its own for the minute-by-minute close of unpaid website bookings, derived from the shared Worker secret:
 * a publishing or sync signature never authorizes it, nor the reverse. Empty when the shared secret is not set. */
export async function paymentExpiryKey(env:{PLANNER_PUBLISH_SIGNING_KEY?:string}){
 const shared=env.PLANNER_PUBLISH_SIGNING_KEY||'';
 if(shared.length<32)return '';
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(shared),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const scoped=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('planner.localalike.com/payment-expiry/v1'));
 return [...new Uint8Array(scoped)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
export const PAYMENT_EXPIRY_BODY='payment-expiry:close-unpaid-bookings';

/** Derive a separate hourly sync key from the shared Worker secret.
 * A signature for a publishing job must never authorize a sync or vice versa.
 * Installations without the shared key retain their existing sync-only secret. */
export async function metaSyncKey(env:{PLANNER_PUBLISH_SIGNING_KEY?:string;PLANNER_META_SCHEDULER_SECRET?:string}){
 const shared=env.PLANNER_PUBLISH_SIGNING_KEY;
 if(!shared)return env.PLANNER_META_SCHEDULER_SECRET||'';
 if(shared.length<32)throw Error('Scheduler is not configured.');
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(shared),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const scoped=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('planner.localalike.com/meta-sync/v1'));
 return [...new Uint8Array(scoped)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
