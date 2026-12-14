import assert from 'node:assert/strict';import {compileJournalSQL,journalDatabase} from '../lib/marketing/journal-database.mjs';
assert.equal(compileJournalSQL('SELECT task FROM workforce_journal_heads WHERE task=?'), 'SELECT task FROM marketing_runtime.journal_heads WHERE task=$1');
assert.equal(compileJournalSQL('INSERT OR IGNORE INTO workforce_journal_events(task,event_hash,payload) VALUES (?,?,?)'),'INSERT INTO marketing_runtime.journal_events(task,event_hash,payload) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING');
assert.throws(()=>compileJournalSQL('SELECT * FROM workforce_journal_heads; DELETE FROM workforce_journal_heads'),/Unsupported/);
// Match postgres.js bigint decoding, including existing heads after a first save.
for(const value of ['7',7,7n]){
 const db=journalDatabase({unsafe:async()=>[{task:'T900',revision:value,metadata:'{}'}]});
 const head=await db.prepare('SELECT task,revision FROM workforce_journal_heads WHERE task=?').bind('T900').first();
 assert.equal(head.revision,7);assert.equal(head.revision!==7,false,'must not falsely reject the current revision');
 assert.equal((await db.prepare('SELECT revision FROM workforce_journal_heads').all()).results[0].revision,7);
}
for(const revision of ['9007199254740993','invalid',-1,1.5]){
 const db=journalDatabase({unsafe:async()=>[{revision}]});
 await assert.rejects(()=>db.prepare('SELECT revision FROM workforce_journal_heads').first(),/Invalid conversation revision/);
}
console.log('Marketing journal query boundary passed');
