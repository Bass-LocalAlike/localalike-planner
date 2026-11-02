# KPI website integration

The website uses the existing PLANNER_WRITE_URL and PLANNER_WRITE_SECRET. No new database of KPI measurements is created.

## Required script update (1.1)
1. Replace only the existing KPIService script with apps-script/KPIService.gs. Keep Code.gs and other script files.
2. Run setupKpiService once. This adds exhibition IDs to the permitted parent IDs, fixes inherited extension-column validation, and preserves existing data/formulas.
3. Deploy a new version of the EXISTING Apps Script deployment. Keep its URL and secret.

Admin setup remains KPI_ACCESS_JSON, e.g. {"bass@localalike.com":"admin"}. New project-specific grants are stored under LA_KPI_ACCESS_<parent ID>; use the popup to grant/revoke view or progress-only access. Global admin grants are managed by the script owner. There is no anonymous write path.

## User flow
Open a selected project/tour/exhibition in Studio → KPI achievement / View KPI.
Admin: Add KPI → add/duplicate multiple rows → Save all. Each row has a separate stable request ID. Partial successes are locked and skipped on retry; failed/uncertain attempts keep their request ID and entered payload.
Approved editors: sign in on a shared link → View KPI → Update progress.
Shared visitors see only KPI summary fields, never history, evidence, private remarks or source links. Disabling the existing share link also disables its KPI route.

Average achievement: equal weight across reported KPIs, capped at 100% each; coverage is always shown. Missing updates are excluded rather than converted to zero. Per Clip uses qualifying clip counts, never summed video views.

Local validation: mocked API authorization/privacy/revocation tests, existing sharing/exhibition/milestone regression tests, Apps Script calculation/idempotency/recovery tests. Live spreadsheet writes and real login require the deployed 1.1 script and the user's authenticated browser.
