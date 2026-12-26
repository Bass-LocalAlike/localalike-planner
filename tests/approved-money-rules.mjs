// Approved rules (26 Dec 2026): refunds against bookings, net payments for repeat customers and lifetime value,
// paid add-ons apart from departure totals, and break-even only from confirmed Finance inputs. Synthetic data only.
import assert from "node:assert/strict";
import { reconcile, netOfRefunds, toStripeRefund } from "../lib/finance/refund-model.ts";
import { customerValue } from "../lib/crm/customer-value.ts";
import { breakEven, fingerprint } from "../lib/performance/break-even.ts";
import { departureFinance } from "../lib/performance/departure-finance.ts";

// ---- Refunds ----
const order = { id: "LA-1", amount: 300000, currency: "THB", paymentIntent: "pi_test123456" };
const re = (id, amount, status = "succeeded", created = "2027-01-02T00:00:00Z", currency = "thb", paymentIntent = order.paymentIntent) => ({ id, amount, currency, status, created, paymentIntent });
// Partial refund.
let r = reconcile(order, [re("re_aaaaaa1", 50000)]);
assert.deepEqual(netOfRefunds(order, r.rows), { paid: 300000, refunded: 50000, net: 250000, state: "partial" });
// Duplicate in Stripe's list (or the same event twice): counted once.
r = reconcile(order, [re("re_aaaaaa1", 50000), re("re_aaaaaa1", 50000)]);
assert.equal(r.rows.length, 1);
// Out of order: a later read shows a second refund created earlier, and the first now failed. Stripe's current state wins.
r = reconcile(order, [re("re_bbbbbb2", 100000, "succeeded", "2027-01-01T00:00:00Z"), re("re_aaaaaa1", 50000, "failed")]);
assert.deepEqual(r.rows.map((x) => [x.refundId, x.status]), [["re_bbbbbb2", "succeeded"], ["re_aaaaaa1", "failed"]]);
assert.equal(netOfRefunds(order, r.rows).net, 200000, "a failed refund does not reduce the payment");
// Pending does not count until it succeeds.
assert.equal(netOfRefunds(order, reconcile(order, [re("re_cccccc3", 300000, "pending")]).rows).state, "none");
// Full refund.
assert.deepEqual(netOfRefunds(order, reconcile(order, [re("re_cccccc3", 300000)]).rows), { paid: 300000, refunded: 300000, net: 0, state: "full" });
// Refunds of another payment, invalid ids or amounts are ignored; over-refund and other currency are flagged.
r = reconcile(order, [re("re_dddddd4", 1000, "succeeded", "", "thb", "pi_other00000"), re("bad", 10), re("re_eeeeee5", 0)]);
assert.equal(r.rows.length, 0);
assert.match(reconcile(order, [re("re_ffffff6", 400000)]).problems.join(), /more than the booking/);
assert.equal(netOfRefunds(order, reconcile(order, [re("re_ffffff6", 400000)]).rows).net, 0, "never below zero");
assert.match(reconcile(order, [re("re_gggggg7", 100, "succeeded", "", "usd")]).problems.join(), /another currency/);
assert.equal(netOfRefunds(order, reconcile(order, [re("re_gggggg7", 100, "succeeded", "", "usd")]).rows).net, 300000, "a refund in another currency is not subtracted");
// Stripe's object shape.
assert.deepEqual(toStripeRefund({ id: "re_x1234567", amount: 500, currency: "THB", status: "succeeded", created: 1798761600, payment_intent: { id: "pi_test123456" } }),
  { id: "re_x1234567", amount: 500, currency: "thb", status: "succeeded", created: "2027-01-01T00:00:00.000Z", paymentIntent: "pi_test123456" });

// ---- Repeat customers and lifetime value ----
const v = customerValue([
  { party: "P1", order: "LA-1", amount: 300000, currency: "thb", refunded: 50000 },
  { party: "P1", order: "LA-1", amount: 300000, currency: "thb", refunded: 50000 }, // linked twice: counts once
  { party: "P1", order: "LA-2", amount: 200000, currency: "thb", refunded: 0 },
  { party: "P2", order: "LA-3", amount: 150000, currency: "thb", refunded: 150000 }, // fully refunded: still a paid booking, net 0
  { party: "P3", order: "LA-4", amount: 10000, currency: "usd", refunded: 0 },
]);
assert.deepEqual([v.payingCustomers, v.repeatCustomers, v.repeatRate, v.bookings], [3, 1, 33.33, 4]);
assert.deepEqual(v.byCurrency.thb, { customers: 2, bookings: 3, paid: 650000, refunded: 200000, net: 450000, averageNetPerCustomer: 225000 });
assert.deepEqual(v.byCurrency.usd, { customers: 1, bookings: 1, paid: 10000, refunded: 0, net: 10000, averageNetPerCustomer: 10000 }, "currencies never mixed");
assert.match(v.basis, /not accounting revenue/);
assert.deepEqual(customerValue([]).repeatRate, null);

// ---- Break-even ----
const lines = [{ expenseId: "E1", label: "Van", costSatang: 600000 }, { expenseId: "E2", label: "Meals", costSatang: 300000 }];
const marks = [{ expenseId: "E1", behaviour: "fixed", people: null }, { expenseId: "E2", behaviour: "per_person", people: 10 }];
const confirm = (price, m = marks, l = lines) => ({ pricePerPersonSatang: price, fingerprint: fingerprint(l, m, price), by: "finance@example.test", at: "" });
let b = breakEven(lines, marks, confirm(150000));
// fixed 6,000; per person 300; price 1,500 → 6000 / 1200 = 5 travellers.
assert.deepEqual([b.fixedSatang, b.variablePerPersonSatang, b.pricePerPersonSatang, b.breakEven, b.missing], [600000, 30000, 150000, 5, []]);
// Incomplete inputs: each one blocks it with a reason.
assert.match(breakEven(lines, marks.slice(0, 1), confirm(150000, marks.slice(0, 1))).missing.join(), /1 cost not marked/);
assert.match(breakEven(lines, [marks[0], { ...marks[1], people: 0 }], confirm(150000, [marks[0], { ...marks[1], people: 0 }])).missing.join(), /without a valid number of people/);
assert.match(breakEven(lines, marks, null).missing.join(), /not confirmed/);
assert.match(breakEven(lines, marks, { ...confirm(150000), pricePerPersonSatang: -1 }).missing.join(), /not valid/);
assert.match(breakEven([...lines, { expenseId: "E3", label: "Guide", costSatang: 100 }], [...marks, { expenseId: "E3", behaviour: "fixed", people: null }], confirm(150000)).missing.join(), /changed since/);
assert.match(breakEven(lines, marks, confirm(30000)).missing.join(), /does not cover/);
assert.match(breakEven([], [], null).missing.join(), /No approved costs/);
for (const bad of [breakEven(lines, marks, null), breakEven(lines, marks.slice(0, 1), confirm(150000))]) assert.equal(bad.breakEven, null);

// ---- Departure finance: add-ons apart, break-even only when confirmed ----
const link = { projectId: "PRJ-J", type: "join", tripSlug: "join-x", date: "2027-02-01", requestId: "", seatsMax: 10, seatsMin: 4 };
const paid = [{ id: "LA-J1", tripSlug: "join-x", date: "2027-02-01", quantity: 2, amount: 300000, currency: "thb", requestId: "" }];
const addOns = [{ id: "CO-1", websiteOrder: "LA-J1", amountSatang: 45000 }, { id: "CO-2", websiteOrder: "LA-OTHER", amountSatang: 99900 }];
let [d] = departureFinance([link], paid, [], {}, addOns, { "PRJ-J": { breakEven: 5, missing: [] } });
assert.deepEqual([d.bookedSatang, d.addOns, d.addOnsSatang, d.breakEven], [300000, 1, 45000, 5], "add-ons beside, not inside, the booking total");
[d] = departureFinance([link], paid, [], {}, [], { "PRJ-J": { breakEven: null, missing: ["1 cost not marked as fixed or per-person."] } });
assert.deepEqual([d.addOns, d.breakEven, d.breakEvenReason], [0, null, "1 cost not marked as fixed or per-person."]);
[d] = departureFinance([link], paid, [], {});
assert.match(d.breakEvenReason, /has not marked/);
// Private and standard Projects take the same rules.
const priv = { projectId: "PRJ-P", type: "private", tripSlug: "private", date: "", requestId: "req1", seatsMax: null, seatsMin: null };
[d] = departureFinance([priv], [{ id: "LA-P1", tripSlug: "private", date: "", quantity: 20, amount: 900000, currency: "thb", requestId: "req1" }], [], {}, [{ id: "CO-3", websiteOrder: "LA-P1", amountSatang: 1000 }], { "PRJ-P": { breakEven: 12, missing: [] } });
assert.deepEqual([d.bookedSatang, d.addOnsSatang, d.breakEven], [900000, 1000, 12]);

console.log("approved-money-rules: ok");
