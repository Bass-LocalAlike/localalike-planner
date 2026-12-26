import assert from "node:assert/strict";
import { buildJourney, FLOWS, ownerName } from "../lib/website/journey-model.ts";

// The three flows from the website's own records: where each trip is and the one next thing to do.
const today = "2027-01-10";
const req = (o) => ({ id: "r", kind: "private", slug: "private", day: "2027-02-01", guests: 4, minimum: 1, name: "Nok", title: "Chiang Rai family", amount: 0, share: "", confirmed: 0, booking: "", order_id: "", created: Date.parse("2027-01-01"), ...o });
const ord = (o) => ({ id: "LA-270101-AAAAAAAA", payment: "paid", handling: "new", trip_slug: "doi-tung", trip_title: "Doi Tung", travel_date: "2027-01-20", quantity: 2, amount: 300000, currency: "thb", customer_name: "Ann", customer_note: "", created_at: "2027-01-02T00:00:00Z", paid_at: "2027-01-02T00:00:00Z", owner: "", ...o });
const row = (j, key) => j.rows.find((r) => r.key === key);
const stepName = (r) => FLOWS[r.flow].steps[r.step];

// Private tour: Request > Itinerary + quote > Book, then the order carries it.
let j = buildJourney({ requests: [req({})], orders: [], types: {}, today });
assert.equal(stepName(row(j, "request:r")), "Request");
assert.equal(row(j, "request:r").action, "take-request");
j = buildJourney({ requests: [req({ booking: "sale@example.test" })], orders: [], types: {}, today });
assert.equal(stepName(row(j, "request:r")), "Itinerary + quote");
assert.equal(row(j, "request:r").owner, "sale");
j = buildJourney({ requests: [req({ booking: "sale@example.test", share: "x", amount: 900000 })], orders: [], types: {}, today });
assert.equal(stepName(row(j, "request:r")), "Book");
assert.match(buildJourney({ requests: [req({ booking: "s@example.test", share: "x", confirmed: 1 })], orders: [], types: {}, today }).rows[0].next, /confirmed\. Waiting for their payment/);
j =buildJourney({ requests: [req({ booking: "sale@example.test", share: "x", order_id: "LA-270101-AAAAAAAA" })], orders: [ord({ owner: "sale@example.test" })], types: {}, today });
assert.equal(row(j, "request:r"), undefined, "the booking carries the request once it is booked");
assert.equal(row(j, "order:LA-270101-AAAAAAAA").flow, "private");
assert.equal(stepName(row(j, "order:LA-270101-AAAAAAAA")), "Travel");
// Business requests follow the private flow and are labelled.
j = buildJourney({ requests: [req({ kind: "corporate" })], orders: [], types: {}, today });
assert.equal(row(j, "request:r").flow, "private");
assert.match(row(j, "request:r").trip, /business/);
// Cancelled requests leave the list; a former pipeline booking ID shows as Taken.
assert.equal(buildJourney({ requests: [req({ kind: "cancelled-private" })], orders: [], types: {}, today }).rows.length, 0);
assert.equal(ownerName("SP-0001"), "Taken");

// Join tour: one row per trip and date, counting everyone interested.
const interest = (id, guests, extra = {}) => req({ id, kind: "interest", slug: "doi-tung", day: "2027-02-14", guests, minimum: 6, title: "Doi Tung", name: id, ...extra });
j = buildJourney({ requests: [interest("a", 2), interest("b", 2)], orders: [], types: { "doi-tung": "join" }, today });
const group = row(j, "join:doi-tung|2027-02-14");
assert.equal(stepName(group), "Interest");
assert.equal(group.people, 4);
assert.match(group.next, /2 more travellers needed/);
j = buildJourney({ requests: [interest("a", 2), interest("b", 4)], orders: [], types: { "doi-tung": "join" }, today });
assert.equal(stepName(row(j, "join:doi-tung|2027-02-14")), "Min. reached");
assert.equal(row(j, "join:doi-tung|2027-02-14").action, "publish-group");
j = buildJourney({ requests: [interest("a", 2, { share: "s1" }), interest("b", 4, { share: "s2" })], orders: [], types: {}, today });
assert.equal(stepName(row(j, "join:doi-tung|2027-02-14")), "Book");
// One customer paid: their order is a join booking, the others still wait in the group row.
j = buildJourney({ requests: [interest("a", 2, { share: "s1", order_id: "LA-270101-AAAAAAAA" }), interest("b", 4, { share: "s2" })], orders: [ord({ trip_slug: "doi-tung", travel_date: "2027-02-14" })], types: {}, today });
assert.equal(row(j, "order:LA-270101-AAAAAAAA").flow, "join");
assert.equal(row(j, "join:doi-tung|2027-02-14").who, "1 customer interested");

// A trip with no confirmed type is shown as standard but flagged; a confirmed type or a request clears the flag.
assert.equal(row(buildJourney({ requests: [], orders: [ord({})], types: {}, today }), "order:LA-270101-AAAAAAAA").unconfirmed, true);
assert.equal(row(buildJourney({ requests: [], orders: [ord({})], types: { "doi-tung": "standard" }, today }), "order:LA-270101-AAAAAAAA").unconfirmed, undefined);
assert.equal(row(j, "order:LA-270101-AAAAAAAA").unconfirmed, undefined, "a booking that came from a request is never flagged");

// Standard trip: Book > Pay > Travel > Feedback.
j = buildJourney({ requests: [], orders: [ord({ payment: "pending", paid_at: "" })], types: {}, today });
assert.equal(stepName(j.rows[0]), "Pay");
assert.equal(j.rows[0].flow, "standard");
j = buildJourney({ requests: [], orders: [ord({})], types: {}, today });
assert.equal(stepName(j.rows[0]), "Travel");
assert.equal(j.rows[0].action, "take-order");
assert.equal(j.insight.waiting, 1);
assert.match(buildJourney({ requests: [], orders: [ord({ owner: "s@example.test" })], types: {}, today }).rows[0].next, /set the booking's Follow-up to Confirmed/);
assert.match(buildJourney({ requests: [], orders: [ord({ owner: "s@example.test", handling: "confirmed" })], types: {}, today }).rows[0].next, /^Confirmed\. Trip on 2027-01-20/);
j = buildJourney({ requests: [], orders: [ord({ owner: "sale@example.test", travel_date: "2027-01-05", customer_note: "Extra services: Airport transfer" })], types: {}, today });
assert.equal(stepName(j.rows[0]), "Feedback");
assert.equal(j.rows[0].action, undefined);
assert.equal(j.rows[0].extras, true);
assert.equal(j.rows[0].done, false);
j = buildJourney({ requests: [], orders: [ord({ owner: "x@example.test", travel_date: "2026-12-01" })], types: {}, today });
assert.equal(j.rows[0].done, true, "a trip leaves the to-do list two weeks after it ends");
assert.equal(j.counts.standard, 0);
// Join-type trips booked directly, cancelled and failed bookings.
assert.equal(buildJourney({ requests: [], orders: [ord({})], types: { "doi-tung": "join" }, today }).rows[0].flow, "join");
// A paid booking that was cancelled stays until it is refunded; a failed checkout on its own leaves the list.
j = buildJourney({ requests: [], orders: [ord({ handling: "cancelled" }), ord({ id: "LA-270101-BBBBBBBB", payment: "failed" })], types: {}, today });
assert.equal(j.rows.length, 1); assert.match(j.rows[0].next, /Refund the payment/);
assert.equal(buildJourney({ requests: [], orders: [ord({ handling: "cancelled", payment: "failed" })], types: {}, today }).rows.length, 0);
// Insight: paid this month only.
j = buildJourney({ requests: [], orders: [ord({}), ord({ id: "LA-270101-CCCCCCCC", paid_at: "2026-12-30T00:00:00Z" })], types: {}, today });
assert.equal(j.insight.paidThisMonth, 300000);
assert.equal(j.insight.travellersThisMonth, 2);
// Work to take comes first.
j = buildJourney({ requests: [req({ booking: "x@example.test", day: "2027-01-11" }), req({ id: "new", day: "2027-03-01" })], orders: [], types: {}, today });
assert.equal(j.rows[0].key, "request:new");
console.log("PASS sales journey: standard, join and private flows with next steps");
const availability=req({kind:"individual",slug:"group-01",amount:99900});
assert.equal(buildJourney({requests:[availability],orders:[],types:{},today}).rows[0].flow,"standard");
for(const payment of ["paid","pending"]){
 const order=ord({payment,trip_slug:availability.slug});
 const result=buildJourney({requests:[{...availability,order_id:order.id}],orders:[order],types:{},today});
 assert.equal(result.rows.length,1);
 assert.equal(result.rows[0].flow,"standard");
}
