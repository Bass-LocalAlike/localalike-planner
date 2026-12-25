# Release status

## 26 Dec 2026 combined release (deadline 08:00 Bangkok)

| Release | Content | Worker version | Live from (Bangkok) | Rollback to |
|---|---|---|---|---|
| Before | PR 573 (retired Sales store removed) | `13044cef-a537-49a7-9e4c-ec5088dd6509` | 25 Dec | `5dbbfd02` |
| 1 | PR 577 CRM foundation (main `b92ee5d`) | `3ef18aed-c6ce-4b3f-8bc6-5659978cb7c6` | 04:41 | `13044cef` |
| 2 | PR 578 trip-type flag and integration docs (main `b2510bd`) | `fcf0119d-f854-4463-9ac5-831304a65509` | 04:52 | `3ef18aed` |

Roll back with `npx wrangler versions deploy "<rollback>@100%" --config cloudflare/wrangler.web.jsonc`. Neither release changed DNS, bindings or secrets. Release 1 adds the `crm_*` D1 tables on first use; rolling back leaves them unused.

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
| Website journey redesign, attribution, analytics, Performance tabs | Not tested (not built) |
| Join Tours consolidation into Studio | Not tested (not built) |
| Test A/B/C end-to-end journeys | Blocked: needs controlled test payments and sign-in |
