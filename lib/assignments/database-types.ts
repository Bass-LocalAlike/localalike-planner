export interface WorkStatement {bind(...values:unknown[]):WorkStatement;first<T=Record<string,unknown>>():Promise<T|null>;all<T=Record<string,unknown>>():Promise<{results:T[]}>;run():Promise<unknown>}
export interface WorkDatabase {kind?:'supabase';prepare(query:string):WorkStatement;batch(statements:WorkStatement[],guard?:()=>Promise<void>):Promise<unknown[]>}
