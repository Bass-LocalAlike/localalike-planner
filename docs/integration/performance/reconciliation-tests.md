# Reconciliation fixtures and checks

## Shared fixtures (`tests/performance-fixtures.mjs`, in `npm run check`)

These are pure calculations over fixed inputs. Nothing is written to production.

| Fixture | Inputs | Expected | Status |
|---|---|---|---|
| A Standard | 1 booking × 10 pax × ฿2,000; products ฿2,000; cost ฿12,000 + ฿1,000 | revenue ฿22,000, GP ฿9,000, margin 40.91% | Passed |
| B Join Tour | cap 20, min 10, 5 bookings / 15 pax × ฿3,000; fixed ฿15,000; ฿1,000 pp | occupancy 75%, 5 seats left, revenue ฿45,000, cost ฿30,000, GP ฿15,000, margin 33.33%, break-even 8 (≠ minimum 10) | Passed |
| C Corporate | 1 booking × 30 pax, ฿150,000, deposit ฿75,000, cost ฿95,000 | outstanding ฿75,000; GP ฿55,000, margin 36.67%; revenue not multiplied by pax | Passed |
| Consolidated | A + B + C | 7 bookings, 55 pax, ฿217,000, cost ฿138,000, GP ฿79,000, margin 36.41% (from sums, not averaged) | Passed |
| Edge cases | expired and cancelled holds, duplicate notification, complimentary seat, zero revenue, missing cost | not counted / counted once / travels but doesn't pay / unavailable / unavailable | Passed |

These prove the shared formulas only. End-to-end reconciliation across Sales, Booking, Finance, CRM and Marketing screens needs those screens. Not tested.

## Checks to run once screens exist

For each metric, match records first, then totals:
- confirmed bookings and participants: Sales journey vs Ops trips vs CRM links;
- verified payments: orders vs Finance payments board;
- remaining seats: website vs Sales.

Differences must be explained by permission, date basis or rounding, or they are listed as exceptions. Nothing is ever corrected silently.
