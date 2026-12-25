import assert from "node:assert/strict";
import { buildPayments, buildTrips, flowOf, receiptSources, tripReport } from "../lib/website/delivery-model.ts";

// Operations and Finance read the same bookings Sales does. Synthetic data only.
const today = "2027-01-10";
const ord = (o) => ({ id: "LA-1", payment: "paid", handling: "confirmed", trip_slug: "doi-tung", trip_title: "Doi Tung", travel_date: "2027-01-20", quantity: 2, amount: 300000, currency: "thb", customer_name: "Ann", paid_at: "2027-01-02T03:00:00Z", created_at: "2027-01-02T00:00:00Z", stripe_payment_intent: "pi_test", owner: "sale@example.test", source_kind: "", request_id: "", ...o });
const trips = (orders, extra = {}) => buildTrips({ orders, links: [], departures: [], types: {}, today, ...extra });

// Flow: from the source request, else the trip's saved type.
assert.equal(flowOf({ source_kind: "interest", trip_slug: "x" }, {}), "join");
assert.equal(flowOf({ source_kind: "cancelled-private", trip_slug: "x" }, {}), "private");
assert.equal(flowOf({ source_kind: "", trip_slug: "x" }, { x: "join" }), "join");
assert.equal(flowOf({ source_kind: "", trip_slug: "x" }, {}), "standard");

// Bookings on the same trip and date are one departure; private tours stay one each.
let t = trips([ord({}), ord({ id: "LA-2", customer_name: "Ben", quantity: 3, amount: 450000 })]);
assert.equal(t.length, 1);
assert.equal(t[0].people, 5);
assert.equal(t[0].amount, 750000);
assert.equal(t[0].stage, "ready");
assert.match(t[0].next, /switched off/);
t = trips([ord({ source_kind: "private", request_id: "r1" }), ord({ id: "LA-2", source_kind: "private", request_id: "r2" })]);
assert.equal(t.length, 2);

// Cancelled, unpaid and failed bookings never reach Operations.
assert.equal(trips([ord({ handling: "cancelled" }), ord({ id: "LA-3", payment: "pending" }), ord({ id: "LA-4", payment: "failed" })]).length, 0);

// The one next thing, in order of urgency.
assert.equal(trips([ord({ payment: "review" })])[0].stage, "confirm");
assert.match(trips([ord({ payment: "review" })])[0].next, /Bank Transfers/);
assert.match(trips([ord({ owner: "" })])[0].next, /not taken by Sales/);
assert.match(trips([ord({ handling: "new" })])[0].next, /Follow-up to Confirmed/);
assert.match(trips([ord({ travel_date: "" })])[0].next, /Agree the travel date/);
assert.equal(trips([ord({ travel_date: today })])[0].stage, "today");
assert.equal(trips([ord({ travel_date: "2027-01-05" })])[0].stage, "feedback");
assert.equal(trips([ord({ travel_date: "2026-12-01" })])[0].stage, "done");
// Dates still to agree lead the list; then soonest first.
assert.deepEqual(trips([ord({ id: "A", trip_slug: "a", travel_date: "2027-03-01" }), ord({ id: "B", trip_slug: "b", travel_date: "" }), ord({ id: "C", trip_slug: "c", travel_date: "2027-02-01" })]).map((x) => x.bookings[0].id), ["B", "C", "A"]);

// Projects: a join date by trip and date; a standard or private trip by its booking or request.
const links = [
  { project_id: "PJ-JOIN", type: "join", trip_slug: "stars", travel_date: "2027-01-20", request_id: "" },
  { project_id: "PJ-STD", type: "standard", trip_slug: "doi-tung", travel_date: "2027-01-20", request_id: "LA-1" },
  { project_id: "PJ-PRV", type: "private", trip_slug: "", travel_date: "", request_id: "r9" },
];
t = buildTrips({ orders: [ord({ id: "J1", trip_slug: "stars", source_kind: "interest" }), ord({ id: "J2", trip_slug: "stars" })], links, departures: [{ project_id: "PJ-JOIN", seats_max: 12, go_status: "go" }], types: { stars: "join" }, today });
assert.equal(t.length, 1);
assert.equal(t[0].projectId, "PJ-JOIN");
assert.equal(t[0].seatsMax, 12);
assert.match(t[0].next, /Project's tasks/);
assert.equal(trips([ord({})], { links })[0].projectId, "PJ-STD");
assert.equal(trips([ord({ id: "LA-9", source_kind: "private", request_id: "r9" })], { links })[0].projectId, "PJ-PRV");
t = buildTrips({ orders: [ord({ trip_slug: "stars" })], links, departures: [{ project_id: "PJ-JOIN", seats_max: 12, go_status: "no_go" }], types: { stars: "join" }, today });
assert.match(t[0].next, /called off/);

// Reports: bookings per seller, trips per month.
const report = tripReport(trips([ord({}), ord({ id: "LA-2", owner: "" }), ord({ id: "LA-3", trip_slug: "b", travel_date: "2027-02-03" })]));
assert.deepEqual(report.owners.find((r) => r.name === "sale"), { name: "sale", count: 2, travellers: 4, amount: 600000 });
assert.equal(report.owners.find((r) => r.name === "Not taken").count, 1);
assert.deepEqual(report.months.map((m) => [m.name, m.count]), [["2027-02", 1], ["2027-01", 1]]);

// Payments: received, waiting, and what Finance must check.
const now = Date.parse("2027-01-10T12:00:00Z");
const p = buildPayments({
  orders: [ord({}), ord({ id: "LA-R", payment: "review" }), ord({ id: "LA-C", handling: "cancelled" }), ord({ id: "LA-P", payment: "pending", created_at: "2027-01-10T08:00:00Z" }), ord({ id: "LA-OLD", payment: "pending", created_at: "2027-01-01T00:00:00Z" })],
  requests: [
    { id: "q1", kind: "private", title: "Family trip", name: "Nok", day: "2027-02-01", guests: 4, amount: 2000000, share: "abc", confirmed: 1, order_id: "", created: 0 },
    { id: "q2", kind: "cancelled-private", title: "Gone", name: "X", day: "", guests: 1, amount: 100000, share: "def", confirmed: 0, order_id: "", created: 0 },
  ],
  links, types: {}, today, now,
});
assert.deepEqual(p.received.map((r) => [r.id, r.state]).sort(), [["LA-1", "paid"], ["LA-C", "cancelled"], ["LA-R", "check"]]);
assert.equal(p.received.find((r) => r.id === "LA-1").projectId, "PJ-STD");
assert.deepEqual(p.awaiting.map((r) => r.key), ["request:q1", "order:LA-P"]);
assert.equal(p.totals.thisMonth, 300000);
assert.equal(p.totals.awaiting, 2300000);
assert.equal(p.totals.toCheck, 2);

// Project receipts: paid, not cancelled, THB only, by a stable source ID.
assert.deepEqual(receiptSources([ord({}), ord({ id: "LA-R", payment: "review" }), ord({ id: "LA-C", handling: "cancelled" }), ord({ id: "LA-U", currency: "usd" })]).map((s) => [s.source, s.amountSatang, s.date]), [["ORDER:LA-1", 300000, "2027-01-02"]]);

console.log("PASS Operations and Finance read paid website bookings: departures, next steps, Projects, reports, payments and project receipts");
