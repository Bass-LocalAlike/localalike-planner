/** Read-only account totals. Incomplete evidence must never look like zero spend. */
type GraphResult={data?:unknown;paging?:{next?:string}};
type GraphRead=(path:string,params:Record<string,string>)=>Promise<GraphResult>;
export type AdSpendSummary={status:'complete'|'partial'|'unavailable';amount:number|null;currency:string|null;accountsRead:number;accountsTotal:number;warnings:string[]};
type Account={id:string;currency:string|null};
const currency=(value:unknown)=>typeof value==='string'&&/^[A-Z]{3}$/.test(value)?value:null;
export async function readAdSpend(read:GraphRead,since:string,until:string):Promise<AdSpendSummary>{
 const unavailable=(warning:string):AdSpendSummary=>({status:'unavailable',amount:null,currency:null,accountsRead:0,accountsTotal:0,warnings:[warning]});
 let listing:GraphResult;
 try{listing=await read('me/adaccounts',{fields:'id,currency',limit:'100'});}catch{return unavailable('Ad spend unavailable: connected ad accounts could not be read.');}
 if(!Array.isArray(listing.data))return unavailable('Ad spend unavailable: the account response was incomplete.');
 const accounts=[...new Map(listing.data.filter((row):row is Record<string,unknown>=>!!row&&typeof row==='object'&&typeof row.id==='string').map(row=>[String(row.id),{id:String(row.id),currency:currency(row.currency)}])).values()] as Account[];
 if(!accounts.length)return unavailable('Ad spend unavailable: no readable ad accounts were returned.');
 const rows=await Promise.all(accounts.map(async account=>{
  try{
   const result=await read(`${account.id}/insights`,{fields:'spend,account_currency',time_range:JSON.stringify({since,until})});
   if(!Array.isArray(result.data)||result.paging?.next||!account.currency)return null;
   let amount=0;
   for(const row of result.data){
    if(!row||typeof row!=='object')return null;
    const item=row as Record<string,unknown>,raw=item.spend;
    if((typeof raw!=='number'&&typeof raw!=='string')||String(raw).trim()==='')return null;
    const value=Number(raw);
    if(!Number.isFinite(value)||value<0||(item.account_currency!=null&&currency(item.account_currency)!==account.currency))return null;
    amount+=value;
   }
   return {amount,currency:account.currency};
  }catch{return null;}
 }));
 const known=rows.filter((row):row is {amount:number;currency:string}=>row!==null),warnings:string[]=[];
 if(known.length!==accounts.length)warnings.push(`Ad spend incomplete: ${known.length} of ${accounts.length} accounts could be verified.`);
 if(listing.paging?.next||accounts.length!==listing.data.length)warnings.push('Ad spend incomplete: not all connected accounts could be verified.');
 const currencies=new Set(known.map(row=>row.currency));
 if(currencies.size>1)warnings.push('Ad spend total unavailable: connected accounts use different currencies.');
 const complete=!warnings.length&&known.length===accounts.length&&currencies.size===1;
 return {status:complete?'complete':known.length?'partial':'unavailable',amount:complete?known.reduce((sum,row)=>sum+row.amount,0):null,currency:complete?known[0].currency:null,accountsRead:known.length,accountsTotal:accounts.length,warnings};
}
export function adSpendLabel(summary:Pick<AdSpendSummary,'amount'|'currency'>|undefined){
 return summary?.amount!=null&&Number.isFinite(summary.amount)&&summary.currency?`${summary.currency} ${summary.amount.toLocaleString('en-US',{maximumFractionDigits:2})}`:'Unavailable';
}
export function adSpendDescription(summary:AdSpendSummary|undefined){
 return summary?.status==='complete'?'Connected-account total; not a campaign budget check':summary?.status==='partial'?`Incomplete account data (${summary.accountsRead}/${summary.accountsTotal}); total withheld`:'Account spend could not be verified';
}
