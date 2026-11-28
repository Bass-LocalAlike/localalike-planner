/** Server-to-server D1 port. No browser endpoint or database credential is exported. */
export type SqlValue=string|number|null;
export type Query={sql:string;params:SqlValue[]};
export type QueryResult<T=Record<string,unknown>>={success:boolean;results:T[];meta:Record<string,number|string|boolean>};
export type QueryTransport=(queries:Query[])=>Promise<QueryResult[]>;
export class RemoteStatement {
 constructor(readonly owner:RemoteDatabase,readonly query:Query){}
 bind(...values:unknown[]){
  if(values.some(v=>v!==null&&typeof v!=='string'&&!(typeof v==='number'&&Number.isFinite(v))))throw Error('Unsupported database bind value.');
  return new RemoteStatement(this.owner,{sql:this.query.sql,params:values as SqlValue[]});
 }
 async all<T=Record<string,unknown>>(){return (await this.owner.execute([this.query]))[0] as QueryResult<T>;}
 async run<T=Record<string,unknown>>(){return this.all<T>();}
 async first<T=Record<string,unknown>>(column?:string):Promise<T|null>{const row=(await this.all<Record<string,unknown>>()).results[0];if(!row)return null;if(column!==undefined){if(!Object.prototype.hasOwnProperty.call(row,column))throw Error('Requested database column is unavailable.');return row[column] as T;}return row as T;}
 async raw<T=unknown[]>(options?:{columnNames?:boolean}){const rows=(await this.all<Record<string,unknown>>()).results,columns=Object.keys(rows[0]||{}),values=rows.map(row=>columns.map(k=>row[k]));return (options?.columnNames?[columns,...values]:values) as T[];}
}
export class RemoteDatabase {
 constructor(private transport:QueryTransport){}
 prepare(sql:string){if(!sql.trim())throw Error('SQL is required.');return new RemoteStatement(this,{sql,params:[]});}
 async execute(queries:Query[]){const result=await this.transport(queries);if(result.length!==queries.length||result.some(r=>r.success!==true||!Array.isArray(r.results)))throw Error('Database did not confirm all statements. Do not repeat an uncertain write.');return result;}
 async batch<T=Record<string,unknown>>(statements:RemoteStatement[]){if(statements.some(s=>s.owner!==this))throw Error('Statements belong to different databases.');if(!statements.length)return [];return this.execute(statements.map(s=>s.query)) as Promise<QueryResult<T>[]>;}
}
export function createRemoteTransport(config:{url:string;secret:string},send:typeof fetch=fetch):QueryTransport {
 const url=new URL(config.url);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('A private HTTPS database bridge URL is required.');
 if(config.secret.length<32)throw Error('The database bridge secret is not configured.');
 return async queries=>{
  const body=JSON.stringify({queries}),timestamp=String(Date.now()),key=await crypto.subtle.importKey('raw',new TextEncoder().encode(config.secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const signature=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(timestamp+'.'+body)))).map(b=>b.toString(16).padStart(2,'0')).join('');
  // Never retry automatically: a lost response may follow a committed write.
  const response=await send(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-Planner-Timestamp':timestamp,'X-Planner-Signature':signature},body,cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('Database bridge unavailable ('+response.status+'). Your pending save must be reviewed before retrying.');
  const result=await response.json() as {results?:QueryResult[]};if(!Array.isArray(result.results))throw Error('Invalid database bridge response.');return result.results;
 };
}
