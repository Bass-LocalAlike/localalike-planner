# Integration index: one Local Alike ecosystem

**Status at 26 Dec 2026, 05:00 Bangkok.** All six assignments (CRM, Program Master, Booking & Operations, Finance, Customer Experience, Marketing) are being carried out by **one** Claude Code session, on worktree `planner-sales-menu`. So there is one release coordinator and one release process: the normal Workers Builds candidate, staged at 0%, compared, then promoted (see `docs/DEVELOPER-HANDOFF.md`). No parallel AI is writing to this repository.

| Document | Owner (assignment) | State |
|---|---|---|
| [ownership.md](ownership.md) | Release coordinator | Current |
| [../CRM-INTEGRATION.md](../CRM-INTEGRATION.md) (crm) | CRM | Live from PR 577 |
| [product-program-master.md](product-program-master.md) | Program Master | Audit and correction plan; trip-type flag ships in this release |
| [booking-operations.md](booking-operations.md) | Booking & Operations | Current services mapped; new services not built |
| [finance.md](finance.md) | Finance | Current services mapped; new services not built |
| [customer-experience.md](customer-experience.md) | Customer Experience | Current routes mapped; no website changes |
| [marketing-attribution.md](marketing-attribution.md) | Marketing | Current services mapped; no tracking added |
| [join-tours-migration.md](join-tours-migration.md) | Marketing | Audit and mapping proposal; nothing migrated |
| [program-analytics.md](program-analytics.md) | Marketing analytics | Audit and contract proposal; nothing built |
| [performance/README.md](performance/README.md) | Marketing analytics (coordinator) | Phase 1 contract, metric dictionary, fixtures |
| [release-status.md](release-status.md) | Release coordinator | Updated each release |

## Shared identifiers (existing, never renamed)

| Entity | Id | Where |
|---|---|---|
| Customer / organisation | `CUS-XXXXXXXXXX` / `ORG-XXXXXXXXXX` | `crm_parties` (CRM) |
| Program (website trip) | trip slug; content id `trip:<slug>` | `website_content` |
| Program type | `trip_types.type` = standard, join or private | `trip_types` |
| Group program | slug | `tour_programs` |
| Departure | project id plus (trip slug, travel date) | `project_trip_links`, `project_departures` |
| Interest / request / quotation | `website_requests.id`; quote = `amount` plus `share` | `website_requests` |
| Booking | `LA-YYMMDD-XXXXXXXX` | `website_orders` |
| Topping / product order | commerce order id, channel `tour-addon` | `commerce_orders` |
| Payment | Stripe session / payment intent on the booking | `website_orders` |
| Project finance | `PROJECT-FINANCE-V1` | `company_records` |
| Survey | instance `SVI-<slug>-<date>` or `private-<order>` | `survey_*` |
| Tracking link | slug | `tracked_link*` |
| Task / approval | assignment, work and approval ids | `assignment_*`, `work_*`, `task_approvals` |

## Shared rules

- One producer per fact. Consumers read through the owner's module and never copy it.
- No automatic customer merges.
- No outbound email, LINE or SMS.
- No test data in production D1.
- No Stripe mode changes.
- The homepage is untouched. Baseline screenshots are in the session notes folder `homepage-baseline-2026-12-26`.
