# Shared Studio popup enhancement — 25 November 2026

## Audit and scope

The existing RecordEditor already owns parent details, source-aware field rendering, date/provisional-text handling, task linking and Mark Posted. KpiPanel and KpiRecords already use the same permission-checked API, saved-record calculator, permanent IDs and audit journal. These were extended; no spreadsheet columns, tables, duplicate reporting endpoint, task completion system or dependency was added.

The original popup repeated the generic entity header and KPI Management shell, rendered all Details groups at once, repeated linked tasks in Details, placed record forms below the entire list and automatically wrote differing Meta results. These were the implementation targets. Reference-image values were not copied.

## Changes

- Shared, scoped popup tokens and controls, system typography, contextual editable name/status header, entity metadata/dates, main tabs, secondary segmented navigation and a persistent footer. Project/campaign, exhibition and tour fields adapt to existing source data. Content and task editors reuse the same foundation; Content title now edits in its header.
- Details groups remain mounted so switching sections preserves drafts and saving includes all fields. Empty unrelated tour fields are suppressed; populated fields remain reachable. Tasks are consolidated under Tasks, retaining linking, assignment, unlinking, completion and existing notifications. Mark Posted retains the original linked-task completion operation.
- Embedded KPI workspace removes its nested header/container. Overview uses compact calculated rows, real totals, reported versus achieved counts, record-review count, filters, contextual menus and View Records. Separate Overview result reporting was removed; New record remains the canonical workflow.
- Records use a compact workflow-status select, saved metric, target, baseline-aware achievement and one dual-value bar. The source marker works above and below the saved value. Completion progress bars were removed; operational completion, achievement and approval remain distinct.
- Edit, verification, recovery and history expand within the selected record. Filters/pagination are retained; draft editing guards conflicting navigation. Status retries retain their payload in session storage. Confirmed version conflicts refresh and rebase an explicit retry; uncertain requests retain their original IDs.
- Meta refresh reuses authorized source matching, metric mapping, freshness, bounded batching and pending journals. Saved records render before background refresh. Matching authorized values can be verified without a recurring approval control. Different values remain previews until an editor accepts the source or keeps the saved result. Keeping a value creates a record audit note and suppresses the identical discrepancy until the source changes. Source errors preserve saved results. Targets/baselines are never taken from external metrics. Numeric/hybrid sync does not overwrite operational workflow status.
- Safe verification retry rebases only after a confirmed stale version and only when the source/result still match. Historical audit entries, records, IDs, route filters, month default and source protections remain.

## Verification

Isolated browser fixtures exercised campaign, exhibition, tour, task and content contexts. Confirmed Details edits save across sub-tabs, scoped View Records, direct status save, a record editor inside its own card, immediate metric/Overview updates and higher/lower source previews. A 390px check confirmed page and dialog widths of 390px without horizontal overflow. Desktop and phone screenshots are included. Fixtures and dummy connection settings were removed before packaging.

Automated suites cover record-derived calculation modes, zero/blank, baselines, deduplication/cancellation, current sheet transport, permissions, retries, Meta metric mapping, source differences, matching-source verification, audited keep, changed-source review, stale-review protection, confirmed verification conflicts, failed fetch preservation, publication counts, project/tour/exhibition scope and Mark Posted task completion. Production build and live checks are recorded separately in the release report.

## Limits and data integrity

No production measurements or goal values were invented for tests. No Apps Script was edited or deployed by this implementation. The installed script must match the supplied record-owned-goal contract for definition saves; the live version is checked at release. Required account permissions and unsupported metrics remain explicit errors/manual input.

Background refresh runs on opening the relevant workspace and hourly while the dashboard is open. The audit found no active closed-dashboard KPI scheduling runner in this code; no new unattended schedule is claimed. Source lookups are scoped to connected authorized accounts.

History reuses the existing KPI/record audit and dated trends. Other entity-field history remains in Google Sheets version history; this is not full historical reconstruction. An incomplete request with no retained original payload cannot be safely fabricated or silently deleted. Recovery preserves its ID and requires the original retained request. Keeping a saved source result is blocked if its audit note would exceed the existing notes limit rather than truncating historical notes.

Planning goals are independent of result verification: all active, unique planned records define count/clip goals; only approved results contribute actuals. The latest-value method selects the latest approved dated actual, with a planned goal fallback when no actual has been reported. Unverified results must not shrink a goal denominator.
