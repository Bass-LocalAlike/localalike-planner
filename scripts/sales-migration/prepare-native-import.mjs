import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
const input=resolve(process.argv[2]||'migration-private/sales-before-formula.native.json');
const out=resolve(process.argv[3]||'migration-private/native-import');
if (!input.includes('/migration-private/') || !out.includes('/migration-private/')) throw Error('Use the ignored migration-private directory');
const bytes=readFileSync(input), snapshot=JSON.parse(bytes), sha=createHash('sha256').update(bytes).digest('hex');
if(snapshot.kind!=='sales-native-cells-v1'||!Array.isArray(snapshot.sheets)) throw Error('Invalid native snapshot');
const quote=v=>"'"+String(v).replaceAll("'","''")+"'";
const json=v=>quote(JSON.stringify(v))+'::jsonb';
const source='1v0OKkTFnIgTRttU1cPHg1WL-fUiHCv9n_ZFnyZGSWOA';
const run=`(select id from sales_private.import_runs where source_identity=${quote(source)} and snapshot_sha256=${quote(sha)})`;
mkdirSync(out,{recursive:true,mode:0o700});
const manifest={kind:snapshot.kind,source,sha,capturedAt:snapshot.capturedAt,tables:[],scope:'Native cell snapshot; not a validated application dataset',atomicSourceCapture:false};
const queries=[], verifications=[];
queries.push(`insert into sales_private.import_runs(source_identity,source_captured_at,snapshot_sha256,manifest) values (${quote(source)},${quote(snapshot.capturedAt)},${quote(sha)},${json({kind:snapshot.kind,atomicSourceCapture:false,sheetCount:snapshot.sheets.length})}) on conflict(source_identity,snapshot_sha256) do nothing;`);
for(const resource of snapshot.sheets){
 const sheet=resource.sheets[0],name=sheet.properties.title,data=sheet.data[0];
 if(data.startRow&&data.startRow!==0)throw Error('Snapshot must start at row 1');
 const raw=data.rowData||[], headers=raw[0]?.values||[];
 const rows=raw.slice(1).map((record,i)=>({source_position:i,source_id:record.values?.[0]?.effectiveValue?.stringValue??(record.values?.[0]?.effectiveValue?.numberValue===undefined?null:String(record.values[0].effectiveValue.numberValue)),source_version:null,raw_record:record}));
 const declared=sheet.properties.gridProperties.rowCount;
 if(raw.length>declared)throw Error('Range exceeds sheet');
 manifest.tables.push({name,rows:rows.length,gridRows:declared,gridColumns:sheet.properties.gridProperties.columnCount});
 queries.push(`insert into sales_private.source_tables(run_id,table_name,headers,source_row_count) values (${run},${quote(name)},${json(headers)},${rows.length}) on conflict(run_id,table_name) do nothing;`);
 let batch=[];let size=0;
 const flush=()=>{if(!batch.length)return;verifications.push(`select count(*) filter(where a.raw_record is distinct from r.raw_record or a.source_id is distinct from r.source_id or a.source_version is distinct from r.source_version) as mismatches from jsonb_to_recordset(${json(batch)}) as r(source_position integer,source_id text,source_version text,raw_record jsonb) left join sales_private.source_rows a on a.run_id=${run} and a.table_name=${quote(name)} and a.source_position=r.source_position;`);queries.push(`insert into sales_private.source_rows(run_id,table_name,source_position,source_id,source_version,raw_record) select ${run},${quote(name)},r.source_position,r.source_id,r.source_version,r.raw_record from jsonb_to_recordset(${json(batch)}) as r(source_position integer,source_id text,source_version text,raw_record jsonb) on conflict(run_id,table_name,source_position) do nothing;`);batch=[];size=0;};
 for(const row of rows){const len=JSON.stringify(row).length;if(size+len>700000)flush();batch.push(row);size+=len;}flush();
}
// Statements are idempotent for one immutable captured snapshot, never overwrite another run.
queries.forEach((q,i)=>writeFileSync(resolve(out,String(i).padStart(3,'0')+'.sql'),'begin;\n'+q+'\ncommit;\n',{mode:0o600}));
verifications.forEach((q,i)=>writeFileSync(resolve(out,'verify-'+String(i).padStart(3,'0')+'.sql'),q,{mode:0o600}));
writeFileSync(resolve(out,'manifest.json'),JSON.stringify({...manifest,statements:queries.length},null,2),{mode:0o600});
console.log(JSON.stringify({sha,statements:queries.length,tables:manifest.tables.length,out}));
