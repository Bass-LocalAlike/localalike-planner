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
