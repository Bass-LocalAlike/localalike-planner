import assert from 'node:assert/strict';
import fs from 'node:fs';
import {databaseCall,clearReadCache} from '../lib/sales-master/database-store.mjs';
// A stand-in database that counts how often the stored rows are loaded.
const headers=JSON.parse(fs.readFileSync('tests/sales-master-headers.json'));
const tables=Object.fromEntries(Object.entries(headers).filter(([,h])=>h.length).map(([name,h])=>[name,{headers:h,columnValidations:{},calculatedFields:[]}]));
for(const [name,h] of Object.entries({CUSTOMERS:['Customer ID','Customer / Organization'],CONTACTS:['Contact ID','Customer ID','Full Name'],SETTINGS:['Setting','Value']}))tables[name]??={headers:h,columnValidations:{},calculatedFields:[]};
const itinerary=tables['ITINERARY BOARD'].headers,row=owner=>itinerary.map((h,i)=>i===0?'IT-'+owner:h==='Draft Owner'?owner+'@example.com':'');
let loads=0;
const tx=(strings)=>{const q=strings.join('?');
 if(/from sales_runtime\.datasets/.test(q))return [{id:'fixture',ready:true,writes_enabled:true,properties:{}}];
 if(/from sales_runtime\.table_definitions/.test(q))return Object.entries(tables).map(([table_name,definition])=>({table_name,definition}));
 if(/from sales_runtime\.records/.test(q)){loads++;return [{table_name:'ITINERARY BOARD',source_position:0,cell_values:row('a'),revision:1},{table_name:'ITINERARY BOARD',source_position:1,cell_values:row('b'),revision:1}];}
 return [];};
const sql={begin:async(_mode,run)=>run(tx)};
let clock=1000;const now=()=>clock;
const read=(actor,role,options={})=>databaseCall(sql,'fixture',{action:'read',module:'operationsItinerary',actor,role},{now,...options});
const ids=r=>r.tables['ITINERARY BOARD'].rows.map(x=>x.id);
process.env.SALES_READ_CACHE_MS='5000';clearReadCache();
const a=await read('a@example.com','project_staff');assert.equal(loads,1);assert.deepEqual(ids(a),['IT-a']);
// A second person inside the window reuses the loaded rows but still sees only their own records.
const b=await read('b@example.com','project_staff');assert.equal(loads,1);assert.deepEqual(ids(b),['IT-b']);
const again=await read('a@example.com','project_staff');assert.equal(loads,1);assert.deepEqual(again,a);
// The repeated answer is a copy of its own: changing one does not change what the next person gets.
again.tables['ITINERARY BOARD'].rows.length=0;assert.deepEqual(ids(await read('a@example.com','project_staff')),['IT-a']);assert.equal(loads,1);
// People who open pages at the same moment wait for one load, and each still gets their own records.
clock+=5001;const before=loads,[pa,pb,pc]=await Promise.all([read('a@example.com','project_staff'),read('b@example.com','project_staff'),read('a@example.com','project_staff')]);assert.equal(loads,before+1);assert.deepEqual([ids(pa),ids(pb),ids(pc)],[['IT-a'],['IT-b'],['IT-a']]);
clock+=5001;await read('a@example.com','project_staff');const base=loads;
// A caller that has just saved asks for current data.
await read('a@example.com','project_staff',{fresh:true});assert.equal(loads,base+1);
// The copy expires.
clock+=5001;await read('a@example.com','project_staff');assert.equal(loads,base+2);
// Any write clears it, even one the contract refuses.
await read('a@example.com','project_staff');assert.equal(loads,base+2);
await assert.rejects(()=>databaseCall(sql,'fixture',{action:'not.an.action',module:'operationsItinerary',actor:'a@example.com',role:'project_staff'},{now}));
const afterWrite=loads;await read('a@example.com','project_staff');assert.equal(loads,afterWrite+1);
// Zero turns the cache off.
process.env.SALES_READ_CACHE_MS='0';const off=loads;await read('a@example.com','project_staff');await read('a@example.com','project_staff');assert.equal(loads,off+2);
console.log('PASS sales reads share one loaded copy for a short window, per-person filtering intact, cleared by writes');
