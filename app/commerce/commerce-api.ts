'use client';
import type {Product,Brand} from '@/lib/commerce/model';
import type {Order} from '@/lib/commerce/store';
export type Capabilities={view:boolean;manageProducts:boolean;editWebsite:boolean;manageStock:boolean;fulfil:boolean;viewCosts:boolean;editCosts:boolean;viewPayments:boolean;viewMoney:boolean;viewCustomers:boolean};
export type Row=Product&{missing:string[]};
export type BalanceRow={variantId:string;location:string;batch:string;expiresOn:string;onHand:number;reserved:number;damaged:number;expired:number;incoming:number};
export type Catalog={products:Row[];available:Record<string,number>;balances:BalanceRow[];can:Capabilities;brands:Brand[];today:string;actor:string};
export type {Order};
/** Empty or broken replies become a readable message; nothing typed is lost on failure. */
export async function call<T>(url:string,init?:RequestInit):Promise<T>{
 let r:Response;try{r=await fetch(url,{cache:'no-store',...init,signal:AbortSignal.timeout(45000),...(init?.body?{headers:{'Content-Type':'application/json'}}:{})});}catch{throw Error('Connection lost. Your changes are kept; try again.');}
 const text=await r.text().catch(()=>'');let body:T&{error?:string}={} as T&{error?:string};if(text.trim()){try{body=JSON.parse(text);}catch{throw Error(r.status>=500?'The server reply was incomplete. Try again.':'Unexpected reply. Refresh and try again.');}}
 if(!r.ok)throw Error(body.error||(r.status===401?'Your sign-in expired. Sign in again.':r.status===403?'Not available for your account.':'Not saved. Try again.'));return body;
}
export const post=<T,>(body:Record<string,unknown>)=>call<T>('/api/commerce',{method:'POST',body:JSON.stringify(body)});
export const mutation=()=>'cm-'+crypto.randomUUID();
export const baht=(n:number)=>'฿'+Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2});
