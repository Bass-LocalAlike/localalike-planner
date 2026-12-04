import assert from 'node:assert/strict';import {compileJournalSQL} from '../lib/marketing/journal-database.mjs';
assert.equal(compileJournalSQL('SELECT task FROM workforce_journal_heads WHERE task=?'), 'SELECT task FROM marketing_runtime.journal_heads WHERE task=$1');
assert.equal(compileJournalSQL('INSERT OR IGNORE INTO workforce_journal_events(task,event_hash,payload) VALUES (?,?,?)'),'INSERT INTO marketing_runtime.journal_events(task,event_hash,payload) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING');
assert.throws(()=>compileJournalSQL('SELECT * FROM workforce_journal_heads; DELETE FROM workforce_journal_heads'),/Unsupported/);
console.log('Marketing journal query boundary passed');
