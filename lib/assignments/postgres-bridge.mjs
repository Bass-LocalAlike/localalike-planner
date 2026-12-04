// Private fixed-schema adapter for the existing revision/receipt store. No browser SQL.
export function compileWorkSQL(sql){
 if(!/^(SELECT|INSERT|UPDATE)\b/i.test(sql)||/;|--|\/\*/.test(sql))throw Error('Unsupported work query');
 const ignore=/^INSERT OR IGNORE\b/i.test(sql);let input=sql.replace(/^INSERT OR IGNORE\b/i,'INSERT'),out='',quoted=false,index=0;
 for(let i=0;i<input.length;i++){const c=input[i];if(c==="'"){out+=c;if(quoted&&input[i+1]==="'"){out+=input[++i];continue;}quoted=!quoted;}else out+=c==='?'&&!quoted?'$'+(++index):c;}
 out=out.replace(/\b(assignment_requests|assignment_request_receipts|assignment_request_events|execution_tasks|execution_task_receipts|work_refs|work_followups|work_duty_receipts|work_duty_events|work_notices)\b/g,name=>'work_runtime.'+({execution_tasks:'tasks',execution_task_receipts:'task_receipts'}[name]||name));
 if(ignore)out+=' ON CONFLICT DO NOTHING';return out;
}
export function workDatabase(sql){
 const run=async(client,s)=>client.unsafe(compileWorkSQL(s.query),s.values);
 return {kind:'supabase',prepare(query){return {query,values:[],bind(...values){return {...this,values};},async first(){return (await run(sql,this))[0]||null;},async all(){return {results:await run(sql,this)};},async run(){const rows=await run(sql,this);return {meta:{changes:rows.count}};}};},async batch(statements,guard){return sql.begin(async tx=>{const first=statements[0];if(!/^INSERT OR IGNORE INTO (assignment_request_receipts|execution_task_receipts|work_duty_receipts)\b/.test(first?.query||'')||typeof first.values[3]!=='string')throw Error('A work mutation receipt must lead the transaction');await tx.unsafe('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[first.values[3]]);if(guard)await guard();const result=[];for(const s of statements){const rows=await run(tx,s);result.push({results:rows,meta:{changes:rows.count}});}if(guard)await guard();return result;});}};
}
