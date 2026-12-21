// What an API may say when it fails: our own sentences pass, technical detail does not.
import assert from 'node:assert/strict';
import {shown,GENERIC_ERROR} from '../lib/shown-error.ts';
const quiet=console.error;console.error=()=>{};
for(const ours of ['Choose a project or tour.','This page is read only for your account','Reload before editing.','ชื่อยาวเกินไป','(#100) Pages Public Content Access requires review'])assert.equal(shown(new Error(ours)),ours);
for(const leak of ['D1_ERROR: no such table: website_orders: SQLITE_ERROR','relation "members" does not exist','duplicate key value violates unique constraint "members_pkey"','SELECT id FROM members WHERE email = $1','fetch failed','connect ECONNREFUSED 10.0.0.5:5432',"Cannot read properties of undefined (reading 'email')",'Unexpected token < in JSON at position 0','x is not a function','at handler (E:\\app\\api\\roles\\route.ts:12:3)','x'.repeat(401)])assert.equal(shown(new Error(leak)),GENERIC_ERROR,leak);
assert.equal(shown(new Error('fetch failed'),'Could not load roles'),'Could not load roles');assert.equal(shown(null,'Fallback'),'Fallback');assert.equal(shown('Plain text'),'Plain text');
console.error=quiet;console.log('shown error checks passed');
