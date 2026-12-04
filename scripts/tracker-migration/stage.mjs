import {openSync,closeSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {canonical,digest} from './snapshot.mjs';
import {PROTECTED_FIELDS} from './contract.mjs';
// A local SQLite rehearsal. No network client, production credentials or live-route switch.
export function stageSnapshot(snapshot,path=':memory:'){
 if(path!==':memory:')closeSync(openSync(path,'wx',0o600));
 const db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS source_rows(source_row INTEGER PRIMARY KEY,task_id TEXT NOT NULL,payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,revision TEXT NOT NULL,payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS receipts(request TEXT PRIMARY KEY,actor TEXT NOT NULL,fingerprint TEXT NOT NULL,result TEXT NOT NULL); CREATE TABLE IF NOT EXISTS archive_manifest(key TEXT PRIMARY KEY,payload TEXT NOT NULL);');
 if(db.prepare('SELECT count(*) n FROM source_rows').get().n)throw Error('Use a new rehearsal database; existing stages are never overwritten.');
 try{db.exec('BEGIN');for(const row of snapshot.archive)db.prepare('INSERT INTO source_rows VALUES (?,?,?)').run(row.sourceRow,row.taskId,canonical(row));for(const task of snapshot.tasks)db.prepare('INSERT INTO tasks VALUES (?,?,?)').run(task.id,task.version,canonical(task));for(const [key,payload]of Object.entries({headers:snapshot.headers,journals:snapshot.journals,sourceDigest:snapshot.sourceDigest,formulaDependencies:snapshot.formulaDependencies}))db.prepare('INSERT INTO archive_manifest VALUES (?,?)').run(key,canonical(payload));db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');db.close();throw e;}
 return db;
}
export function verifyStage(db,snapshot){const archived=db.prepare('SELECT payload FROM source_rows ORDER BY source_row').all().map(r=>JSON.parse(r.payload)),tasks=db.prepare('SELECT payload FROM tasks ORDER BY id').all().map(r=>JSON.parse(r.payload));if(canonical(archived)!==canonical(snapshot.archive)||canonical(tasks)!==canonical([...snapshot.tasks].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)))throw Error('Imported values differ from the source.');for(const [key,wanted]of Object.entries({headers:snapshot.headers,journals:snapshot.journals,sourceDigest:snapshot.sourceDigest,formulaDependencies:snapshot.formulaDependencies})){if(db.prepare('SELECT payload FROM archive_manifest WHERE key=?').get(key)?.payload!==canonical(wanted))throw Error('Archive manifest mismatch.');}return {allRowsEqual:true,allTaskValuesEqual:true,journalArchiveEqual:true,formulaArchiveEqual:true};}
// Synthetic write-contract probe only. An explicit verified schema is required;
// callers cannot accidentally promote this local experiment to an application backend.
export function rehearseUpdate(db,{actor,canEdit,id,expectedVersion,changes,requestId,schema,injectFailure=false}){
 if(!actor||!canEdit)throw Error('Access denied.');if(!schema?.verified||!Array.isArray(schema.fields))throw Error('Verified source schema required.');if(!/^[A-Za-z0-9._:-]{8,100}$/.test(requestId||''))throw Error('Valid request ID required.');
 const fingerprint=digest({actor,id,expectedVersion,changes}),old=db.prepare('SELECT * FROM receipts WHERE request=?').get(requestId);if(old){if(old.actor!==actor||old.fingerprint!==fingerprint)throw Error('Request identity mismatch.');return JSON.parse(old.result);}
 const stored=db.prepare('SELECT * FROM tasks WHERE id=?').get(id);if(!stored||stored.revision!==expectedVersion)throw Error('Task changed.');const task=JSON.parse(stored.payload),headers=JSON.parse(db.prepare('SELECT payload FROM archive_manifest WHERE key=?').get('headers').payload),values=[...task.values];
 if(!changes||!Object.keys(changes).length)throw Error('Changes required.');
 for(const [field,value]of Object.entries(changes)){const rule=schema.fields.find(f=>f.name===field),index=headers.indexOf(field);if(index<0||!rule?.editable||rule.id||rule.formulaControlled||PROTECTED_FIELDS.includes(field))throw Error('Protected field.');if(typeof value!=='string')throw Error('Text field required.');if(rule.options?.length&&value&&!rule.options.includes(value))throw Error('Invalid dropdown value.');values[index]=value;}
 const next={...task,values,version:digest({previous:stored.revision,requestId,values})},result={id,version:next.version};
 db.exec('BEGIN');try{const write=db.prepare('UPDATE tasks SET revision=?,payload=? WHERE id=? AND revision=?').run(next.version,canonical(next),id,expectedVersion);if(write.changes!==1)throw Error('Task changed.');if(injectFailure)throw Error('Synthetic receipt outage.');db.prepare('INSERT INTO receipts VALUES (?,?,?,?)').run(requestId,actor,fingerprint,canonical(result));db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}
}
