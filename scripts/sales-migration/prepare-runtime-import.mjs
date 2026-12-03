import fs from 'node:fs';import {runtimeState} from './runtime-state.mjs';
const input=process.argv[2]||'migration-private/sales-after-formula.native.json',out='migration-private/runtime-import';
if(!input.startsWith('migration-private/'))throw Error('Use private input');
const state=runtimeState(JSON.parse(fs.readFileSync(input,'utf8')));fs.mkdirSync(out,{recursive:true,mode:0o700});
const q=v=>"'"+String(v).replaceAll("'","''")+"'",j=v=>q(JSON.stringify(v))+'::jsonb';let i=0;
const write=sql=>fs.writeFileSync(out+'/'+String(i++).padStart(3,'0')+'.sql',sql,{mode:0o600});
write("insert into sales_runtime.datasets(id) values ('preview') on conflict do nothing;");
for(const [name,table] of Object.entries(state)){
 const {rows,...definition}=table;
 write(`insert into sales_runtime.table_definitions(dataset_id,table_name,definition) values('preview',${q(name)},${j(definition)}) on conflict do nothing;\ninsert into sales_runtime.records(dataset_id,table_name,source_position,record_id,cell_values) select 'preview',${q(name)},r.source_position,r.record_id,r.cell_values from jsonb_to_recordset(${j(rows.map((values,p)=>({source_position:p,record_id:String(values[0]??''),cell_values:values})))}) as r(source_position integer,record_id text,cell_values jsonb) on conflict do nothing;`);
}
console.log(JSON.stringify({chunks:i,tables:Object.keys(state).length,rows:Object.values(state).reduce((n,t)=>n+t.rows.length,0)}));
