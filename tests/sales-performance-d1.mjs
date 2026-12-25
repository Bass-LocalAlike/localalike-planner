import assert from 'node:assert/strict';
import {performanceRows,performanceTables,pipelineSnapshot,parseTarget} from '../lib/website/sales-performance-model.ts';
import {performanceModel} from '../lib/sales-master/performance.ts';

const order=(o)=>({id:'o1',payment:'paid',handling:'new',trip_title:'Trip',quantity:2,amount:1250000,currency:'thb',customer_name:'A',paid_at:'2026-12-03T20:00:00Z',created_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-04T00:00:00Z',owner:'s@x',...o});
const request=(r)=>({id:'r1',kind:'private',title:'Proposal',name:'B',amount:5000000,share:'k',confirmed:0,order_id:'',created:'2026-12-02T00:00:00Z',booking:'s@x',...r});

const rows=performanceRows([
 order({}),                                                   // win on 4 Dec Bangkok (20:00 UTC on 3 Dec)
 order({id:'o2',payment:'review',amount:100000}),             // paid, under review: still a win
 order({id:'o3',payment:'pending'}),                          // unpaid: not counted
 order({id:'o4',handling:'cancelled',payment:'expired'}),     // lost
 order({id:'o5',currency:'usd'}),                             // other currency: never mixed into baht
],[
 request({}),                                                 // open pipeline
 request({id:'r2',confirmed:1}),                              // accepted: no longer pipeline
 request({id:'r3',order_id:'o1'}),                            // paid: counted as its booking
 request({id:'r4',share:''}),                                 // not sent: not pipeline
 request({id:'r5',kind:'cancelled-private'}),                 // withdrawn: lost
]);
const by=Object.fromEntries(rows.map(r=>[r.id,r.values]));
assert.deepEqual(Object.keys(by).sort(),['o1','o2','o4','request:r1','request:r5']);
assert.equal(by.o1.Status,'Winning');assert.equal(by.o1['Winning Confirmed Date'],'2026-12-04');assert.equal(by.o1['Approved Winning Value (THB)'],'12500');
assert.equal(by.o1['Estimated Cost (THB)'],'');                                  // unknown, never zero
assert.equal(by.o4.Status,'Closed: Cancelled');assert.equal(by.o4['Closed Date'],'2026-12-04');
assert.equal(by['request:r1'].Status,'Pipeline: Proposal sent');assert.equal(by['request:r1']['Quoted Value (THB)'],'50000');
assert.match(by['request:r5'].Status,/withdrawn/);

const snap=pipelineSnapshot(rows);assert.equal(snap.value,50000);assert.equal(JSON.parse(snap.owners).owners['s@x'].pipeline,50000);

const targets=[{year:2026,month:12,owner_team:'All Sales',winning_goal:20000,pipeline_goal:null,notes:'',revision:3}];
const model=performanceModel(performanceTables(rows,targets,[]),'2026','', '2026-12-25');
const dec=model.months[11];
assert.equal(dec.value,13500);assert.equal(dec.target,20000);assert.equal(dec.pipeline,50000);assert.equal(dec.cost,null);
assert.equal(Math.round(dec.achievement),68);assert.equal(dec.lost.length,2);
assert.equal(performanceTables(rows,targets,[]).TARGETS.rows[0].id,JSON.stringify(['2026','12','all sales']));
assert.equal(performanceTables(rows,targets,[]).TARGETS.rows[0].version,'3');

assert.deepEqual(parseTarget({Year:'2026',Month:'1','Owner / Team':' All Sales ','Monthly Winning Goal (THB)':'฿1,000','Monthly Pipeline Goal (THB)':''}),{year:2026,month:1,owner_team:'All Sales',winning_goal:1000,pipeline_goal:null,notes:''});
assert.equal(parseTarget({Year:'2026',Month:'2','Owner / Team':'x','Monthly Winning Goal (THB)':'0'}).winning_goal,0);
assert.throws(()=>parseTarget({Year:'2026',Month:'13','Owner / Team':'x'}));
assert.throws(()=>parseTarget({Year:'2026',Month:'1','Owner / Team':''}));
assert.throws(()=>parseTarget({Year:'2026',Month:'1','Owner / Team':'x','Monthly Winning Goal (THB)':'-5'}));
console.log('sales-performance-d1 ok');
assert.equal(performanceRows([],[request({id:'r9',kind:'cancelled-private',created:1796083200000})])[0].values['Closed Date'],'2026-12-01');

// Company pages' sales and bookings sources come from the website's records.
const {journeySources}=await import('../lib/website/journey-model.ts');
const journey={rows:[{key:'r:1',flow:'private',step:1,next:'Send a proposal',who:'Ann',trip:'Chiang Mai',date:'2027-01-10',people:2,amount:0,currency:'thb',owner:'s@x',done:false,extras:false,open:{href:'/pipeline?request=1',label:'Open'},created:''},{key:'o:2',flow:'standard',step:4,next:'',who:'Bo',trip:'Done trip',date:'2026-01-01',people:1,amount:0,currency:'thb',owner:'',done:true,extras:false,open:{href:'/bookings?order=2',label:'Open'},created:''}],counts:{},insight:{}};
const ord=(o)=>({id:'LA-261225-0000000A',payment:'paid',handling:'new',trip_slug:'t',trip_title:'River day',travel_date:'2027-02-01',quantity:2,amount:1,currency:'thb',customer_name:'C',customer_note:'',created_at:'',paid_at:'',owner:'s@x',...o});
assert.deepEqual(journeySources('sales',journey,[]).map(r=>[r.id,r.status,r.href,r.source]),[['r:1','Send a proposal','/pipeline?request=1','Sales']]);
const booked=journeySources('bookings',journey,[ord({}),ord({id:'LA-261225-0000000B',payment:'review'}),ord({id:'LA-261225-0000000C',payment:'pending'}),ord({id:'LA-261225-0000000D',handling:'cancelled'})]);
assert.deepEqual(booked.map(r=>[r.id,r.status]),[['LA-261225-0000000A','Paid'],['LA-261225-0000000B','Paid · in review']]);
assert.equal(booked[0].href,'/bookings?order=LA-261225-0000000A');
console.log('company sources from D1 ok');

// Work items for the work feed, follow-ups and request sources come from the website's records, keyed as before.
const {salesWorkItems}=await import('../lib/website/sales-work-model.ts');
journey.rows[0].requestId='REQ1';
const sales=salesWorkItems('sales',journey,[],{REQ1:'s@x.test'},'2026-12-25');
assert.deepEqual(sales.map(i=>[i.key,i.status,i.source.href,i.ownerEmail]),[['sales-master:SALES PIPELINE:REQ1','Send a proposal','/pipeline?request=1','s@x.test'],['sales-master:SALES PIPELINE:o:2','Completed','/bookings?order=2',undefined]]);
const tours=salesWorkItems('operations',journey,[ord({owner:'op@x.test'}),ord({id:'LA-261225-0000000E',travel_date:'2026-01-01'}),ord({id:'LA-261225-0000000C',payment:'pending'}),ord({id:'LA-261225-0000000D',handling:'cancelled'})],{},'2026-12-25');
assert.deepEqual(tours.map(i=>[i.source.id,i.status,i.department]),[['LA-261225-0000000A','Paid','operations'],['LA-261225-0000000E','Completed','operations'],['LA-261225-0000000D','Cancelled','operations']]);
assert.equal(tours[0].key,'sales-master:TOUR OPERATIONS:LA-261225-0000000A');assert.equal(tours[0].ownerEmail,'op@x.test');
assert.equal(salesWorkItems('projects',journey,[ord({})],{},'2026-12-25')[0].department,'projects');
console.log('sales work from D1 ok');
