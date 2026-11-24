# Unified KPI handoff — 24 November 2026

## Status

Website changes are implemented locally, not deployed. The live backend currently fails because its schema contract still requires removed columns. Do not call this an end-to-end completion. The two complete script replacements must be installed by the user before a coordinated website release and production verification.

## Install the scripts yourself

1. In the existing Apps Script project, replace the entire contents of **KPIService.gs** and **KPIRecordsService.gs** with the supplied files. Replace existing files; do not add duplicate copies of these functions. Keep Code.gs, other extensions, script properties, permissions and existing deployment URL unchanged.
2. Keep the Google Sheets API advanced service enabled. These files use it for validated writes. No new doPost or triggers are introduced.
3. Run **previewUnifiedKpiPreparation**. This is read-only. It lists missing structured KPI settings and their current values.
4. Run **prepareUnifiedKpiSchema** once. It first creates hidden timestamped backups of KPI Track, KPI Records and KPI Updates, then appends only missing Metric Unit, Target Value, Baseline Value and KPI Description headers to KPI Track. It extends the Aggregation Mode choices with Sum and Count while retaining existing choices and values. Existing columns, formulas and protected cells are preserved. It does not restore historical targets/baselines or change actual results. A repeat run does nothing once prepared.
5. Update the **existing deployment** to the new script version; retain its URL. Tell me installation is complete so the website release and production save/sync checks can be finished together.
6. After the website release, review each existing KPI's settings. Missing targets remain Invalid Configuration. Do not use an arbitrary record's target or an old backup as the current target without review. The live CPOT definitions have changed since the previous snapshot.

## Implemented locally

- Shared calculator for parent-scoped snapshots, sums, completed-record counts and per-record thresholds. Baseline-adjusted increase/decrease, blank versus measured zero, negative progress and overachievement are explicit; overall average includes only valid active KPIs and normalizes each contribution to 0–100%.
- Source revisions are deduplicated before eligibility. A newer cancellation/pending revision prevents an older revision from reviving the same source. Non-social numeric measurements use the same engine. Budget-limit rules are visibly unsupported rather than marked achieved.
- Parent popup has Details, KPIs, Tasks and History navigation. KPI workspace includes Overview, Records, Trends and administrative Settings; forms render inline. Parent-specific templates cover campaigns, exhibitions and tours. Existing Studio routes and month default remain unchanged.
- Editable record Baseline, value, override target, searchable multi-KPI relationships; cancellation-based soft archive retains history. Source approval and reporter review remain separate from operational completion.
- Script reads map by headers, tolerate removed verification/progress columns, and retain approval in private script metadata tied to the source/KPI binding. Exact matching historical audits can preserve known approval; no bulk approval of imported records occurs. Removed record progress columns are never recreated or written.
- Repeated source sync retains approval for an unchanged binding. Website save/sync responses feed the shared calculator. Legacy sheet formulas are preserved and cannot overwrite the website result.

## Verification

Passed automated suites: shared calculation engine; current 21-column record transport (zero, baseline, idempotent retry, stale version, approval boundary, source changes, parent isolation, formula preservation); website reporting/API permissions; Meta refresh lifecycle; Meta post metrics; Mark Posted task completion; project/tour scope; exhibition scope.

Browser checks used isolated localhost fixtures, not live CPOT mutations: inline forms and shared baseline result, failure retention, campaign/exhibition/tour context switching, appropriate exhibition/tour templates, draft tour dates, 390px form layout. Found and fixed missing-tour-date crash. Temporary fixture routes, dummy configuration and processes were removed.

Production build passed after the final website fixes. Changed KPI/editor files have no TypeScript errors. Full repository type-check still reports unrelated existing errors in Meta, itinerary and other modules; it is not a clean global type-check.

## Remaining acceptance work

- User installation/deployment of scripts and review of missing authoritative settings.
- Production save and repeated FB/IG sync checks after coordinated website release; no new production measurements were invented during this work.
- Complete version-aware historical reconstruction: current Trends uses dated saved measurements; it does not yet reconstruct every past edit, approval or historical target from audit revisions.
- Parent History currently links to KPI history/trends and source version history; it is not a complete unified item-audit feed.
- Booking-source integration: source identity supports latest booking revisions and excludes cancellations/refunds. Dedicated booking/refund ingestion, capacity-derived occupancy and automatic reconciliation with confirmed pax require a concrete authoritative booking source mapping. Current tour templates accept explicitly reported measurements; they do not claim automatic booking ingestion.
- Calendar/list/timeline and deep-link back/forward regression still require production browser checks after installation. Their source paths/month default are preserved, but full live regression has not been observed.
- Legacy #REF! formulas and removed configuration fields remain a separate reviewed reconciliation task. No formulas were overwritten to suppress warnings.

## Rollback

Keep the previous script versions in the existing deployment history. No spreadsheet data has been changed by this implementation session. The owner-run preparation function makes backups before its additive change. No automatic migration function is enabled.
