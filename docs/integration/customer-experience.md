# Customer Experience: integration

Owner: Customer Experience assignment.

**Homepage: no change.** Baselines (desktop 1024 and mobile 375) were captured on 26 Dec 2026 before any work, in the session notes folder `homepage-baseline-2026-12-26`. This release changes no website file.

## Routes today (website on www2)

- Trip list: `/trips?kind=…`. Filters by the free-text `kind`.
- Trip detail and checkout: `buy()` → Stripe Checkout.
- Interest registration and private or corporate requests: `website_requests`.
- Proposal links: `share` token.
- My trips / profile: Google sign-in, `website_accounts`, `website_profiles`.
- Surveys: `survey_*`, personal or group links through Links & QR.

## Dependencies

- Program type: `trip_types`, through Program Master. The website should list by it once confirmed. Today the list uses `kind`.
- Booking state: `website_orders`.
- Payment state: webhook only.
- Customer identity: CRM `crm_parties`, filled by sync-on-read.

## Not built

The 5-step checkout, guest booking retrieval, the next-action profile, participant registration and trip preparation pages are not built. They need the Booking and Finance services listed as gaps in their documents.
