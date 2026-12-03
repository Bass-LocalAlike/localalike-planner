import {readFileSync,writeFileSync} from 'node:fs';
import {runtimeState} from './runtime-state.mjs';
import {calculateDatabase} from '../../lib/sales-master/database-calculations.mjs';
const state=runtimeState(JSON.parse(readFileSync('migration-private/sales-after-formula.native.json','utf8'))),before=structuredClone(state);
calculateDatabase(state);
const mismatches=[];
for(const [name,t] of Object.entries(state))for(let r=0;r<t.rows.length;r++)for(const field of t.calculatedFields){const c=t.headers.indexOf(field),old=String(before[name].rows[r]?.[c]??''),value=String(t.rows[r]?.[c]??'');if(old!==value)mismatches.push({table:name,row:r+2,field});}
writeFileSync('migration-private/calculation-parity.json',JSON.stringify({mismatches}),{mode:0o600});
writeFileSync('migration-private/runtime-state.json',JSON.stringify(before),{mode:0o600});
console.log(JSON.stringify({tables:Object.keys(state).length,mismatchCount:mismatches.length,mismatches:mismatches.slice(0,20)}));
process.exitCode=mismatches.length?1:0;
