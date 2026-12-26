# Metric dictionary

"Source" names an existing table or function. "Not measured" means the data does not exist yet: the screen shows "Not measured yet", never 0. Times use the Asia/Bangkok business day.

## Core rules (all agents)

- One booking for ten people is 1 booking and 10 participants (`bookingCounts`).
- Interest never counts as occupancy.
- Booking value is not revenue, and payment received is not recognised revenue.
- A corporate booking's value is never multiplied by its participants.
- A program margin comes from summed revenue and cost (`aggregate`), never from averaged margins.
- Missing data is `null` (unavailable). Zero only means a measured zero.

## Booking and Operations (owner: Booking & Ops)

| Metric | Definition | Source | Grain | Date basis |
|---|---|---|---|---|
| Interested customers / participants | Interest requests / their guests | `website_requests` kind `interest` | request | request date |
| Confirmed bookings | Orders with `payment = paid`, not cancelled; counted once per order id | `website_orders` | order | paid date |
| Confirmed participants | Sum of `quantity` on confirmed bookings | `website_orders` | order | paid date |
| Remaining seats | `seats_max` − confirmed participants (`remainingSeats`) | `project_departures`, `website_orders` | departure | now |
| Occupancy | Confirmed participants ÷ `seats_max` × 100 (`occupancy`) | same | departure | now |
| Expired holds | `payment = expired`; never counted | `website_orders` | order | created date |
| Operational readiness | Not measured: no readiness record yet | — | departure | — |

## Finance (owner: Finance; validates every money metric)

| Metric | Definition | Source | Status |
|---|---|---|---|
| Booking value | Order `amount` (satang) | `website_orders` | Available |
| Verified payments | `amount` where `payment = paid` (set only by the signed Stripe webhook) | `website_orders` | Available |
| Outstanding | Booking value − verified payments, floor 0 (`outstanding`) | same | Available for orders only |
| Recognised revenue | Needs an approved recognition rule | — | **Not measured** |
| Direct cost (estimated / actual) | Project ledger lines | `PROJECT-FINANCE-V1` | Partial: not linked to departures |
| Gross profit / margin | `grossProfit` / `grossMargin` on Finance-approved revenue and cost | `lib/performance/metrics.ts` | Calculation ready; inputs pending |
| Break-even participants | ⌈fixed ÷ (price − variable)⌉ (`breakEvenParticipants`); separate from the Sales minimum. Shown only when Finance has marked every approved Project cost fixed or per-person (with people covered), confirmed the price per person, and nothing changed since (`lib/performance/break-even.ts`) | same | Measured from confirmed inputs (approved 26 Dec 2026) |
| Refunds, net profit, cash flow | Need refund records and allocation rules | — | **Not measured** |

## CRM (owner: CRM)

| Metric | Definition | Source | Status |
|---|---|---|---|
| Identified customers | CRM parties of kind person | `crm_parties` | Available |
| Organisations | CRM parties of kind organisation | `crm_parties` | Available |
| Possible duplicates | Open duplicate reviews | `crm_duplicates` | Available |
| Repeat customers, lifetime value | All paid bookings: verified payments less refunds recorded from Stripe, distinct bookings per customer (receipts deduplicated), per currency. Net payments are cash received, not accounting revenue (`lib/crm/customer-value.ts`) | CRM Customers (money access) | Measured (approved 26 Dec 2026) |
| Refunds | Recorded against the original booking from Stripe's current refund list, by refund id; only succeeded refunds count, capped at the booking amount (`lib/finance/refund-model.ts`) | Finance › Invoices & payments | Recorded; refunds are made in Stripe, never from Planner |
| Paid add-ons | Paid `tour-addon` shop orders for a departure's bookings, shown beside, never inside, the booking total | Departure finance | Measured |

## Sales and program (owner: Program Master)

| Metric | Definition | Source | Status |
|---|---|---|---|
| Published programs | Website trips | `website_content` `trip:*` | Available |
| Trip type | Confirmed type, else "not confirmed" (never defaulted to Standard) | `trip_types` | Available (0 confirmed in production) |
| Selling price | Trip price | `website_content` | Available |
| Commercial minimum / capacity | `seats_min` / `seats_max` | `project_departures` | Available (0 rows in production) |

## Marketing and website (owner: Marketing analytics, with Customer Experience)

| Metric | Definition | Source | Status |
|---|---|---|---|
| Link clicks, link visitors | Clicks / distinct hashed visitors | `tracked_link_clicks` | Available |
| Page views, visitors, engagement, scroll, funnel steps | Need the event collector | — | **Not measured** |
| Booking-page touch (bookings, requests) | `website_orders.attribution`, `website_requests.attribution`: the utm labels on the page the form was sent from (`lib/performance/attribution.ts`) | Count from the release of the attribution PR onward; `""` = Not measured, never "direct" | Captured from release; no report yet |
| Attributed bookings and revenue | Booking-page touch joined to paid orders | Not first touch and not last non-direct: those need visit storage the Cookie Policy does not list | **Not measured** (no report screen yet) |
