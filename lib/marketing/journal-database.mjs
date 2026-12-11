// Adapter restricted to the three migrated conversation tables.
export function compileJournalSQL(query){
 if(!/^(SELECT|INSERT|UPDATE)\b/i.test(query)||/;|--|\/\*/.test(query))throw Error('Unsupported conversation query');
 const ignore=/^INSERT OR IGNORE\b/i.test(query);let input=query.replace(/^INSERT OR IGNORE\b/i,'INSERT'),out='',quoted=false,index=0;
 for(let i=0;i<input.length;i++){const c=input[i];if(c==="'"){out+=c;if(quoted&&input[i+1]==="'"){out+=input[++i];continue;}quoted=!quoted;}else out+=c==='?'&&!quoted?'$'+(++index):c;}
 out=out.replace(/\bworkforce_journal_(heads|events|receipts)\b/g,(_,t)=>'marketing_runtime.journal_'+t);
 if(ignore)out+=' ON CONFLICT DO NOTHING';return out;
}
export function journalDatabase(sql){
 // Postgres bigint values arrive as strings with postgres.js. The journal's
 // optimistic concurrency checks use numeric revisions (as did D1/SQLite).
 const run=async(client,s)=>(await client.unsafe(compileJournalSQL(s.query),s.values)).map(row=>{
  if(!Object.hasOwn(row,'revision'))return row;
  const revision=Number(row.revision);
  if(!Number.isSafeInteger(revision)||revision<0)throw Error('Invalid conversation revision. Keep the original request.');
  return {...row,revision};
 });
 return {prepare(query){return {query,values:[],bind(...values){return {...this,values};},async first(){return (await run(sql,this))[0]||null;},async all(){return {results:await run(sql,this)};},async run(){return run(sql,this);}};},async batch(statements){return sql.begin(async tx=>{const s=statements[0];if(!s)return [];const task=s.values[/journal_receipts/.test(s.query)?1:0];if(typeof task!=='string')throw Error('Conversation task lock required');await tx.unsafe('select pg_advisory_xact_lock(hashtextextended($1,0))',[task]);const [c]=await tx`select ready,writes_enabled from marketing_runtime.datasets where id='live'`;if(!c?.ready||!c.writes_enabled)throw Error('Conversation migration is being verified. Keep the original request.');const result=[];for(const statement of statements)result.push(await run(tx,statement));return result;});}};
}
