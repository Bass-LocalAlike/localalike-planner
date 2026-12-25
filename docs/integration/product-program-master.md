# Product & Program Master: integration

Owner: Program Master assignment (Sales owns every program).

## What exists today (audit, 26 Dec 2026)

- **Programs** are `website_content` documents, `kind='trip'`. Fields: `kind` (free-text label), `booking` (online, link or enquiry), `perPerson`, `minimum`, `options[{label, price}]`, `rates[]` (adult and child style bands), `priceFrom`.
- **Group/partner programs** are separate: `tour_programs` plus `tour_partners`.
- **Pricing:** `quoteBooking` (`lib/website/model.ts`) works in satang on the server. Price = option × guests, or the sum of rate bands. Checkout refuses `minimum > 1`; those trips go to interest.
- **Contract rate +20%:** only `tour_programs` uses it. `retail()` in `lib/website/programs.ts` sets public = contract × 1.20. That is a **markup**, not a margin: a 20% markup is a 16.7% gross margin. Nothing else applies it.
- **Departures:** `project_trip_links` (unique trip/date for join) and `project_departures` (`seats_min`, `seats_max`, `booking_deadline`, `go_status`).
  - Seats are always **counted** from `website_orders` and never stored: paid and review count as taken, pending counts as held.
  - The live seat check runs at checkout.
- **Quotations:** `website_requests.amount` plus a `share` token (90-day proposal links). `project_proposals.quote_amount` and `accepted_at` exist but are never written.
- **Suppliers and communities:** only generic `company_records` rows (module `partners`). There is no master table yet.
- **Toppings:** `commerce_orders` with channel `tour-addon`.

## Trip classification: Chulabhorn Phatthana 9 finding

There are three independent classifiers:

1. **Website:** the free-text `trip.kind`. Production has 14 "Join Tour" and 1 "Private Tour".
2. **Back Office (Sales, Ops, Finance):** `trip_types`. When a trip has no row, the Back Office falls back to **standard**.
3. **Studio Project sheet:** the "Project Type" column.

**Cause, read from production D1 on 26 Dec:** `trip_types` has **0 rows**. Every trip, Chulabhorn Phatthana 9 included, falls back to Standard in the Back Office, while the website lists it by `kind = "Join Tour"`. It is not a per-trip data error. The types decided on 24 Dec 2026 (`DECIDED_TYPES` in `lib/projects/trip-migration.ts`, which maps this trip to join) were never applied.

**Correction plan:**

1. Done in this release: the Back Office flags unconfirmed types ("Trip type not confirmed") rather than showing Standard silently. See `journey-model.ts`, `delivery-model.ts`, the Sales board and the Ops trips board.
2. Run the existing audited step: Website › Trips › "Bring existing trips onto Projects" › Apply.
   - It writes only the 24 Dec decisions, for trips with no confirmed type.
   - Each row records `confirmed_by` and `confirmed_at`.
   - It never overwrites a confirmed type.
3. Trips with no decision stay flagged until Sales sets the type in each trip. Classification is never inferred from names or slugs.

## Not built yet

These remain open:
- program versions;
- supplier and community master;
- per-trip contract rates and estimated costs;
- quotation versions with acceptance snapshots (`project_proposals.quote_amount` and `accepted_at` are the intended home);
- preparation templates.

Each one must reuse the ids in [README.md](README.md).
