# Program analytics: contract and audit

Owner: Marketing (analytics), with Customer Experience (website instrumentation).

## Audit of the repository on 26 Dec 2026

| Capability | Present? | Where |
|---|---|---|
| Cloudflare Web Analytics beacon | **No** | — |
| Cloudflare Analytics Engine binding | **No** (no binding in `cloudflare/*.jsonc`) | — |
| GA4, GTM or Meta Pixel on the website | **No** | — |
| Short-link click tracking | **Yes** | `tracked_link_clicks`, `link_click_facts`: hashed visitor, referrer, device, country (`lib/links/store.ts`) |
| UTM fields on links | **Yes** | `tracked_links.utm_*` |
| UTM or link carried into requests and orders | **Partly** (attribution PR) | `attribution` column on both: the utm labels of the page the form was sent from. First touch and last non-direct across visits are not captured (no campaign cookie in the Cookie Policy) |
| Program page views, engagement time, scroll depth | **No** | — |
| Booking and payment outcomes | **Yes** (authoritative) | `website_orders` via the signed Stripe webhook |
| Interest and enquiries | **Yes** | `website_requests` |
| Consent banner | Cookies limited to booking, account and language (homepage banner) | website |

There is no duplicate tracking script to remove, and no third-party analytics loads on the homepage.

## Decisions (proposed, not built)

1. **Behavioural events.** Use a first-party `POST /api/events` with batched `sendBeacon` on `pagehide` and `visibilitychange`.
   - Active time is counted only while the tab is visible, with an idle cut-off.
   - Scroll milestones fire once per page view.
   - Before writing anything to D1, decide between storing **daily aggregates** keyed by (day, program, departure, source, device) and enabling Analytics Engine. Analytics Engine needs a new binding: check its plan and cost first; no upgrade without approval.
   - Raw per-event rows are never written to D1.
2. **Business outcomes** are read only from their owners: `website_requests` (interest, enquiry), `website_orders` (booking, verified payment) and the CRM (customer).
3. **Attribution.** *Booking-page touch built (see performance/shared-data-contract.md).* Carry the tracked-link slug and UTM into checkout and the request forms, stored as new nullable columns on the request and order. Report first-touch, last non-direct and assisted as separately labelled models.
4. **Privacy.** No personal data, form values or free-text searches in events. Behavioural tracking on the website waits for a consent decision, because the current banner covers only essential cookies.

## Not built in the 26 Dec release

None of the following has been built or released:
- event collector and website instrumentation;
- Sales program Performance tab;
- funnels, departure comparison, Unmet Demand, insights;
- Analytics Health.

The homepage is unchanged.

## Sales Program and Departure Performance (Program Master side)

Sales needs a Performance tab on each program and departure, filters, a departure comparison, list columns and recommended actions. It depends on the event collector and attribution above. Until those exist, the tab must show "Not measured yet" and never placeholder figures.

Data that already exists and can feed it without new tracking:
- interest and enquiries: `website_requests`;
- bookings, participants and verified payments: `website_orders`, paid only;
- capacity: `project_departures.seats_max`, with seats counted from orders;
- costs and profit: `PROJECT-FINANCE-V1`, through Finance permissions.

Visitors, engagement, funnels and campaign contribution need the collector. Nothing for this was built in the 26 Dec release.
