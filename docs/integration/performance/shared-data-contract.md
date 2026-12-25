# Shared data contract

The tables that already exist, and the identifiers every module uses. No reporting copy of these tables is allowed: aggregates must be rebuildable from them.

| Logical record | Table and key | Owner | Notes |
|---|---|---|---|
| Customer / organisation | `crm_parties.id` (`CUS-`/`ORG-`) | CRM | Contact points in `crm_contact_points`, links in `crm_links` |
| Program | trip slug; `website_content` id `trip:<slug>` | Program Master | Type in `trip_types(slug)` |
| Departure | (`project_id`, `trip_slug`, `travel_date`) | Program Master | Links in `project_trip_links`, seats and deadline in `project_departures` |
| Interest / enquiry | `website_requests.id` | Booking & Ops | Kind `interest`, `private`, `corporate` |
| Booking | `website_orders.id` (`LA-…`) | Booking & Ops | `quantity` = participants; `payment` and `handling` states |
| Payment (verified) | `website_orders.payment = paid` | Finance | Set only by the signed, idempotent Stripe webhook |
| Pay link | `website_pay_links.token` | Finance | |
| Project ledger | `PROJECT-FINANCE-V1` | Finance | Budget and expense lines per project |
| Tracked link / click | `tracked_links.id`, `tracked_link_clicks.id` | Marketing | Private ownership per link |
| Studio content | Studio sheet row id | Marketing | Not yet linked to departures |

## Gaps (each needs its owner, nothing is built yet)

1. **Attribution.** No `link_slug` or UTM on `website_requests` or `website_orders`. Marketing adds nullable columns; Booking & Ops writes them at checkout.
2. **Booking line items.** Toppings and products are not separate rows. Booking & Ops and Finance must agree on these before product revenue can be reported without double counting.
3. **Departure cost lines.** Ledger lines are per project, not per departure, and have no fixed, per-person or per-booking class. Finance owns this.
4. **Refunds.** There is no refund state. Finance owns this.
5. **Website events.** There is no collector. Marketing and Customer Experience own this, and it needs a consent decision first.
