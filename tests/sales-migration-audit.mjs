import assert from 'node:assert/strict';
import { auditSnapshot } from '../scripts/sales-migration/audit-snapshot.mjs';
const names=['SALES PIPELINE','CUSTOMERS','CONTACTS','ITINERARY BOARD','TOUR OPERATIONS','TASKS & FOLLOWUPS','INVOICES','PAYMENTS','TARGETS','STATUS EVENTS','MONTH-END SNAPSHOTS'];
const snapshot=()=>({tables:Object.fromEntries(names.map(n=>[n,{headers:['ID'],rows:[]}]))});
const row=(id,values)=>({id,version:'source-version',values});
let s=snapshot();
s.tables['SALES PIPELINE'].rows=[row('B1',{'Quoted Value (THB)':'9007199254740993.25'}),row('B2',{'Quoted Value (THB)':''})];
s.tables.INVOICES.rows=[row('I1',{'Booking ID':'B1'})];
s.tables.PAYMENTS.rows=[row('P1',{'Booking ID':'B1','Invoice ID (optional)':'I1','Amount Received (THB)':'10.10'})];
let result=auditSnapshot(s);
assert.equal(result.ok,true);
assert.deepEqual(result.money['SALES PIPELINE/Quoted Value (THB)'],{known:1,unknown:1,totalMinor:'900719925474099325'});
s.tables.PAYMENTS.rows[0].values['Booking ID']='B2';
assert.ok(auditSnapshot(s).issues.some(x=>x.code==='cross_booking_reference'));
s.tables.PAYMENTS.rows.push(row('P1',{'Booking ID':'missing','Amount Received (THB)':'1,000'}));
result=auditSnapshot(s);
for (const code of ['duplicate_id','broken_reference','invalid_money']) assert.ok(result.issues.some(x=>x.code===code));
assert.ok(!JSON.stringify(result).includes('source-version'));
s=snapshot(); delete s.tables.CONTACTS;
assert.equal(auditSnapshot(s).ok,false);
assert.throws(()=>auditSnapshot({}));

s=snapshot();
s.tables.TARGETS.rows=[row('2026',{Year:'2026',Month:'1','Owner / Team':'Team'}),row('2026',{Year:'2026',Month:'2','Owner / Team':'Team'})];
assert.equal(auditSnapshot(s).ok,true);
s.tables.TARGETS.rows.push(row('2026',{Year:'2026',Month:'1','Owner / Team':'Team'}));
assert.ok(auditSnapshot(s).issues.some(x=>x.code==='duplicate_composite_key'));

console.log('Sales migration snapshot audit tests passed');
