import {addDecimal} from './decimal.mjs';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Input: { tables: { 'SHEET NAME': { headers: [...], rows: [{id,version,values}] } } }.
// This checks a complete, unfiltered snapshot. It never connects or writes to either source.
const required = ['SALES PIPELINE','CUSTOMERS','CONTACTS','ITINERARY BOARD','TOUR OPERATIONS','TASKS & FOLLOWUPS','INVOICES','PAYMENTS','TARGETS','STATUS EVENTS','MONTH-END SNAPSHOTS'];
const relations = {
  CONTACTS: [['Customer ID','CUSTOMERS']],
  'SALES PIPELINE': [['Customer ID','CUSTOMERS'],['Primary Contact ID','CONTACTS'],['Itinerary ID','ITINERARY BOARD'],['Operation ID','TOUR OPERATIONS']],
  'ITINERARY BOARD': [['Booking ID','SALES PIPELINE',true]],
  'TOUR OPERATIONS': [['Booking ID','SALES PIPELINE',true],['Itinerary ID','ITINERARY BOARD']],
  'TASKS & FOLLOWUPS': [['Booking ID','SALES PIPELINE'],['Operation ID','TOUR OPERATIONS']],
  INVOICES: [['Booking ID','SALES PIPELINE',true]],
  PAYMENTS: [['Booking ID','SALES PIPELINE',true],['Invoice ID (optional)','INVOICES']],
};
const compositeKeys = { TARGETS: ['Year','Month','Owner / Team'], 'MONTH-END SNAPSHOTS': ['Month (1st day)','Snapshot As Of','Source Watermark'] };
const entities = new Set([...required.filter(n=>!compositeKeys[n]),'CRM ACTIVITIES','CUSTOMER FEEDBACK','AI RECOMMENDATIONS','AI REVISIONS','AI ACTION LOG','AI RULES']);
const blank = value => value === '' || value === null || value === undefined;
export function auditSnapshot(snapshot) {
  const issues = [], counts = {}, money = {}, indexes = {}, unvalidatedTables = [];
  const fail = (table,row,field,code) => issues.push({table,row,field,code});
  const tables = snapshot?.tables;
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) throw new Error('Expected snapshot.tables object');
  for (const name of required) if (!tables[name]) fail(name,null,null,'missing_table');
  for (const [name,table] of Object.entries(tables)) {
    if (!Array.isArray(table?.rows) || !Array.isArray(table?.headers)) { fail(name,null,null,'invalid_table'); continue; }
    counts[name] = table.rows.length;
    indexes[name] = new Map();
    if (!entities.has(name) && !compositeKeys[name]) { unvalidatedTables.push(name); continue; }
    const nonblankHeaders=table.headers.filter(Boolean);
    if (new Set(nonblankHeaders).size !== nonblankHeaders.length) fail(name,null,null,'duplicate_header');
    table.rows.forEach((row,i) => {
      if (!row || !row.values || typeof row.values !== 'object' || Array.isArray(row.values)) { fail(name,i,null,'invalid_row'); return; }
      const keyFields = compositeKeys[name];
      if (keyFields) {
        if (keyFields.some(field => blank(row.values[field]))) fail(name,i,null,'missing_composite_key');
        else {
          const key = JSON.stringify(keyFields.map(field => row.values[field]));
          if (indexes[name].has(key)) fail(name,i,null,'duplicate_composite_key');
          else indexes[name].set(key,row);
        }
      } else if (typeof row.id !== 'string' || !row.id.trim()) fail(name,i,'id','missing_id');
      else if (row.id !== row.id.trim()) fail(name,i,'id','padded_id');
      else if (indexes[name].has(row.id)) fail(name,i,'id','duplicate_id');
      else indexes[name].set(row.id,row);
      if (typeof row.version !== 'string' || !row.version) fail(name,i,'version','missing_version');
      for (const [field,value] of Object.entries(row.values)) {
        if (!/\(THB\)$/.test(field)) continue;
        const key = `${name}/${field}`;
        money[key] ??= {known:0,unknown:0,totalDecimal:'0'};
        const summary = money[key];
        if (blank(value)) { summary.unknown++; continue; }
        try { const total=addDecimal(summary.totalDecimal,value); summary.known++; summary.totalDecimal=total; }
        catch { fail(name,i,field,'invalid_money'); }
      }
    });
  }
  for (const [name,links] of Object.entries(relations)) {
    const uniqueBookings = new Set(), transactions = new Set();
    for (const [i,row] of (tables[name]?.rows ?? []).entries()) {
      if (!row?.values) continue;
      for (const [field,target,mandatory] of links) {
        const value = row.values[field];
        if (blank(value)) { if (mandatory) fail(name,i,field,'missing_reference'); continue; }
        const linked = indexes[target]?.get(value);
        if (!linked) { fail(name,i,field,'broken_reference'); continue; }
        if (['Itinerary ID','Operation ID','Invoice ID (optional)'].includes(field) && !blank(row.values['Booking ID']) && linked.values['Booking ID'] !== row.values['Booking ID']) fail(name,i,field,'cross_booking_reference');
      }
      if (['ITINERARY BOARD','TOUR OPERATIONS'].includes(name)) {
        const booking = row.values['Booking ID'];
        if (!blank(booking) && uniqueBookings.has(booking)) fail(name,i,'Booking ID','duplicate_booking_link');
        uniqueBookings.add(booking);
      }
      if (name === 'PAYMENTS') {
        const ref = row.values['Transaction Reference'];
        if (!blank(ref) && transactions.has(ref)) fail(name,i,'Transaction Reference','duplicate_transaction');
        if (!blank(ref)) transactions.add(ref);
      }
    }
  }
  return {ok:issues.length===0,counts,money,issues,unvalidatedTables};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (!process.argv[2]) throw new Error('Usage: node scripts/sales-migration/audit-snapshot.mjs /private/snapshot.json');
    const result = auditSnapshot(JSON.parse(readFileSync(process.argv[2],'utf8')));
    // Reports contain row positions and aggregate money, never row values, names or IDs.
    console.log(JSON.stringify(result,null,2));
    process.exitCode = result.ok ? 0 : 1;
  } catch { console.error('Snapshot audit failed: provide a valid complete snapshot; no source was changed.'); process.exitCode=2; }
}
