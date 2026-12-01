import {env} from 'cloudflare:workers';
import {encryptValue,decryptValue} from './secure-value';
import {receiptWrite,type ReceiptRecovery,type SaveReceipt} from './save-receipt-core';
function canonical(value:any):string{if(value===null||typeof value!=='object')return JSON.stringify(value);if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';}
export async function queuedWrite(request:Request,email:string,scope:string,body:Record<string,unknown>,execute:()=>Promise<any>,recovery:ReceiptRecovery={}){
 if(request.headers.get('X-Background-Save')!=='1')return execute();
 if(request.headers.get('X-Save-Owner')?.toLowerCase()!==email.toLowerCase())throw Error('This save belongs to another account. Sign in with the account that queued it.');
 const id=String(body.requestId||'');if(!/^[A-Za-z0-9._:-]{8,100}$/.test(id))throw Error('A stable request ID is required.');
 const db=env.DB;if(!db)throw Error('Background save storage is unavailable. Your queued change is retained.');
 // Validate encryption before claiming or mutating the sheet.
 await encryptValue('{}');
 await db.prepare('CREATE TABLE IF NOT EXISTS dashboard_save_receipts (request_key TEXT PRIMARY KEY, request_hash TEXT NOT NULL, status TEXT NOT NULL, encrypted_result TEXT, created_at TEXT NOT NULL)').run();
 const key=email.toLowerCase()+':'+scope+':'+id;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(JSON.parse(JSON.stringify(body)))));
 const hash=Array.from(new Uint8Array(digest)).map(n=>n.toString(16).padStart(2,'0')).join('');
 return receiptWrite({claim:async(k,h)=>{const r=await db.prepare("INSERT OR IGNORE INTO dashboard_save_receipts (request_key,request_hash,status,created_at) VALUES (?,?,'processing',?)").bind(k,h,new Date().toISOString()).run();return r.meta.changes===1;},read:async k=>db.prepare('SELECT request_hash AS hash,status,encrypted_result AS result,created_at AS createdAt FROM dashboard_save_receipts WHERE request_key=?').bind(k).first<SaveReceipt>(),complete:async(k,result)=>{await db.prepare("UPDATE dashboard_save_receipts SET status='saved',encrypted_result=? WHERE request_key=?").bind(result,k).run();}},key,hash,execute,encryptValue,decryptValue,recovery);
}
