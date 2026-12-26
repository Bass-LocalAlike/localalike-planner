import assert from "node:assert/strict";
import { departureFinance, unlinkedPaid } from "../lib/performance/departure-finance.ts";

// Shared fixture B (docs/integration/performance/reconciliation-tests.md): a join departure, 5 bookings, 15 travellers,
// 20 seats, minimum 10, revenue 45,000 baht, cost 30,000 baht. Money in satang.
const B = 100;
const link = { projectId: "PRJ-B", type: "join", tripSlug: "join-b", date: "2027-02-01", requestId: "", seatsMax: 20, seatsMin: 10 };
const paid = [[1, 3], [2, 3], [3, 3], [4, 3], [5, 3]].map(([n, q]) => ({ id: "LA-B" + n, tripSlug: "join-b", date: "2027-02-01", quantity: q, amount: q * 3000 * B, currency: "thb", requestId: "" }));
const finance = { "PRJ-B": { actualExpensesSatang: 30000 * B, committedCostsSatang: 0, estimatedProfitSatang: 15000 * B, actualProfitSatang: 15000 * B, recognisedRevenueSatang: 45000 * B, costsComplete: true } };

// Four bookings allocated to the Project, one not yet: reconciliation names it.
const revenue = paid.slice(0, 4).map((o) => ({ projectId: "PRJ-B", source: "ORDER:" + o.id, amountSatang: o.amount }));
let [d] = departureFinance([link], paid, revenue, finance);
assert.deepEqual([d.bookings, d.participants, d.occupancy, d.belowMinimum], [5, 15, 75, false]);
assert.equal(d.bookedSatang, 45000 * B);
assert.equal(d.allocatedSatang, 36000 * B);
assert.deepEqual(d.unallocated, ["LA-B5"]);
// Cost and profit are the Project's own figures, never recomputed here.
assert.deepEqual([d.costSatang, d.actualProfitSatang, d.marginPercent], [30000 * B, 15000 * B, 33.33]);
// Break-even is not guessed: without Finance's marks it stays empty with the reason.
assert.equal(d.breakEven, null); assert.match(d.breakEvenReason, /has not marked this Project's costs as fixed or per-person/);

// A booking allocated to another Project is reported as such, not as unallocated.
[d] = departureFinance([link], paid, [...revenue, { projectId: "PRJ-OTHER", source: "ORDER:LA-B5", amountSatang: 9000 * B }], finance);
assert.deepEqual([d.unallocated, d.allocatedElsewhere], [[], ["LA-B5"]]);

// Profit not final (costs not complete): no profit, no margin; the estimate stays visible.
[d] = departureFinance([link], paid, revenue, { "PRJ-B": { ...finance["PRJ-B"], actualProfitSatang: null, costsComplete: false } });
assert.deepEqual([d.actualProfitSatang, d.marginPercent, d.estimatedProfitSatang], [null, null, 15000 * B]);

// No finance record for the Project: costs unavailable, not zero.
[d] = departureFinance([link], paid, revenue, {});
assert.deepEqual([d.costSatang, d.actualProfitSatang, d.marginPercent], [null, null, null]);

// Below the minimum and no seat limit.
[d] = departureFinance([{ ...link, seatsMax: null }], paid.slice(0, 2), [], finance);
assert.deepEqual([d.participants, d.belowMinimum, d.occupancy], [6, true, null]);

// Private tour: the booking paid from the request belongs to the Project; foreign currency is left out.
const priv = { projectId: "PRJ-P", type: "private", tripSlug: "private", date: "2027-03-01", requestId: "req1", seatsMax: null, seatsMin: null };
const privOrders = [{ id: "LA-P1", tripSlug: "private", date: "2027-03-01", quantity: 30, amount: 150000 * B, currency: "thb", requestId: "req1" }, { id: "LA-P2", tripSlug: "private", date: "2027-03-01", quantity: 2, amount: 100, currency: "usd", requestId: "req1" }];
[d] = departureFinance([priv], privOrders, [], {});
assert.deepEqual([d.bookings, d.participants, d.bookedSatang, d.unallocated], [1, 30, 150000 * B, ["LA-P1"]]);

// Paid bookings that no Project covers and no one allocated: money no departure accounts for.
const stray = { id: "LA-S1", tripSlug: "std", date: "2027-01-10", quantity: 2, amount: 4000 * B, currency: "thb", requestId: "" };
assert.deepEqual(unlinkedPaid([link, priv], [...paid, ...privOrders, stray], revenue), ["LA-S1"]);
assert.deepEqual(unlinkedPaid([link], [stray], [{ projectId: "PRJ-X", source: "ORDER:LA-S1", amountSatang: 1 }]), []);

console.log("departure-finance: ok");
