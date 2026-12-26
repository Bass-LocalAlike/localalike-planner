# Release status

## 26 Dec 2026 combined release (deadline 08:00 Bangkok)

| Release | Content | Worker version | Live from (Bangkok) | Rollback to |
|---|---|---|---|---|
| Before | PR 573 (retired Sales store removed) | `13044cef-a537-49a7-9e4c-ec5088dd6509` | 25 Dec | `5dbbfd02` |
| 1 | PR 577 CRM foundation (main `b92ee5d`) | `3ef18aed-c6ce-4b3f-8bc6-5659978cb7c6` | 04:41 | `13044cef` |
| 2 | PR 578 trip-type flag and integration docs (main `b2510bd`) | `fcf0119d-f854-4463-9ac5-831304a65509` | 04:52 | `3ef18aed` |
| 3 | PR 581 booking attribution (main `55e29de`) | `501de6e9-759b-49fd-930a-c6ecfa41c512` | 12:57 | `fcf0119d` |
| 4 | PR 582 program performance, CRM Performance tab, opt-in visit statistics (main `d15f86d`) | `5228c30e-2a18-4aed-b85e-f0b7b9262c29` | 13:14 | `501de6e9` |

Roll back with `npx wrangler versions deploy "<rollback>@100%" --config cloudflare/wrangler.web.jsonc`. No release changed DNS, bindings or secrets. Release 3 adds the `attribution` columns on first use (confirmed in production 13:20); release 4 adds `performance_program_day` on the first opted-in visit. Rolling back leaves both unused. Release 1 adds the `crm_*` D1 tables on first use; rolling back leaves them unused.

Each candidate was staged at 0% and compared with live through the version-override header. Both releases returned the same status codes on 24 pages and APIs. The homepage, trip list, both trip pages and My trips HTML were byte-identical after removing nonces and hashes. The only difference was in release 1: `/api/crm` returned 404 before and 403 (refused when signed out) after.

## Verification matrix

| Area | Result |
|---|---|
| Homepage unchanged (HTML compared, both releases) | Passed |
| Existing pages and APIs unchanged | Passed |
| CRM API refuses signed-out and foreign-origin calls | Passed |
| CRM tests (`tests/crm-d1.cjs`), full `npm run check`, CI | Passed |
| Trip-type flag tests (`tests/sales-flows.mjs`), full `npm run check`, CI | Passed |
| CRM screens while signed in | Blocked: no signed-in Back Office session |
| Apply the 24 Dec trip types (audited Apply step) | Blocked: needs a signed-in Sales or admin user |
| Join Tours project inventory (13 Studio projects) | Blocked: needs a signed-in Studio read |
| Booking holds, handover, participants, readiness | Not tested (not built) |
| Finance documents, refunds, reconciliation, profitability | Not tested (not built) |
| Website journey redesign, attribution, analytics, Performance tabs | Attribution (#581), Program performance (#582, #585 on Sales), Departure finance (#587) live; journey redesign not built |
| Join Tours consolidation into Studio | Not tested (not built) |
| Test A/B/C end-to-end journeys | Passed on the SQLite stand-in (`tests/three-flow-journey.cjs`: standard, join by interest, join booked directly, private, last-seat race, departure finance); production check needs controlled test payments and sign-in |
