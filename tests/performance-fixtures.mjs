import assert from "node:assert/strict";
import { bookingCounts, occupancy, remainingSeats, grossProfit, grossMargin, breakEvenParticipants, aggregate, outstanding } from "../lib/performance/metrics.ts";

// Shared integration fixtures A/B/C (docs/integration/performance/reconciliation-tests.md). Money in satang.
const B = 100; // baht -> satang

// Test A: Standard trip, 1 booking x 10 pax at 2,000; products 2,000; tour cost 12,000; product cost 1,000.
const a = bookingCounts([{ id: "A1", participants: 10, status: "confirmed" }]);
assert.deepEqual(a, { bookings: 1, participants: 10, payingParticipants: 10 });
const aRev = (10 * 2000 + 2000) * B, aCost = (12000 + 1000) * B;
assert.equal(aRev, 22000 * B);
assert.equal(grossProfit(aRev, aCost), 9000 * B);
assert.equal(grossMargin(aRev, aCost), 40.91);

// Test B: Join tour, capacity 20, minimum 10, 5 bookings / 15 pax at 3,000; fixed 15,000; variable 1,000 pp.
const b = bookingCounts([
  { id: "B1", participants: 3, status: "confirmed" }, { id: "B2", participants: 3, status: "confirmed" },
  { id: "B3", participants: 3, status: "confirmed" }, { id: "B4", participants: 3, status: "confirmed" },
  { id: "B5", participants: 3, status: "confirmed" },
  { id: "B6", participants: 4, status: "expired" },   // expired hold: not counted
  { id: "B7", participants: 2, status: "cancelled" }, // cancelled: not counted
  { id: "B1", participants: 3, status: "confirmed" }, // duplicate notification: counted once
]);
assert.deepEqual(b, { bookings: 5, participants: 15, payingParticipants: 15 });
assert.equal(occupancy(b.participants, 20), 75);
assert.equal(remainingSeats(b.participants, 20), 5);
const bRev = 15 * 3000 * B, bCost = (15000 + 15 * 1000) * B;
assert.equal(bRev, 45000 * B);
assert.equal(bCost, 30000 * B);
assert.equal(grossProfit(bRev, bCost), 15000 * B);
assert.equal(grossMargin(bRev, bCost), 33.33);
const breakEven = breakEvenParticipants(15000 * B, 3000 * B, 1000 * B);
assert.equal(breakEven, 8);
assert.notEqual(breakEven, 10, "financial break-even stays separate from the commercial minimum");

// Test C: Corporate, 1 booking x 30 pax, quotation 150,000, deposit 75,000, cost 95,000.
const c = bookingCounts([{ id: "C1", participants: 30, status: "confirmed" }]);
assert.deepEqual(c, { bookings: 1, participants: 30, payingParticipants: 30 });
assert.equal(outstanding(150000 * B, 75000 * B), 75000 * B);
const cRev = 150000 * B, cCost = 95000 * B; // revenue is the booking value, not multiplied by participants
assert.equal(grossProfit(cRev, cCost), 55000 * B);
assert.equal(grossMargin(cRev, cCost), 36.67);

// Consolidated: sum amounts, then margin (never the average of 40.91, 33.33, 36.67).
const total = aggregate([
  { ...a, revenue: aRev, directCost: aCost },
  { ...b, revenue: bRev, directCost: bCost },
  { ...c, revenue: cRev, directCost: cCost },
]);
assert.equal(total.bookings, 7);
assert.equal(total.participants, 55);
assert.equal(total.revenue, 217000 * B);
assert.equal(total.directCost, 138000 * B);
assert.equal(total.grossProfit, 79000 * B);
assert.equal(total.grossMargin, 36.41);

// Unavailable is never zero.
assert.equal(grossMargin(0, 0), null);
assert.equal(grossMargin(null, 100), null);
assert.equal(occupancy(5, null), null);
assert.equal(breakEvenParticipants(1000, 500, 500), null, "price at or below variable cost cannot break even");
assert.equal(aggregate([{ bookings: 1, participants: 2, revenue: 100, directCost: null }]).grossProfit, null);
// Complimentary seats travel but do not pay.
assert.deepEqual(bookingCounts([{ id: "D1", participants: 4, complimentary: 1, status: "confirmed" }]), { bookings: 1, participants: 4, payingParticipants: 3 });

console.log("performance-fixtures: ok");

import { DatabaseSync } from "node:sqlite";
import { activitySQL, reportSQL, totals } from "../lib/performance/report.ts";
const db=new DatabaseSync(":memory:");
db.exec(`
create table website_orders(id text primary key, trip_slug text, travel_date text, quantity integer, payment text, handling text, amount integer, currency text);
create table trip_types(trip_slug text primary key,type text);
create table website_requests(kind text,slug text,day text,guests integer,order_id text);
insert into trip_types values ('north','standard'),('south','join');
insert into website_orders values ('a','north','2027-01-01',10,'paid','new',2200000,'thb'),('b','south','2027-01-02',15,'paid','new',4500000,'THB'),('c','corporate','2027-01-03',30,'paid','confirmed',15000000,'THB'),('d','north','',1,'review','new',5000,'thb'),('e','north','',10,'paid','cancelled',40000,'thb'),('f','other','',2,'paid','new',1000,'usd');
insert into website_requests values ('corporate','corporate','2027-01-03',30,'c'),('interest','south','2027-01-02',15,'b'),('interest','south','2027-01-02',2,''),('cancelled-interest','south','',4,'');
`);
db.exec(`ALTER TABLE website_orders ADD COLUMN attribution TEXT DEFAULT '';
ALTER TABLE website_requests ADD COLUMN attribution TEXT DEFAULT '';
UPDATE website_orders SET attribution='{"source":"qr"}' WHERE id='b';`);
const facts=db.prepare(reportSQL).all();
const report=totals(facts);
assert.equal(totals(facts.filter(r=>r.attribution.includes("qr"))).pax,15);
assert.equal(report.values.get("THB"),21700000);
assert.equal(report.values.get("USD"),1000);
assert.equal(report.pax,57);
assert.equal(report.review,1);
assert.equal(report.interest,17);
assert.equal(report.converted,2);
assert.equal(report.enquiries,3);
assert.equal(totals(facts.filter(r=>r.flow==="private")).pax,30);
assert.equal(totals(facts.filter(r=>r.flow==="unknown")).bookings,1);
db.exec(`ALTER TABLE website_orders ADD COLUMN created_at TEXT DEFAULT '2026-12-26T17:00:00.000Z';
 ALTER TABLE website_requests ADD COLUMN created INTEGER DEFAULT 0;
 CREATE TABLE program_traffic_day(slug,first_at);
 INSERT INTO program_traffic_day VALUES('south','2026-12-26T16:59:59.500Z');
 UPDATE website_requests SET created=${Date.parse("2026-12-26T16:59:59.499Z")} WHERE slug='south';
 UPDATE website_orders SET attribution='{"source":"facebook","campaign":"winter"}' WHERE id='b';`);
const daily=db.prepare(activitySQL(true)).all();
assert.deepEqual(totals(daily),report);
const paidSouth=daily.find(r=>r.slug==="south"&&r.bookings);
assert.equal(paidSouth.activityDay,"2026-12-27");
assert.equal(paidSouth.tracked,1);
assert.equal(JSON.parse(paidSouth.attribution).campaign,"winter");
assert.ok(daily.some(r=>r.slug==="south"&&r.enquiries&&r.activityDay==="2026-12-26"&&!r.tracked));
db.close();

import {visitSchema,recordVisit} from "../lib/performance/visits.ts";
const visits=new DatabaseSync(":memory:");
visits.exec(visitSchema);
for(const seconds of [20,40])visits.prepare(recordVisit).run("2027-01-01","north",seconds,Number(seconds>20));
assert.deepEqual(Object.values(visits.prepare("select views,seconds,deep from performance_program_day").get()),[2,60,1]);
visits.close();

import {trafficSchema,countView,outcomesSQL} from "../lib/performance/visits.ts";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const counters=new DatabaseSync(":memory:");
counters.exec(trafficSchema);
counters.exec(`CREATE TABLE website_orders(trip_slug,created_at,payment,handling);
 CREATE TABLE website_requests(slug,created,kind);
 INSERT INTO website_orders VALUES ('north','2026-12-01','paid','ok'),('north','2027-02-01','paid','ok'),('north','2027-02-01','paid','cancelled');
 INSERT INTO website_requests VALUES ('north',0,'individual'),('north',1800000000000,'individual');`);
const script=readFileSync("public/site-assets/program-visit.js","utf8");
for(const mode of ["plain","google","private","dnt","bot","opt-in","revoked","unknown"]){
 const listeners={},sent=[],addEventListener=(key,fn)=>(listeners[key]??=[]).push(fn);
 const fire=key=>listeners[key]?.forEach(fn=>fn());
 const control={dataset:{slug:"north"},parentElement:{},addEventListener};
 const fields=[];
 const form={method:"post",action:"https://example.invalid/api/site/requests",append:field=>fields.push(field)};
 const document={createElement:()=>({}),visibilityState:"hidden",hidden:true,querySelector:()=>control,querySelectorAll:()=>[form],addEventListener,
   referrer:mode==="google"?"https://www.google.com/private?email=ignored":"",documentElement:{scrollHeight:900}};
 const navigator={webdriver:mode==="bot",globalPrivacyControl:mode==="private",doNotTrack:mode==="dnt"?"1":"0"};
 runInNewContext(script,{window:{addEventListener},document,navigator,URL,URLSearchParams,location:{origin:"https://example.invalid",search:mode==="unknown"?"?utm_source=private-name":""},
   scrollY:0,innerHeight:600,performance:{now:()=>50},fetch:async(path,options)=>sent.push([path,options])});
 assert.equal(sent.length,0);
 document.hidden=false;document.visibilityState="visible";fire("visibilitychange");fire("visibilitychange");
 if(["private","dnt","bot"].includes(mode)){assert.equal(fields.length,0);assert.equal(sent.length,0);continue}
 assert.equal(sent.length,1);
 const [path,options]=sent[0];
 assert.equal(path,"/api/site/program-visit");assert.equal(options.credentials,"omit");assert.equal(options.referrerPolicy,"origin");
 const source=mode==="google"?"Google":mode==="unknown"?"Other campaign":"Direct / unknown";
 assert.equal(fields[0].name,"traffic_source");
 assert.equal(fields[0].value,source.toLowerCase().replace(/[^a-z]+/g,"_"));
 assert.deepEqual(JSON.parse(options.body),{event:"view",slug:"north",source});
 counters.prepare(countView).run("2027-01-01","north",source,"2027-01-01T00:00:00.000Z");
 if(mode==="opt-in"||mode==="revoked"){control.checked=true;fire("change")}
 if(mode==="revoked"){control.checked=false;fire("change")}
 document.hidden=true;fire("visibilitychange");fire("pagehide");
 assert.equal(sent.length,mode==="opt-in"?2:1);
}
assert.equal(counters.prepare("SELECT sum(views) n FROM program_traffic_day").get().n,5);
assert.deepEqual({...counters.prepare(outcomesSQL).get()},{slug:"north",requests:1,paid:1});
counters.close();
console.log("PASS visible load, repeat events, source privacy, opt-out, engagement and matched conversion periods");
