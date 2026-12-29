const hex=(bytes:ArrayBuffer|Uint8Array)=>[...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('');
const hmacKey=(secret:string,use:'sign'|'verify')=>crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,[use]);
/** What the single-use signature covers. The "v2:" start keeps it apart from the first format (digits first), so
 * one can never be passed off as the other. */
const onceText=(timestamp:string,nonce:string,body:string)=>'v2:'+timestamp+'.'+nonce+'.'+body;

/**
 * Signs one scheduler call. `timestamp` and `signature` are the first format, which a receiver released before
 * single-use calls still needs. `once` holds two more headers: a random value used for this call only and a second
 * signature that also covers it. A receiver that knows them accepts the call once and refuses a copy of it.
 */
export async function signScheduler(body:string,secret:string,timestamp=String(Date.now())){
 if(secret.length<32)throw Error('Scheduler is not configured.');
 const key=await hmacKey(secret,'sign'),sign=async(text:string)=>hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(text)));
 const nonce=hex(crypto.getRandomValues(new Uint8Array(16)));
 return {timestamp,signature:await sign(timestamp+'.'+body),nonce,once:{'X-Planner-Nonce':nonce,'X-Planner-Signature-V2':await sign(onceText(timestamp,nonce,body))}};
}
/** `once` records a call's random value and answers false if it was already recorded. `required` refuses the first
 * format, which carries no such value and so could be sent again within its 30 seconds. */
export type SchedulerGuard={once?:(nonce:string,expires:number)=>Promise<boolean>;required?:boolean};
export async function verifyScheduler(request:Request,body:string,secret:string,guard:SchedulerGuard={}){
 if(secret.length<32||request.headers.has('origin')||request.method!=='POST')return false;
 const timestamp=request.headers.get('x-planner-timestamp')||'';
 if(!/^\d{13}$/.test(timestamp)||Math.abs(Date.now()-Number(timestamp))>30000)return false;
 const check=async(sig:string,text:string)=>/^[a-f0-9]{64}$/.test(sig)&&crypto.subtle.verify('HMAC',await hmacKey(secret,'verify'),Uint8Array.from(sig.match(/../g)!,v=>parseInt(v,16)),new TextEncoder().encode(text));
 const nonce=request.headers.get('x-planner-nonce'),proof=request.headers.get('x-planner-signature-v2');
 if(nonce!==null||proof!==null){
  // A single-use call. It is never judged by the first format: a wrong or already used value refuses it outright.
  if(!guard.once||!/^[a-f0-9]{32}$/.test(nonce||'')||!await check(proof||'',onceText(timestamp,nonce!,body)))return false;
  // Remembered for as long as its timestamp would still be accepted, and a little longer.
  try{return await guard.once(nonce!,Number(timestamp)+90000)===true;}catch{return false;}
 }
 if(guard.required)return false;
 return check(request.headers.get('x-planner-signature')||'',timestamp+'.'+body);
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
