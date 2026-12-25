# Booking & Operations: integration

Owner: Booking & Operations assignment.

## Authoritative today

**Booking: `website_orders`**
- id `LA-YYMMDD-XXXXXXXX`.
- `payment` = pending, paid, failed, expired or review. `review` means Stripe's amount or currency differed.
- `handling` = new, contacted, confirmed or cancelled. Staff change only `handling` and the note, with a revision check.
- The order is created by `buy()` in `lib/website/checkout.ts`. It re-prices on the server, re-checks seats, and holds coupons and points.

**Payment events: `app/api/stripe/webhook/route.ts` → `applyPaymentEvent`**
- Signed, idempotent, and never downgrades.
- A browser redirect never marks a booking paid.

**Interest: `website_requests` with kind `interest`**
- Unique on (slug, day, email).
- Grouped toward `minimum` in `journey-model.ts`.
- Unpaid interest is never counted as a seat.

**Capacity**
- Counted from orders: paid and review are taken, pending is held.
- `seats_max` lives on `project_departures`.
- `go_status` is always a staff decision.

**Operations**
- Tour operation = `TripsBoard`, one row per departure (join) or booking (private), built by `deliveryTrips`.
- Itinerary production = `ItineraryBoard`. Product preparation = `CommerceWorkspace`.
- Generic `company_records` lists, **not linked to bookings**: Bookings & Departures, Suppliers & Communities, Issues & Incidents.

## Gaps (not built)

- Hold expiry for trip seats: pending orders older than 1 day drop off the payment list, but nothing releases them explicitly.
- A separate "Sales confirmed → Operations handover" status with handover time and person. Today `handling='confirmed'` is the closest.
- Participant self-registration.
- Readiness checklist.
- Supplier confirmations.
- Settlement preparation.
- A refund state on bookings.

New work must extend `website_orders` and `project_departures` additively. No second booking table.

## Events this module produces

All are derived from existing rows:
- `booking_created` (order inserted);
- `payment_verified` (webhook sets paid);
- `sales_confirmed` (handling set to confirmed);
- `interest_registered` (request kind interest).
